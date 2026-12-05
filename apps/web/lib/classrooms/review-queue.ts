import {and,desc,eq,gte,ilike,inArray,isNull,lte,or,sql} from 'drizzle-orm';
import {classroomAssignments,classroomAttempts,classroomEvaluations,classroomMembers,users,type Transaction} from '@codesync/db';
import {classroomScope,permitted,requirePermission} from './access';

export async function submissionQueue(tx:Transaction,room:string,user:string,filters:{
  page:number;assignment?:string;search:string;state:string;from?:Date;until?:Date;ascending:boolean;
}){
  const scope=await classroomScope(tx,room,user);
  requirePermission(scope,permitted(scope,'submissions')?'submissions':'evaluate');
  const grade=permitted(scope,'evaluate');
  const assignments=await tx.select({id:classroomAssignments.id,title:classroomAssignments.title}).from(classroomAssignments).where(eq(classroomAssignments.classroom,room)).orderBy(classroomAssignments.title);
  const selected=filters.assignment?[filters.assignment]:assignments.map(row=>row.id);
  const query=filters.search.replaceAll('\\','\\\\').replaceAll('%','\\%').replaceAll('_','\\_');
  const term='%'+query+'%';
  const effectiveState=grade?filters.state:['late','on-time'].includes(filters.state)?filters.state:'';
  const state=effectiveState==='late'?eq(classroomAttempts.late,true):effectiveState==='on-time'?eq(classroomAttempts.late,false):
    effectiveState==='ungraded'?isNull(classroomEvaluations.attempt):effectiveState==='published'?inArray(classroomEvaluations.status,['published','revised']):
      effectiveState==='draft'?eq(classroomEvaluations.status,'draft'):effectiveState==='finalized'?eq(classroomEvaluations.status,'finalized'):undefined;
  const rows=selected.length?await tx.select({id:classroomAttempts.id,title:classroomAttempts.title,label:classroomAttempts.label,number:classroomAttempts.number,
    late:classroomAttempts.late,createdAt:classroomAttempts.createdAt,status:classroomEvaluations.status}).from(classroomAttempts)
    .innerJoin(classroomAssignments,and(eq(classroomAssignments.id,classroomAttempts.assignment),eq(classroomAssignments.classroom,room)))
    .leftJoin(classroomEvaluations,and(eq(classroomEvaluations.attempt,classroomAttempts.id),grade?undefined:sql`false`))
    .where(and(inArray(classroomAttempts.assignment,selected),state,filters.from?gte(classroomAttempts.createdAt,filters.from):undefined,
      filters.until?lte(classroomAttempts.createdAt,filters.until):undefined,query?or(ilike(classroomAttempts.label,term),sql`
        exists(select 1 from ${users} u join ${classroomMembers} m on m."user"=u.id where m.classroom=${room} and ${classroomAttempts.roster} ? u.id and u.name ilike ${term})
      `):undefined))
    .orderBy(filters.ascending?classroomAttempts.createdAt:desc(classroomAttempts.createdAt),desc(classroomAttempts.id)).limit(31).offset((filters.page-1)*30):[];
  return {scope,assignments,rows:rows.slice(0,30),more:rows.length>30,grade};
}

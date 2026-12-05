import {sql} from 'drizzle-orm';
import {PlatformError,type Transaction} from '@codesync/db';
import {classroomScope,requireInstructor} from './access';

type Line={student:string;name:string;assignment:string;title:string;attempt:string|null;number:number|null;late:boolean|null;
  status:string|null;team_mark:number|null;individual_mark:number|null;maximum:number;submitted:Date|null};
export async function gradebook(tx:Transaction,room:string,user:string,options:{
  assignment?:string;search?:string;page?:number;sort?:'student'|'assignment'|'recent';export?:boolean;
}){
  const scope=await classroomScope(tx,room,user);
  requireInstructor(scope);
  const search=options.search?.replaceAll('\\','\\\\').replaceAll('%','\\%').replaceAll('_','\\_')??'';
  const order=options.sort==='assignment'?sql`s.title,u.name`:options.sort==='recent'?sql`a.created_at desc nulls last,u.name,s.title`:sql`u.name,s.title`;
  const rows=(await tx.execute<Line>(sql`
    select u.id student,u.name,s.id assignment,s.title,a.id attempt,a.number,a.late,a.created_at submitted,e.status,
      case when e.status in ('published','revised') then e.total end team_mark,g.total individual_mark,
      coalesce((select sum((item->>'max')::int)::int from jsonb_array_elements(a.rubric) item),(s.policy->>'maxMarks')::int) maximum
    from classroom_members m join users u on u.id=m."user"
    join classroom_assignments s on s.classroom=m.classroom and s.status in ('published','closed','archived')
    left join lateral (
      select aa.id,aa.number,aa.late,aa.created_at,aa.rubric from classroom_attempts aa
      where aa.assignment=s.id and aa.roster ? u.id order by aa.created_at desc,aa.id desc limit 1
    ) a on true
    left join classroom_evaluations e on e.attempt=a.id
    left join lateral (
      select gg.total from classroom_individual_grades gg where gg.attempt=a.id and gg.student=u.id order by gg.created_at desc,gg.id desc limit 1
    ) g on true
    where m.classroom=${room} and m.role='student' and m.status='active'
    and (s.policy->>'publishAt' is null or (s.policy->>'publishAt')::timestamptz<=now())
    and (${options.assignment??null}::uuid is null or s.id=${options.assignment??null})
    and u.name ilike ${'%'+search+'%'}
    order by ${order},u.id,s.id limit ${options.export?6001:31} offset ${options.export?0:((options.page??1)-1)*30}
  `)).rows;
  if(options.export&&rows.length>6000)throw new PlatformError('This classroom exceeds the gradebook export limit.',413);
  return {scope,rows:options.export?rows:rows.slice(0,30),more:!options.export&&rows.length>30};
}

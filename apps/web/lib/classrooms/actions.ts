'use server';

import {and,eq} from 'drizzle-orm';
import {z} from 'zod';
import {audit,classroomAnnouncements,classroomAssignments,classroomInvites,classroomMembers,classroomRubrics,classrooms,database,PlatformError,platformActor,type Transaction} from '@codesync/db';
import {session} from '../session';
import {assignmentScope,classroomScope,requireInstructor,requirePermission} from './access';
import {extendDeadline,linkProject,manageTeam,saveAssignment,saveRubric,teamInvitation} from './assignments';
import {assignmentInput,classroomInput,criterionInput,facultyInput,identifier,marksInput,permissions,reason,short} from './contracts';
import {applyFaculty,changeEnrollment,decideFaculty,handoffClassroom,inviteClassroom,requestEnrollment,saveClassroom} from './enrollment';
import {dashboardData,facultyQueue,roomData} from './reads';
import {academicNotice,adjustIndividual,evaluateAttempt,noteFeedback,submitAssignment} from './submission';

const userId=z.string().min(1).max(120);
const instant=z.iso.datetime({offset:true}).transform(value=>new Date(value));
const command=z.discriminatedUnion('op',[
  z.object({op:z.literal('handoff'),room:identifier,recipient:userId,reason}),
  z.object({op:z.literal('feedback'),room:identifier,id:identifier,kind:z.enum(['source','clarification','acknowledgment']),path:z.string().max(300).optional(),line:z.number().int().min(1).max(300000).optional(),recipient:userId.optional(),body:z.string().trim().min(1).max(6000)}),
  z.object({op:z.literal('adjust'),room:identifier,id:identifier,student:userId,total:z.number().int().min(0).max(1000),feedback:z.string().max(6000),reason}),
  z.object({op:z.literal('quarantine'),room:identifier,on:z.boolean(),reason}),
  z.object({op:z.literal('application'),profile:facultyInput}),
  z.object({op:z.literal('decision'),user:userId,status:z.enum(['approved','rejected','revoked']),reason}),
  z.object({op:z.literal('classroom'),id:identifier.optional(),profile:classroomInput}),
  z.object({op:z.enum(['archive','restore','duplicate','delete-empty']),room:identifier}),
  z.object({op:z.literal('invite'),room:identifier,recipient:userId.optional()}),
  z.object({op:z.literal('revoke-invite'),room:identifier,id:identifier}),
  z.object({op:z.literal('join'),code:z.string().regex(/^[A-Za-z0-9_-]{32}$/)}),
  z.object({op:z.literal('enrollment'),room:identifier,user:userId,change:z.enum(['approve','remove','withdraw','assistant']),permissions:z.array(z.enum(permissions)).max(6).default([])}),
  z.object({op:z.literal('assignment'),room:identifier,id:identifier.optional(),input:assignmentInput}),
  z.object({op:z.literal('assignment-state'),room:identifier,id:identifier,status:z.enum(['published','closed','archived'])}),
  z.object({op:z.literal('rubric'),room:identifier,name:short,criteria:z.array(criterionInput).min(1).max(24),base:identifier.optional()}),
  z.object({op:z.literal('team-invite'),room:identifier,id:identifier,change:z.enum(['invite','accept','decline']),target:userId}),
  z.object({op:z.literal('team'),room:identifier,id:identifier,change:z.enum(['create','add','leave','leader']),name:short.optional(),team:identifier.optional(),student:userId.optional()}),
  z.object({op:z.literal('link'),room:identifier,id:identifier,project:identifier.optional()}),
  z.object({op:z.literal('extension'),room:identifier,id:identifier,subject:userId,deadline:instant,reason}),
  z.object({op:z.literal('submit'),room:identifier,id:identifier,package:identifier,request:identifier}),
  z.object({op:z.literal('publish-selected'),room:identifier,ids:z.array(identifier).min(1).max(30)}),
  z.object({op:z.literal('evaluate'),room:identifier,id:identifier,change:z.enum(['draft','finalized','publish','revise']),marks:marksInput.optional(),feedback:z.string().max(6000).optional(),reason:reason.optional()}),
  z.object({op:z.literal('announcement'),room:identifier,id:identifier.optional(),title:short,body:z.string().trim().min(1).max(6000),publish:instant,expires:instant.optional()}),
  z.object({op:z.literal('archive-announcement'),room:identifier,id:identifier}),
]);
async function execute<T>(work:(tx:Transaction,user:string)=>Promise<T>){
  const actor=await session();
  if(!actor)return {error:'Sign in to continue.'} as const;
  try{return {data:await database().transaction(tx=>work(tx,actor.id))} as const;}
  catch(error){
    if(error instanceof z.ZodError)return {error:error.issues[0]?.message??'Check the supplied fields.'} as const;
    if(error instanceof Error&&'status' in error&&typeof error.status==='number')return {error:error.message} as const;
    console.error('Classroom operation failed',error instanceof Error?error.name:'Unknown');
    return {error:'This classroom operation could not be completed.'} as const;
  }
}
export async function loadClassrooms(){return execute(dashboardData);}
export async function loadFacultyQueue(){return execute(facultyQueue);}
export async function loadClassroom(room:string,page:number){
  return execute((tx,user)=>roomData(tx,user,identifier.parse(room),z.number().int().min(1).max(200).parse(page)));
}
export async function changeClassroom(input:unknown){
  return execute(async(tx,user)=>{
    const c=command.parse(input);
    if(c.op==='handoff')return handoffClassroom(tx,c.room,user,c.recipient,c.reason);
    if(c.op==='feedback')return noteFeedback(tx,c.room,user,c.id,c);
    if(c.op==='adjust')return adjustIndividual(tx,c.room,user,c.id,c.student,c.total,c.feedback,c.reason);
    if(c.op==='quarantine'){
      await platformActor(tx,user,'administrator');
      const [changed]=await tx.update(classrooms).set({quarantinedAt:c.on?new Date():null}).where(eq(classrooms.id,c.room)).returning({id:classrooms.id});
      if(!changed)throw new PlatformError('Classroom unavailable.',404);
      await audit(tx,user,c.on?'classroom.quarantine':'classroom.restore-access','classroom',c.room,c.reason);
      return;
    }
    if(c.op==='application')return applyFaculty(tx,user,c.profile);
    if(c.op==='decision')return decideFaculty(tx,user,c.user,c.status,c.reason);
    if(c.op==='classroom')return saveClassroom(tx,user,c.profile,c.id);
    if(c.op==='join')return requestEnrollment(tx,user,c.code);
    if(c.op==='invite')return inviteClassroom(tx,c.room,user,c.recipient);
    if(c.op==='enrollment'){
      await changeEnrollment(tx,c.room,user,c.user,c.change,c.permissions);
      if(c.change==='approve')await academicNotice(tx,c.room,c.user,'enrolled',c.room+':'+c.user);
      return;
    }
    if(c.op==='assignment')return saveAssignment(tx,c.room,user,c.input,c.id);
    if(c.op==='rubric')return saveRubric(tx,c.room,user,c.name,c.criteria,c.base);
    if(c.op==='team-invite'){
      if(c.change!=='invite')identifier.parse(c.target);
      const invite=await teamInvitation(tx,c.room,user,c.id,c.change,c.target);
      if(invite)await academicNotice(tx,c.room,invite.recipient,'team-invite',invite.key);
      return;
    }
    if(c.op==='team')return manageTeam(tx,c.room,user,c.id,{...c,op:c.change});
    if(c.op==='link')return linkProject(tx,c.room,user,c.id,c.project);
    if(c.op==='extension'){
      const recipients=await extendDeadline(tx,c.room,user,c.id,c.subject,c.deadline,c.reason);
      for(const recipient of recipients)await academicNotice(tx,c.room,recipient,'extension',c.id+':extension:'+c.subject+':'+c.deadline.toISOString());
      return;
    }
    if(c.op==='submit')return submitAssignment(tx,c.room,user,c.id,c.package,c.request);
    if(c.op==='publish-selected'){
      const scope=await classroomScope(tx,c.room,user,true);
      requireInstructor(scope);
      for(const id of new Set(c.ids))await evaluateAttempt(tx,c.room,user,id,{op:'publish'});
      return;
    }
    if(c.op==='evaluate')return evaluateAttempt(tx,c.room,user,c.id,{...c,op:c.change});
    const scope=await classroomScope(tx,c.room,user,true,c.op==='restore'||c.op==='duplicate'||c.op==='delete-empty');
    if(c.op==='revoke-invite'){
      requirePermission(scope,'enrollment');
      await tx.update(classroomInvites).set({revokedAt:new Date()}).where(and(eq(classroomInvites.classroom,c.room),eq(classroomInvites.id,c.id)));
      return;
    }
    if(c.op==='announcement'||c.op==='archive-announcement'){
      requirePermission(scope,'announcements');
      if(c.op==='archive-announcement'){
        await tx.update(classroomAnnouncements).set({archivedAt:new Date()}).where(and(eq(classroomAnnouncements.classroom,c.room),eq(classroomAnnouncements.id,c.id)));
        return;
      }
      if(c.expires&&c.expires<=c.publish)throw new PlatformError('Expiration must follow publication.',409);
      const values={title:c.title,body:c.body,publishAt:c.publish,expires:c.expires??null};
      if(c.id){
        await tx.update(classroomAnnouncements).set(values).where(and(eq(classroomAnnouncements.classroom,c.room),eq(classroomAnnouncements.id,c.id)));
      }else{
        const existing=await tx.select({id:classroomAnnouncements.id}).from(classroomAnnouncements).where(eq(classroomAnnouncements.classroom,c.room)).limit(100);
        if(existing.length>=100)throw new PlatformError('Classroom announcement limit reached.',413);
        const [row]=await tx.insert(classroomAnnouncements).values({classroom:c.room,...values}).returning({id:classroomAnnouncements.id});
        if(c.publish<=new Date()){
          const students=await tx.select({user:classroomMembers.user}).from(classroomMembers).where(and(eq(classroomMembers.classroom,c.room),eq(classroomMembers.status,'active')));
          for(const student of students)await academicNotice(tx,c.room,student.user,'announcement',row.id);
        }
      }
      return;
    }
    requireInstructor(scope);
    if(c.op==='delete-empty'){
      if(!scope.room.archivedAt)throw new PlatformError('Archive this classroom first.',409);
      const occupied=await Promise.all([
        tx.select({id:classroomAssignments.id}).from(classroomAssignments).where(eq(classroomAssignments.classroom,c.room)).limit(1),
        tx.select({id:classroomMembers.user}).from(classroomMembers).where(eq(classroomMembers.classroom,c.room)).limit(1),
        tx.select({id:classroomAnnouncements.id}).from(classroomAnnouncements).where(eq(classroomAnnouncements.classroom,c.room)).limit(1),
        tx.select({id:classroomRubrics.id}).from(classroomRubrics).where(eq(classroomRubrics.classroom,c.room)).limit(1),
      ]);
      if(occupied.some(rows=>rows.length))throw new PlatformError('Classrooms containing academic records must remain archived.',409);
      await tx.delete(classrooms).where(eq(classrooms.id,c.room));
      await audit(tx,user,'classroom.delete-empty','classroom',c.room,'Archived classroom without academic records deleted');
      return;
    }
    if(c.op==='duplicate')return saveClassroom(tx,user,classroomInput.parse({...scope.room.profile,name:(scope.room.name+' copy').slice(0,120),timezone:scope.room.timezone,capacity:scope.room.capacity}));
    if(c.op==='archive'||c.op==='restore'){
      await tx.update(classrooms).set({archivedAt:c.op==='archive'?new Date():null}).where(eq(classrooms.id,c.room));
      return;
    }
    if(c.op==='assignment-state'){
      const assignment=await assignmentScope(tx,scope,c.id);
      if(assignment.status==='archived')throw new PlatformError('This assignment is archived.',409);
      await tx.update(classroomAssignments).set({status:c.status,version:assignment.version+1}).where(eq(classroomAssignments.id,c.id));
      await audit(tx,user,'classroom.assignment.'+c.status,'assignment',c.id,'Assignment state updated');
      if(c.status==='published'&&assignment.status==='draft'&&(!assignment.policy.publishAt||new Date(String(assignment.policy.publishAt))<=new Date())){
        const students=await tx.select({user:classroomMembers.user}).from(classroomMembers).where(and(eq(classroomMembers.classroom,c.room),eq(classroomMembers.status,'active')));
        for(const student of students)await academicNotice(tx,c.room,student.user,'assignment',c.id);
      }
    }
  });
}

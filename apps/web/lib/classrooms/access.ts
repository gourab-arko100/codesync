import {and,eq} from 'drizzle-orm';
import {classroomAssignments,classroomMembers,classrooms,facultyApplications,PlatformError,platformActor,type Transaction} from '@codesync/db';

export async function facultyApproved(tx:Transaction,user:string){
  const [row]=await tx.select({status:facultyApplications.status}).from(facultyApplications).where(eq(facultyApplications.user,user)).for('share');
  return row?.status==='approved';
}
export async function classroomScope(tx:Transaction,id:string,user:string,write=false,allowArchive=false){
  await platformActor(tx,user);
  const [room]=await tx.select().from(classrooms).where(eq(classrooms.id,id)).for(write?'update':'share');
  if(!room||room.quarantinedAt)throw new PlatformError('Classroom unavailable.',404);
  const [member]=await tx.select().from(classroomMembers).where(and(eq(classroomMembers.classroom,id),eq(classroomMembers.user,user),eq(classroomMembers.status,'active')));
  const instructor=room.owner===user&&await facultyApproved(tx,user);
  if(!instructor&&!member)throw new PlatformError('Classroom unavailable.',404);
  if(write&&room.archivedAt&&!allowArchive)throw new PlatformError('This classroom is archived.',409);
  return {room,instructor,assistant:member?.role==='assistant',student:member?.role==='student',permissions:member?.permissions??[]};
}
export type ClassroomScope=Awaited<ReturnType<typeof classroomScope>>;
export function requireInstructor(scope:ClassroomScope){
  if(!scope.instructor)throw new PlatformError('Classroom instructor access required.',403);
}
export function permitted(scope:ClassroomScope,permission:string){
  return scope.instructor||scope.assistant&&scope.permissions.includes(permission);
}
export function requirePermission(scope:ClassroomScope,permission:string){
  if(!permitted(scope,permission))throw new PlatformError('Classroom permission required.',403);
}
export async function assignmentScope(tx:Transaction,scope:ClassroomScope,id:string,now=new Date()){
  const [assignment]=await tx.select().from(classroomAssignments).where(and(eq(classroomAssignments.id,id),eq(classroomAssignments.classroom,scope.room.id)));
  if(!assignment)throw new PlatformError('Assignment unavailable.',404);
  if(!permitted(scope,'assignments')&&!permitted(scope,'submissions')&&!permitted(scope,'evaluate')&&
    (!scope.student||!studentAssignment(assignment,now)))throw new PlatformError('Assignment unavailable.',404);
  return assignment;
}
export function studentAssignment(assignment:typeof classroomAssignments.$inferSelect,now:Date){
  return ['published','closed','archived'].includes(assignment.status)&&
    (typeof assignment.policy.publishAt!=='string'||Date.parse(assignment.policy.publishAt)<=now.getTime());
}

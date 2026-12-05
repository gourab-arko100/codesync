import {randomBytes} from 'node:crypto';
import {and,count,eq,gt,isNull} from 'drizzle-orm';
import {audit,classroomInvites,classroomMembers,classrooms,facultyApplications,PlatformError,platformActor,users,type Transaction} from '@codesync/db';
import {fingerprint} from '../academic/package';
import {classroomScope,facultyApproved,requireInstructor,requirePermission} from './access';
import type {classroomInput,facultyInput} from './contracts';
import type {z} from 'zod';

export async function applyFaculty(tx:Transaction,user:string,profile:z.infer<typeof facultyInput>){
  await platformActor(tx,user);
  const [record]=await tx.select().from(facultyApplications).where(eq(facultyApplications.user,user)).for('update');
  if(record?.status==='approved'||record?.status==='pending')throw new PlatformError('Your faculty application is already recorded.',409);
  await tx.insert(facultyApplications).values({user,profile}).onConflictDoUpdate({target:facultyApplications.user,set:{profile,status:'pending',reason:'',updatedAt:new Date()}});
}
export async function decideFaculty(tx:Transaction,actor:string,user:string,status:'approved'|'rejected'|'revoked',reason:string){
  await platformActor(tx,actor,'administrator');
  const [record]=await tx.select().from(facultyApplications).where(eq(facultyApplications.user,user)).for('update');
  if(!record||status==='revoked'&&record.status!=='approved'||status!=='revoked'&&record.status!=='pending')throw new PlatformError('This faculty decision is no longer available.',409);
  if(status==='approved')await platformActor(tx,user);
  await tx.update(facultyApplications).set({status,reason,updatedAt:new Date()}).where(eq(facultyApplications.user,user));
  await audit(tx,actor,'faculty.'+status,'account',user,reason);
}
export async function saveClassroom(tx:Transaction,actor:string,input:z.infer<typeof classroomInput>,id?:string){
  const {name,timezone,capacity,...profile}=input;
  if(id){
    const scope=await classroomScope(tx,id,actor,true);
    requireInstructor(scope);
    const [total]=await tx.select({total:count()}).from(classroomMembers).where(and(eq(classroomMembers.classroom,id),eq(classroomMembers.status,'active')));
    if(total.total>capacity)throw new PlatformError('Capacity is below the active roster.',409);
    await tx.update(classrooms).set({name,timezone,capacity,profile}).where(eq(classrooms.id,id));
    return id;
  }
  await platformActor(tx,actor);
  if(!await facultyApproved(tx,actor))throw new PlatformError('Approved faculty access is required.',403);
  const [account]=await tx.select({id:users.id}).from(users).where(eq(users.id,actor)).for('update');
  const [quota]=await tx.select({total:count()}).from(classrooms).where(eq(classrooms.owner,account.id));
  if(quota.total>=25)throw new PlatformError('This faculty account has reached its 25-classroom limit.',413);
  const [room]=await tx.insert(classrooms).values({owner:actor,name,timezone,capacity,profile}).returning({id:classrooms.id});
  await audit(tx,actor,'classroom.create','classroom',room.id,'Classroom created');
  return room.id;
}
export async function inviteClassroom(tx:Transaction,id:string,actor:string,recipient?:string){
  const scope=await classroomScope(tx,id,actor,true);
  requirePermission(scope,'enrollment');
  if(recipient)await platformActor(tx,recipient);
  const now=new Date();
  const [open]=await tx.select({total:count()}).from(classroomInvites).where(and(eq(classroomInvites.classroom,id),isNull(classroomInvites.revokedAt),gt(classroomInvites.expires,now)));
  if(open.total>=15)throw new PlatformError('Revoke an existing code before creating another.',413);
  const token=randomBytes(24).toString('base64url');
  await tx.insert(classroomInvites).values({classroom:id,recipient,hash:fingerprint(token),expires:new Date(now.getTime()+7*86400000)});
  return token;
}
export async function requestEnrollment(tx:Transaction,user:string,token:string){
  await platformActor(tx,user);
  const match=eq(classroomInvites.hash,fingerprint(token));
  const [lookup]=await tx.select({room:classroomInvites.classroom}).from(classroomInvites).where(match);
  if(!lookup)throw new PlatformError('Enrollment code unavailable.',404);
  const [room]=await tx.select().from(classrooms).where(eq(classrooms.id,lookup.room)).for('update');
  const [invite]=await tx.select().from(classroomInvites).where(and(match,isNull(classroomInvites.revokedAt),gt(classroomInvites.expires,new Date())));
  if(!invite||!room||room.archivedAt||room.quarantinedAt||room.owner===user||invite.recipient&&invite.recipient!==user)
    throw new PlatformError('Enrollment code unavailable.',404);
  const [queue]=await tx.select({total:count()}).from(classroomMembers).where(and(eq(classroomMembers.classroom,room.id),eq(classroomMembers.status,'pending')));
  if(queue.total>=150)throw new PlatformError('The enrollment queue is full.',413);
  await tx.insert(classroomMembers).values({classroom:room.id,user}).onConflictDoUpdate({target:[classroomMembers.classroom,classroomMembers.user],
    set:{status:'pending',role:'student',permissions:[]},setWhere:and(eq(classroomMembers.classroom,room.id),eq(classroomMembers.status,'withdrawn'))});
}
export async function changeEnrollment(tx:Transaction,id:string,actor:string,user:string,op:'approve'|'remove'|'withdraw'|'assistant',permissions:string[]=[]){
  const scope=await classroomScope(tx,id,actor,true);
  if(op==='withdraw'){
    if(user!==actor||!scope.student)throw new PlatformError('Only a student can withdraw their own enrollment.',403);
  }else if(op==='assistant')requireInstructor(scope);
  else requirePermission(scope,'enrollment');
  const match=and(eq(classroomMembers.classroom,id),eq(classroomMembers.user,user));
  const [member]=await tx.select().from(classroomMembers).where(match);
  if(!member||op==='approve'&&member.status!=='pending'||op==='assistant'&&member.status!=='active')
    throw new PlatformError('Enrollment record unavailable.',404);
  if(member.role==='assistant'&&!scope.instructor)throw new PlatformError('Instructor access required.',403);
  if(op==='approve'){
    await platformActor(tx,user);
    const [active]=await tx.select({total:count()}).from(classroomMembers).where(and(eq(classroomMembers.classroom,id),eq(classroomMembers.status,'active')));
    if(active.total>=scope.room.capacity)throw new PlatformError('Classroom capacity has been reached.',409);
  }
  await tx.update(classroomMembers).set(op==='assistant'?{role:permissions.length?'assistant':'student',permissions}:
    {status:op==='approve'?'active':op==='remove'?'removed':'withdrawn',permissions:[]}).where(match);
  await audit(tx,actor,'classroom.enrollment.'+op,'classroom',id,op==='assistant'?'Teaching assistant permissions updated':'Enrollment status changed');
}

export async function handoffClassroom(tx:Transaction,id:string,actor:string,recipient:string,reason:string){
  const scope=await classroomScope(tx,id,actor,true,true);
  requireInstructor(scope);
  if(actor===recipient)throw new PlatformError('Choose a different instructor.',409);
  await platformActor(tx,recipient);
  const [eligible]=await tx.select().from(classroomMembers).where(and(eq(classroomMembers.classroom,id),
    eq(classroomMembers.user,recipient),eq(classroomMembers.role,'assistant'),eq(classroomMembers.status,'active')));
  if(!eligible||!await facultyApproved(tx,recipient))throw new PlatformError('Select an active assistant with approved faculty access.',403);
  await tx.select({id:users.id}).from(users).where(eq(users.id,recipient)).for('update');
  const [quota]=await tx.select({total:count()}).from(classrooms).where(eq(classrooms.owner,recipient));
  if(quota.total>=25)throw new PlatformError('The receiving instructor has reached the classroom limit.',409);
  await tx.update(classrooms).set({owner:recipient}).where(eq(classrooms.id,id));
  await tx.update(classroomMembers).set({status:'removed',permissions:[]}).where(and(eq(classroomMembers.classroom,id),eq(classroomMembers.user,recipient)));
  await audit(tx,actor,'classroom.owner.transfer','classroom',id,'Recipient '+recipient+' · '+reason);
}

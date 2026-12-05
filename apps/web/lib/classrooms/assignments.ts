import {and,count,eq} from 'drizzle-orm';
import {assignmentExtensions,assignmentLinks,assignmentTeamInvites,assignmentTeamMembers,assignmentTeams,audit,classroomAssignments,classroomMembers,
  classroomRubrics,files,members,PlatformError,projectScope,projects,type Transaction} from '@codesync/db';
import * as Y from 'yjs';
import {assignmentScope,classroomScope,requireInstructor,type ClassroomScope} from './access';
import {assignmentInput,policyInput,criterionInput} from './contracts';
import type {z} from 'zod';

type Assignment=typeof classroomAssignments.$inferSelect;
export async function saveAssignment(tx:Transaction,room:string,user:string,input:z.infer<typeof assignmentInput>,id?:string){
  const scope=await classroomScope(tx,room,user,true);
  requireInstructor(scope);
  if(input.policy.rubric){
    const [rubric]=await tx.select().from(classroomRubrics).where(and(eq(classroomRubrics.classroom,room),eq(classroomRubrics.id,input.policy.rubric)));
    if(!rubric||rubric.criteria.reduce((sum,criterion)=>sum+criterion.max,0)!==input.policy.maxMarks)
      throw new PlatformError('Use a classroom rubric whose criteria add up to the assignment maximum.',409);
  }
  if(id){
    const old=await assignmentScope(tx,scope,id);
    if(old.status==='archived'||old.mode!==input.mode)throw new PlatformError('Archived assignments and assignment mode cannot be edited.',409);
    await tx.update(classroomAssignments).set({...input,version:old.version+1}).where(eq(classroomAssignments.id,id));
    await audit(tx,user,'classroom.assignment.update','assignment',id,'Assignment policy updated');
    return id;
  }
  const [quota]=await tx.select({total:count()}).from(classroomAssignments).where(eq(classroomAssignments.classroom,room));
  if(quota.total>=40)throw new PlatformError('This classroom has reached its assignment limit.',413);
  const [created]=await tx.insert(classroomAssignments).values({classroom:room,...input}).returning({id:classroomAssignments.id});
  return created.id;
}
export async function saveRubric(tx:Transaction,room:string,user:string,name:string,criteria:z.infer<typeof criterionInput>[],base?:string){
  const scope=await classroomScope(tx,room,user,true);
  requireInstructor(scope);
  const [quota]=await tx.select({total:count()}).from(classroomRubrics).where(eq(classroomRubrics.classroom,room));
  if(quota.total>=60||criteria.reduce((sum,line)=>sum+line.max,0)>1000)throw new PlatformError('Rubric count or total mark limit exceeded.',413);
  const [prior]=base?await tx.select().from(classroomRubrics).where(and(eq(classroomRubrics.id,base),eq(classroomRubrics.classroom,room))):[];
  if(base&&!prior)throw new PlatformError('Rubric unavailable.',404);
  const [row]=await tx.insert(classroomRubrics).values({classroom:room,name,criteria,version:(prior?.version??0)+1}).returning({id:classroomRubrics.id});
  return row.id;
}
export async function subjects(tx:Transaction,scope:ClassroomScope,assignment:Assignment,user:string){
  if(!scope.student)throw new PlatformError('Student enrollment required.',403);
  if(assignment.mode==='individual')return {subject:user,roster:[user],leader:user,label:'Individual submission'};
  const [team]=await tx.select({id:assignmentTeams.id,name:assignmentTeams.name,leader:assignmentTeams.leader}).from(assignmentTeamMembers)
    .innerJoin(assignmentTeams,and(eq(assignmentTeams.id,assignmentTeamMembers.team),eq(assignmentTeams.assignment,assignment.id)))
    .where(and(eq(assignmentTeamMembers.assignment,assignment.id),eq(assignmentTeamMembers.user,user)));
  if(!team)throw new PlatformError('Join an assignment team first.',409);
  const roster=await tx.select({id:assignmentTeamMembers.user}).from(assignmentTeamMembers)
    .innerJoin(classroomMembers,and(eq(classroomMembers.classroom,scope.room.id),eq(classroomMembers.user,assignmentTeamMembers.user),eq(classroomMembers.status,'active'),eq(classroomMembers.role,'student')))
    .where(and(eq(assignmentTeamMembers.assignment,assignment.id),eq(assignmentTeamMembers.team,team.id))).orderBy(assignmentTeamMembers.user);
  return {subject:team.id,roster:roster.map(row=>row.id),leader:team.leader,label:team.name};
}
export async function manageTeam(tx:Transaction,room:string,user:string,assignmentId:string,input:{op:'create'|'add'|'leave'|'leader';name?:string;team?:string;student?:string}){
  const scope=await classroomScope(tx,room,user,true);
  const assignment=await assignmentScope(tx,scope,assignmentId);
  if(assignment.mode!=='team'||!scope.instructor&&(!scope.student||assignment.status!=='published'))throw new PlatformError('Team changes are unavailable.',403);
  const student=scope.instructor?input.student??user:input.op==='add'?input.student??user:user;
  const [active]=await tx.select().from(classroomMembers).where(and(eq(classroomMembers.classroom,room),eq(classroomMembers.user,student),eq(classroomMembers.status,'active'),eq(classroomMembers.role,'student')));
  if(!active)throw new PlatformError('Choose an active student in this classroom.',404);
  const match=and(eq(assignmentTeamMembers.assignment,assignmentId),eq(assignmentTeamMembers.user,student));
  const [membership]=await tx.select().from(assignmentTeamMembers).where(match);
  if(input.op==='create'){
    if(!input.name||membership)throw new PlatformError('Choose a name and leave the existing team first.',409);
    const [team]=await tx.insert(assignmentTeams).values({assignment:assignmentId,leader:student,name:input.name}).returning({id:assignmentTeams.id});
    await tx.insert(assignmentTeamMembers).values({assignment:assignmentId,team:team.id,user:student});
    return team.id;
  }
  const teamId=input.team??membership?.team;
  if(!teamId)throw new PlatformError('Team unavailable.',404);
  const [team]=await tx.select().from(assignmentTeams).where(and(eq(assignmentTeams.id,teamId),eq(assignmentTeams.assignment,assignmentId)));
  if(!team)throw new PlatformError('Team unavailable.',404);
  if(input.op==='leave'){
    if(membership?.team!==team.id)throw new PlatformError('Team membership unavailable.',404);
    if(team.leader===student)throw new PlatformError('Transfer leadership before removing the leader.',409);
    await tx.delete(assignmentTeamMembers).where(match);
  }else{
    if(!scope.instructor)throw new PlatformError('Ask the instructor to approve the roster change.',403);
    if(input.op==='leader'){
      if(membership?.team!==team.id)throw new PlatformError('Choose a current team member.',409);
      await tx.update(assignmentTeams).set({leader:student}).where(eq(assignmentTeams.id,team.id));
    }else{
      if(membership)throw new PlatformError('This student already belongs to a team.',409);
      const [size]=await tx.select({total:count()}).from(assignmentTeamMembers).where(eq(assignmentTeamMembers.team,team.id));
      if(size.total>=policyInput.parse(assignment.policy).maxTeam)throw new PlatformError('Team capacity reached.',409);
      await tx.insert(assignmentTeamMembers).values({assignment:assignmentId,team:team.id,user:student});
    }
  }
  await audit(tx,user,'classroom.team.'+input.op,'assignment',assignmentId,'Team roster updated');
}
export async function linkProject(tx:Transaction,room:string,user:string,assignmentId:string,existing?:string){
  const scope=await classroomScope(tx,room,user,true);
  const assignment=await assignmentScope(tx,scope,assignmentId);
  if(assignment.status!=='published')throw new PlatformError('Project linking is unavailable.',409);
  const subject=await subjects(tx,scope,assignment,user);
  if(subject.leader!==user)throw new PlatformError('Only the team leader can link a project.',403);
  let project=existing;
  if(project){
    const access=await projectScope(tx,project,user,'owner');
    if(access.project.archivedAt)throw new PlatformError('Restore the project before linking it.',409);
  }else{
    const [quota]=await tx.select({total:count()}).from(members).where(and(eq(members.user,user),eq(members.role,'owner')));
    if(quota.total>=25)throw new PlatformError('Project ownership limit reached.',413);
    const [created]=await tx.insert(projects).values({name:assignment.title.slice(0,100),description:'Classroom assignment project'}).returning({id:projects.id});
    project=created.id;
    await tx.insert(members).values({project,user,role:'owner'});
    const template=policyInput.parse(assignment.policy).template;
    const doc=new Y.Doc();
    try{
      doc.getText('content').insert(0,'# '+assignment.title+'\n\n'+(template==='web'?'## Installation\n\n## User guide\n':template==='research'?'## Methods\n\n## Findings\n':'## Getting started\n'));
      await tx.insert(files).values({project,path:'README.md',state:Buffer.from(Y.encodeStateAsUpdate(doc))});
    }finally{doc.destroy();}
  }
  await tx.insert(assignmentLinks).values({assignment:assignmentId,subject:subject.subject,project})
    .onConflictDoUpdate({target:[assignmentLinks.assignment,assignmentLinks.subject],set:{project}});
  return project;
}
export async function extendDeadline(tx:Transaction,room:string,user:string,id:string,subject:string,deadline:Date,reason:string){
  const scope=await classroomScope(tx,room,user,true);
  requireInstructor(scope);
  const assignment=await assignmentScope(tx,scope,id);
  if(deadline<=new Date(assignment.policy.deadline as string))throw new PlatformError('An extension must follow the assignment deadline.',409);
  const valid=assignment.mode==='team'?(await tx.select().from(assignmentTeams).where(and(eq(assignmentTeams.assignment,id),eq(assignmentTeams.id,subject))).limit(1)).length:
    (await tx.select().from(classroomMembers).where(and(eq(classroomMembers.classroom,room),eq(classroomMembers.user,subject),eq(classroomMembers.role,'student'),eq(classroomMembers.status,'active'))).limit(1)).length;
  if(!valid)throw new PlatformError('Assignment subject unavailable.',404);
  await tx.insert(assignmentExtensions).values({assignment:id,subject,deadline,reason})
    .onConflictDoUpdate({target:[assignmentExtensions.assignment,assignmentExtensions.subject],set:{deadline,reason}});
  await audit(tx,user,'classroom.deadline.extend','assignment',id,reason);
  if(assignment.mode!=='team')return [subject];
  const roster=await tx.select({user:assignmentTeamMembers.user}).from(assignmentTeamMembers)
    .innerJoin(classroomMembers,and(eq(classroomMembers.classroom,room),eq(classroomMembers.user,assignmentTeamMembers.user),eq(classroomMembers.status,'active'),eq(classroomMembers.role,'student')))
    .where(and(eq(assignmentTeamMembers.assignment,id),eq(assignmentTeamMembers.team,subject)));
  return roster.map(row=>row.user);
}

export async function teamInvitation(tx:Transaction,room:string,user:string,id:string,op:'invite'|'accept'|'decline',target:string){
  const scope=await classroomScope(tx,room,user,true);
  const assignment=await assignmentScope(tx,scope,id);
  if(!scope.student||assignment.mode!=='team'||assignment.status!=='published')
    throw new PlatformError('Assignment team invitations are unavailable.',403);
  if(op==='invite'){
    const context=await subjects(tx,scope,assignment,user);
    if(context.leader!==user||target===user)throw new PlatformError('Choose an eligible classmate as team leader.',403);
    const [student]=await tx.select().from(classroomMembers).where(and(eq(classroomMembers.classroom,room),eq(classroomMembers.user,target),
      eq(classroomMembers.status,'active'),eq(classroomMembers.role,'student')));
    const [existing]=await tx.select().from(assignmentTeamMembers).where(and(eq(assignmentTeamMembers.assignment,id),eq(assignmentTeamMembers.user,target)));
    if(!student||existing)throw new PlatformError('This classmate is unavailable for the team.',409);
    const [quota]=await tx.select({total:count()}).from(assignmentTeamInvites).where(eq(assignmentTeamInvites.team,context.subject));
    const [prior]=await tx.select().from(assignmentTeamInvites).where(and(eq(assignmentTeamInvites.team,context.subject),eq(assignmentTeamInvites.recipient,target)));
    if(!prior&&quota.total>=40)throw new PlatformError('Team invitation limit reached.',413);
    const expires=new Date(Date.now()+7*86400000);
    const [invite]=await tx.insert(assignmentTeamInvites).values({assignment:id,team:context.subject,recipient:target,sender:user,expires})
      .onConflictDoUpdate({target:[assignmentTeamInvites.team,assignmentTeamInvites.recipient],set:{sender:user,status:'pending',expires}}).returning();
    return {recipient:target,key:invite.id};
  }
  const [invite]=await tx.select().from(assignmentTeamInvites).where(and(eq(assignmentTeamInvites.id,target),eq(assignmentTeamInvites.assignment,id),
    eq(assignmentTeamInvites.recipient,user),eq(assignmentTeamInvites.status,'pending')));
  if(!invite||invite.expires<=new Date())throw new PlatformError('Team invitation unavailable.',404);
  if(op==='accept'){
    const [existing]=await tx.select().from(assignmentTeamMembers).where(and(eq(assignmentTeamMembers.assignment,id),eq(assignmentTeamMembers.user,user)));
    const [size]=await tx.select({total:count()}).from(assignmentTeamMembers).where(eq(assignmentTeamMembers.team,invite.team));
    if(existing||size.total>=policyInput.parse(assignment.policy).maxTeam)throw new PlatformError('You already have a team or this team is at capacity.',409);
    await tx.insert(assignmentTeamMembers).values({assignment:id,team:invite.team,user});
  }
  await tx.update(assignmentTeamInvites).set({status:op==='accept'?'accepted':'declined'}).where(eq(assignmentTeamInvites.id,invite.id));
  await audit(tx,user,'classroom.team.invitation.'+op,'assignment',id,'Team invitation response recorded');
}

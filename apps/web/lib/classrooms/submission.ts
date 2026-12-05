import JSZip from 'jszip';
import {and,desc,eq,sql} from 'drizzle-orm';
import {assignmentExtensions,assignmentLinks,audit,classroomArtifacts,classroomAssignments,classroomAttempts,classroomEvaluations,classroomFeedbackNotes,classroomGradeRevisions,classroomIndividualGrades,
  classroomRubrics,createSnapshot,notifications,notificationSettings,PlatformError,projectScope,submissions,users,type Transaction} from '@codesync/db';
import {assemblePackage,fingerprint,packageZip,type PackageValidation} from '../academic/package';
import {submissionInput} from '../academic/contracts';
import {assignmentScope,classroomScope,permitted,requireInstructor,requirePermission,type ClassroomScope} from './access';
import {subjects} from './assignments';
import {effectiveWindow,policyInput,marksInput} from './contracts';
import type {z} from 'zod';

const artifactLimit=2*1024*1024;
export async function academicNotice(tx:Transaction,room:string,user:string,event:string,key:string){
  const [settings]=await tx.select().from(notificationSettings).where(eq(notificationSettings.user,user));
  if(!settings?.disabled.includes('system'))await tx.insert(notifications).values({recipient:user,key:'classroom:'+key,event:'classroom.'+event,category:'system',announcement:room}).onConflictDoNothing();
}
export async function submitAssignment(tx:Transaction,room:string,user:string,assignmentId:string,packageId:string,request:string){
  const scope=await classroomScope(tx,room,user,true);
  if(!scope.student)throw new PlatformError('Active student enrollment is required.',403);
  const assignment=await assignmentScope(tx,scope,assignmentId);
  const [repeat]=await tx.select({id:classroomAttempts.id}).from(classroomAttempts).where(and(eq(classroomAttempts.assignment,assignmentId),eq(classroomAttempts.actor,user),eq(classroomAttempts.request,request)));
  if(repeat)return repeat.id;
  if(assignment.status!=='published')throw new PlatformError('The assignment is closed to new attempts.',409);
  const policy=policyInput.parse(assignment.policy);
  const subject=await subjects(tx,scope,assignment,user);
  if(subject.leader!==user)throw new PlatformError('Only the team leader can submit.',403);
  if(assignment.mode==='team'&&(subject.roster.length<policy.minTeam||subject.roster.length>policy.maxTeam))
    throw new PlatformError('The active team roster does not satisfy the assignment policy.',409);
  const [extension]=await tx.select().from(assignmentExtensions).where(and(eq(assignmentExtensions.assignment,assignmentId),eq(assignmentExtensions.subject,subject.subject)));
  const now=new Date();
  const window=effectiveWindow(policy,extension?.deadline,now);
  if(!window.open)throw new PlatformError('The submission window is closed.',409);
  const [previous]=await tx.select({number:classroomAttempts.number}).from(classroomAttempts).where(and(eq(classroomAttempts.assignment,assignmentId),eq(classroomAttempts.subject,subject.subject))).orderBy(desc(classroomAttempts.number)).limit(1);
  const number=(previous?.number??0)+1;
  if(number>policy.attempts)throw new PlatformError('The assignment attempt limit has been reached.',409);
  const [link]=await tx.select().from(assignmentLinks).where(and(eq(assignmentLinks.assignment,assignmentId),eq(assignmentLinks.subject,subject.subject)));
  if(!link?.project)throw new PlatformError('Link an eligible project first.',409);
  const project=link.project;
  const projectAccess=await projectScope(tx,project,user,'owner');
  if(projectAccess.project.archivedAt)throw new PlatformError('Restore the project before submitting.',409);
  const [prepared]=await tx.select().from(submissions).where(and(eq(submissions.id,packageId),eq(submissions.project,project),eq(submissions.creator,user)));
  if(!prepared||!['prepared','generated'].includes(prepared.status))throw new PlatformError('Validate a private submission package for the linked project first.',409);
  const configuration=submissionInput.parse(prepared.configuration);
  if(configuration.sourceFiles.length||!configuration.source)throw new PlatformError('A classroom submission requires a complete source snapshot.',409);
  if(policy.requireSnapshot&&!configuration.snapshot)throw new PlatformError('Choose a saved snapshot in the preparation workspace.',409);
  if(policy.requireDocs&&!configuration.docs.length||policy.requireReport&&!configuration.reports.length)
    throw new PlatformError('Select the required documentation and reports.',409);
  const [storage]=await tx.execute<{total:number}>(sql`select coalesce(sum(octet_length(b.bytes)),0)::int total from classroom_artifacts b join classroom_attempts a on a.id=b.attempt join classroom_assignments s on s.id=a.assignment where s.classroom=${room}`).then(r=>r.rows);
  if(storage.total>=24*1024*1024)throw new PlatformError('Classroom artifact storage is full.',413);
  const validated=await assemblePackage(tx,project,user,prepared.id,configuration,now);
  if(validated.validation.errors.length||(prepared.validation as PackageValidation|null)?.identity!==validated.validation.identity)
    throw new PlatformError('The prepared package is stale. Revalidate it in the project before submitting.',409);
  const snapshot=configuration.snapshot??(await createSnapshot(tx,project,user,'Classroom attempt '+number,'Source checkpoint for classroom submission')).id;
  const attempt=crypto.randomUUID();
  const plan=await assemblePackage(tx,project,user,attempt,{...configuration,snapshot,requireReadme:configuration.requireReadme||policy.requireReadme,
    requireAcademic:configuration.requireAcademic||policy.requireAcademic},now);
  const extensions=new Set(policy.allowedExtensions.map(ext=>ext.toLowerCase()));
  if(plan.entries.some(entry=>entry.bytes.length>policy.maxEntryKiB*1024))throw new PlatformError('At least one entry exceeds the assignment file size limit.',413);
  if(extensions.size&&plan.entries.some(entry=>!extensions.has(entry.path.split('/').at(-1)!.split('.').at(-1)!.toLowerCase())))
    throw new PlatformError('At least one entry has a file type outside the assignment allowlist.',409);
  if(plan.validation.errors.length)throw new PlatformError(plan.validation.errors.slice(0,3).join(' '),409);
  const bytes=await packageZip(plan);
  if(bytes.length>artifactLimit||bytes.length+storage.total>24*1024*1024)throw new PlatformError('The archive exceeds the classroom storage limit.',413);
  const [rubric]=policy.rubric?await tx.select().from(classroomRubrics).where(and(eq(classroomRubrics.id,policy.rubric),eq(classroomRubrics.classroom,room))):[];
  const [owner]=await tx.select({name:users.name}).from(users).where(eq(users.id,user));
  await tx.insert(classroomAttempts).values({id:attempt,assignment:assignmentId,actor:user,subject:subject.subject,roster:subject.roster,
    label:assignment.mode==='team'?subject.label:owner.name,number,request,title:assignment.title,snapshot,
    fingerprint:fingerprint(JSON.stringify(plan.manifest,null,2)),manifest:{package:plan.manifest,policy,deadline:extension?.deadline?.toISOString(),artifactSha256:fingerprint(bytes)},
    validation:plan.validation,late:window.late,policyVersion:assignment.version,createdAt:now,
    rubric:rubric?.criteria??[{name:'Overall',guidance:'Evaluate the submitted revision using the assignment instructions.',max:policy.maxMarks}]});
  await tx.insert(classroomArtifacts).values({attempt,bytes});
  await academicNotice(tx,room,user,'submitted',attempt);
  return attempt;
}
export async function attemptScope(tx:Transaction,scope:ClassroomScope,id:string,user:string,staffOnly=false){
  const [result]=await tx.select({attempt:classroomAttempts,assignment:classroomAssignments})
    .from(classroomAttempts).innerJoin(classroomAssignments,and(eq(classroomAssignments.id,classroomAttempts.assignment),eq(classroomAssignments.classroom,scope.room.id)))
    .where(eq(classroomAttempts.id,id));
  if(!result)throw new PlatformError('Submission unavailable.',404);
  const staff=permitted(scope,'submissions')||permitted(scope,'evaluate');
  if(!staff&&(staffOnly||!scope.student||!result.attempt.roster.includes(user)))throw new PlatformError('Submission unavailable.',404);
  return {...result,staff};
}
export async function evaluateAttempt(tx:Transaction,room:string,user:string,id:string,input:{
  op:'draft'|'finalized'|'publish'|'revise';marks?:z.infer<typeof marksInput>;feedback?:string;reason?:string;
}){
  const scope=await classroomScope(tx,room,user,true);
  const {attempt,assignment}=await attemptScope(tx,scope,id,user,true);
  if(assignment.policy.latestOnly&&input.op!=='revise'){
    const [latest]=await tx.select({id:classroomAttempts.id}).from(classroomAttempts).where(and(eq(classroomAttempts.assignment,assignment.id),eq(classroomAttempts.subject,attempt.subject))).orderBy(desc(classroomAttempts.number)).limit(1);
    if(latest?.id!==id)throw new PlatformError('This assignment evaluates the latest attempt only.',409);
  }
  requirePermission(scope,'evaluate');
  if(input.op==='publish'||input.op==='revise')requireInstructor(scope);
  const match=eq(classroomEvaluations.attempt,id);
  const [current]=await tx.select().from(classroomEvaluations).where(match);
  if(input.op==='publish'&&current?.status!=='finalized'||input.op==='revise'&&(!current||!['published','revised'].includes(current.status)||!input.reason)||
    (input.op==='draft'||input.op==='finalized')&&current&&['published','revised'].includes(current.status))
    throw new PlatformError('The evaluation cannot change to that state.',409);
  const marks=input.op==='publish'?current!.marks:input.marks??[];
  if(marks.length!==attempt.rubric.length||marks.some((mark,index)=>mark.score>attempt.rubric[index].max))
    throw new PlatformError('Enter a valid score for every criterion.',409);
  const total=marks.reduce((sum,mark)=>sum+mark.score,0);
  const status=input.op==='publish'?'published':input.op==='revise'?'revised':input.op;
  const record={actor:user,total,marks,feedback:input.op==='publish'?current!.feedback:input.feedback??'',status,updatedAt:new Date()} as const;
  await tx.insert(classroomEvaluations).values({attempt:id,...record}).onConflictDoUpdate({target:classroomEvaluations.attempt,set:record});
  if(status==='published'||status==='revised'){
    const [revision]=await tx.insert(classroomGradeRevisions).values({attempt:id,actor:user,record,reason:input.reason??'Published by the instructor'}).returning({id:classroomGradeRevisions.id});
    await audit(tx,user,'classroom.grade.'+status,'submission',id,'Academic evaluation publication recorded');
    for(const member of attempt.roster)await academicNotice(tx,room,member,status==='published'?'grade-published':'grade-revised',revision.id);
  }
}

export async function adjustIndividual(tx:Transaction,room:string,actor:string,id:string,student:string,total:number,feedback:string,reason:string){
  const scope=await classroomScope(tx,room,actor,true);
  requireInstructor(scope);
  const {attempt,assignment}=await attemptScope(tx,scope,id,actor,true);
  if(assignment.mode!=='team'||!policyInput.parse((attempt.manifest as {policy:unknown}).policy).allowIndividualAdjustments||!attempt.roster.includes(student))throw new PlatformError('Choose a student from the submitted team roster.',409);
  const [evaluation]=await tx.select().from(classroomEvaluations).where(eq(classroomEvaluations.attempt,id));
  if(!evaluation||!['published','revised'].includes(evaluation.status)||total>attempt.rubric.reduce((sum,item)=>sum+item.max,0))
    throw new PlatformError('Publish the team grade first and enter marks within the captured maximum.',409);
  const [adjustment]=await tx.insert(classroomIndividualGrades).values({attempt:id,student,actor,total,base:evaluation.total,feedback,reason})
    .returning({id:classroomIndividualGrades.id});
  await audit(tx,actor,'classroom.grade.individual','submission',id,'Individual adjustment published');
  await academicNotice(tx,room,student,'grade-revised',adjustment.id);
}

export async function noteFeedback(tx:Transaction,room:string,user:string,id:string,input:{
  kind:'source'|'clarification'|'acknowledgment';path?:string;line?:number;recipient?:string;body:string;
}){
  const scope=await classroomScope(tx,room,user,true);
  const {attempt}=await attemptScope(tx,scope,id,user);
  const [evaluation]=await tx.select({status:classroomEvaluations.status}).from(classroomEvaluations).where(eq(classroomEvaluations.attempt,id));
  if(!evaluation||!['published','revised'].includes(evaluation.status))throw new PlatformError('Feedback discussions open after grade publication.',409);
  const quota=await tx.select({id:classroomFeedbackNotes.id,kind:classroomFeedbackNotes.kind,actor:classroomFeedbackNotes.actor})
    .from(classroomFeedbackNotes).where(eq(classroomFeedbackNotes.attempt,id)).limit(80);
  if(quota.length>=80||input.kind==='acknowledgment'&&quota.some(note=>note.actor===user&&note.kind==='acknowledgment'))
    throw new PlatformError('No additional acknowledgment or feedback can be recorded.',409);
  let recipient:string|null=null;
  if(input.kind==='source'){
    requireInstructor(scope);
    if(input.recipient&&!attempt.roster.includes(input.recipient))throw new PlatformError('Feedback recipient unavailable.',404);
    recipient=input.recipient??null;
    if(input.path){
      const manifest=attempt.manifest as {package:{files:{path:string;bytes:number}[]}};
      const entry=manifest.package.files.find(item=>item.path===input.path);
      if(!entry||entry.bytes>250000||!/\.(?:md|txt|tsx?|jsx?|json|css|html|py|sql|csv|yml|yaml|xml|rs|go|java|c|cpp|h)$/i.test(entry.path)||!input.line)
        throw new PlatformError('Choose a submitted text file and a valid source line.',409);
      const [artifact]=await tx.select().from(classroomArtifacts).where(eq(classroomArtifacts.attempt,id));
      const zip=artifact&&await JSZip.loadAsync(artifact.bytes);
      const text=zip&&await zip.file('CodeSync-Submission/'+entry.path)?.async('string');
      if(text===undefined||input.line>text.split(/\r\n|\n|\r/).length)throw new PlatformError('That line is outside the submitted file.',409);
    }
  }else{
    if(!scope.student||!attempt.roster.includes(user))throw new PlatformError('Student feedback access required.',403);
    recipient=user;
  }
  const [note]=await tx.insert(classroomFeedbackNotes).values({attempt:id,actor:user,recipient,kind:input.kind,
    body:input.body,path:input.kind==='source'?input.path:null,line:input.kind==='source'&&input.path?input.line:null}).returning({id:classroomFeedbackNotes.id});
  if(input.kind==='source'){
    for(const student of recipient?[recipient]:attempt.roster)await academicNotice(tx,room,student,'feedback',note.id);
  }
}

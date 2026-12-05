import Link from 'next/link';
import {notFound} from 'next/navigation';
import {and,desc,eq,inArray,isNull,or} from 'drizzle-orm';
import JSZip from 'jszip';
import {classroomArtifacts,classroomEvaluations,classroomFeedbackNotes,classroomGradeRevisions,classroomIndividualGrades,database,users} from '@codesync/db';
import {session} from '../../../../../lib/session';
import {classroomScope,permitted} from '../../../../../lib/classrooms/access';
import {attemptScope} from '../../../../../lib/classrooms/submission';
import {identifier} from '../../../../../lib/classrooms/contracts';
import {EvaluationForm,FeedbackForm,IndividualForm,PrintReceipt} from './evaluation';
import {SubmittedSource} from './source';

type Manifest={policy:{allowIndividualAdjustments?:boolean};package:{files:{path:string;bytes:number;sha256:string}[];source:unknown};artifactSha256:string};
export const metadata={title:'Classroom submission'};
export default async function AttemptPage({params,searchParams}:{params:Promise<{classroom:string;attempt:string}>;searchParams:Promise<{file?:string;line?:string}>}){
  const {classroom,attempt}=await params;
  const {file,line}=await searchParams;
  const user=await session();
  if(!user||!identifier.safeParse(classroom).success||!identifier.safeParse(attempt).success)notFound();
  const result=await database().transaction(async tx=>{
    const scope=await classroomScope(tx,classroom,user.id);
    const record=await attemptScope(tx,scope,attempt,user.id);
    const [mark]=await tx.select().from(classroomEvaluations).where(eq(classroomEvaluations.attempt,attempt));
    const canEvaluate=permitted(scope,'evaluate');
    const visible=canEvaluate||scope.student&&(mark?.status==='published'||mark?.status==='revised')?mark:undefined;
    const history=canEvaluate||scope.student&&visible?await tx.select().from(classroomGradeRevisions).where(eq(classroomGradeRevisions.attempt,attempt)).orderBy(classroomGradeRevisions.createdAt).limit(30):[];
    const roster=record.attempt.roster.length?await tx.select({id:users.id,name:users.name}).from(users).where(inArray(users.id,record.attempt.roster)):[];
    const notes=!canEvaluate&&!scope.student?[]:await tx.select().from(classroomFeedbackNotes).where(and(eq(classroomFeedbackNotes.attempt,attempt),canEvaluate?undefined:
      or(isNull(classroomFeedbackNotes.recipient),eq(classroomFeedbackNotes.recipient,user.id)))).orderBy(classroomFeedbackNotes.createdAt).limit(80);
    const adjustments=await tx.select().from(classroomIndividualGrades).where(and(eq(classroomIndividualGrades.attempt,attempt),
      canEvaluate?undefined:eq(classroomIndividualGrades.student,user.id))).orderBy(desc(classroomIndividualGrades.createdAt)).limit(40);
    const manifest=record.attempt.manifest as Manifest;
    const entry=typeof file==='string'?manifest.package.files.find(item=>item.path===file):undefined;
    let text:string|undefined;
    if(entry&&entry.bytes<=250000&&/\.(?:md|txt|tsx?|jsx?|json|css|html|py|sql|csv|yml|yaml|xml|rs|go|java|c|cpp|h)$/i.test(entry.path)){
      const [artifact]=await tx.select().from(classroomArtifacts).where(eq(classroomArtifacts.attempt,attempt));
      if(artifact)text=await (await JSZip.loadAsync(artifact.bytes)).file('CodeSync-Submission/'+entry.path)?.async('string');
    }
    return {scope,record,visible,history,manifest,entry,text,canEvaluate,roster,adjustments,notes};
  }).catch(()=>null);
  if(!result)notFound();
  const {scope,record:{attempt:submitted,assignment},visible,history,manifest,entry,text,canEvaluate,roster,adjustments,notes}=result;
  const date=new Intl.DateTimeFormat(undefined,{dateStyle:'long',timeStyle:'long',timeZone:scope.room.timezone}).format(submitted.createdAt);
  const maximum=submitted.rubric.reduce((sum,item)=>sum+item.max,0);
  return <main className="dashboard overview classroom-receipt">
    <nav className="dashboard-views classroom-print-control"><Link href={'/classrooms/'+classroom}>Back to classroom</Link></nav>
    <section><h1>{submitted.title}</h1><h2>Submission receipt</h2>
      <dl><dt>Submission identifier</dt><dd>{submitted.id}</dd><dt>Submitted by</dt><dd>{submitted.label}</dd>
        {assignment.mode==='team'&&<><dt>Submitted roster</dt><dd>{roster.map(student=>student.name).join(', ')}</dd></>}<dt>Attempt</dt><dd>{submitted.number}</dd><dt>Received</dt><dd>{date}</dd>
        <dt>Status</dt><dd>{submitted.late?'Submitted late':'Submitted on time'}</dd>
        <dt>Source snapshot</dt><dd>{submitted.snapshot}</dd><dt>Assignment policy version</dt><dd>{submitted.policyVersion}</dd>
        <dt>Manifest SHA-256</dt><dd className="academic-wrap">{submitted.fingerprint}</dd>
      </dl><PrintReceipt/>
      <p><a href={'/api/classrooms/'+classroom+'?format=receipt&id='+submitted.id}>Download PDF receipt</a>{' · '}<a href={'/api/classrooms/'+classroom+'?format=zip&id='+submitted.id}>Download submitted ZIP</a></p>
    </section>
    <section><h2>Submitted files</h2>
      <ul>{manifest.package.files.map(item=><li key={item.path}><Link href={'?file='+encodeURIComponent(item.path)}>{item.path}</Link> · {item.bytes.toLocaleString()} bytes</li>)}</ul>
      {entry&&text===undefined&&<p>Download the ZIP to inspect this file.</p>}
      {entry&&text!==undefined&&<><h3>{entry.path}</h3><SubmittedSource path={entry.path} text={text} line={Math.min(300000,Math.max(1,Number.parseInt(line??'1',10)||1))}/></>}
      <details><summary>Submission manifest</summary><pre className="academic-prose academic-wrap">{JSON.stringify(manifest,null,2)}</pre></details>
    </section>
    {visible&&<section><h2>Grade and feedback</h2><p>{visible.status} · {visible.total}/{maximum} marks</p>
      <p className="academic-prose">{visible.feedback}</p>
      {visible.marks.map((item,index)=><article key={index}><h3>{submitted.rubric[index]?.name} · {item.score}/{submitted.rubric[index]?.max}</h3><p className="academic-prose">{item.feedback}</p></article>)}
    </section>}

    {notes.length>0&&<section><h2>Feedback discussion</h2>{notes.map(note=><article key={note.id}>
      <p>{note.kind==='source'?'Faculty feedback':note.kind==='clarification'?'Private clarification':'Acknowledgment'}
        {note.path&&<> · <Link href={'?file='+encodeURIComponent(note.path)+'&line='+note.line}>{note.path} line {note.line}</Link></>}</p>
      <p className="academic-prose">{note.body}</p>
    </article>)}</section>}
    {!scope.room.archivedAt&&visible&&['published','revised'].includes(visible.status)&&<FeedbackForm room={classroom} attempt={attempt}
      student={scope.student} instructor={scope.instructor} roster={roster} paths={manifest.package.files.map(item=>item.path)}/>}
    {adjustments.length>0&&<section><h2>Individual adjustments</h2>{adjustments.map(adjustment=><article key={adjustment.id}>
      <p>{roster.find(student=>student.id===adjustment.student)?.name} · {adjustment.total}/{maximum} marks (shared grade at adjustment: {adjustment.base})</p>
      <p className="academic-prose">{adjustment.reason}</p><p className="academic-prose">{adjustment.feedback}</p>
    </article>)}</section>}
    {assignment.mode==='team'&&manifest.policy.allowIndividualAdjustments&&scope.instructor&&!scope.room.archivedAt&&visible&&['published','revised'].includes(visible.status)&&
      <IndividualForm room={classroom} attempt={attempt} roster={roster} maximum={maximum}/>}
    {history.length>0&&<details><summary>Publication history</summary><ul>{history.map(item=><li key={item.id}>
      {item.createdAt.toISOString()} · {String((item.record as {total:number}).total)} marks{canEvaluate?' · '+item.reason:''}</li>)}</ul></details>}
    {canEvaluate&&<EvaluationForm room={classroom} attempt={attempt} rubric={submitted.rubric} current={visible} instructor={scope.instructor} writable={!scope.room.archivedAt}/>}
  </main>;
}

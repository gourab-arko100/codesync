import {eq} from 'drizzle-orm';
import {audit,classroomArtifacts,classroomMembers,database,PlatformError,users} from '@codesync/db';
import {gradebook} from '../../../../lib/classrooms/gradebook';
import {session} from '../../../../lib/session';
import {classroomScope,requireInstructor} from '../../../../lib/classrooms/access';
import {attemptScope} from '../../../../lib/classrooms/submission';
import {csvCell,identifier} from '../../../../lib/classrooms/contracts';

export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{classroom:string}>}){
  const {classroom}=await params;
  const actor=await session();
  if(!actor||!identifier.safeParse(classroom).success)return new Response(null,{status:404});
  const query=new URL(request.url).searchParams;
  try{
    return await database().transaction(async tx=>{
      const scope=await classroomScope(tx,classroom,actor.id);
      const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};

      if(query.get('format')==='receipt'){
        const id=query.get('id');
        if(!identifier.safeParse(id).success)throw new PlatformError('Submission unavailable.',404);
        const {attempt}=await attemptScope(tx,scope,id!,actor.id);
        const {pdfReport}=await import('../../../../lib/academic/pdf');
        const generated=attempt.createdAt.toISOString();
        const output=await pdfReport({version:1,title:'Submission receipt',project:attempt.title,kind:'receipt',generated,
          period:generated,size:'A4',theme:'blue',cover:false,contents:false,groups:[{title:'Recorded submission',
            columns:['Field','Value'],rows:[['Attempt',String(attempt.number)],['Submission ID',attempt.id],['Submitted by',attempt.label],
              ['Received (UTC)',generated],['Status',attempt.late?'Submitted late':'Submitted on time'],['Snapshot',attempt.snapshot],
              ['Policy version',String(attempt.policyVersion)],['Manifest SHA-256',attempt.fingerprint]]}]});
        return new Response(new Uint8Array(output),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="submission-receipt.pdf"'}});
      }
      if(query.get('format')==='zip'){
        const id=query.get('id');
        if(!identifier.safeParse(id).success)throw new PlatformError('Submission unavailable.',404);
        const {attempt}=await attemptScope(tx,scope,id!,actor.id);
        const [artifact]=await tx.select().from(classroomArtifacts).where(eq(classroomArtifacts.attempt,attempt.id));
        if(!artifact)throw new PlatformError('Artifact unavailable.',404);
        return new Response(new Uint8Array(artifact.bytes),{headers:{...headers,'Content-Type':'application/zip','Content-Disposition':'attachment; filename="classroom-submission.zip"'}});
      }
      requireInstructor(scope);
      const format=query.get('format');
      if(format!=='roster'&&format!=='grades')throw new PlatformError('Export unavailable.',404);
      const roster=await tx.select({user:users.id,name:users.name,status:classroomMembers.status,role:classroomMembers.role}).from(classroomMembers)
        .innerJoin(users,eq(users.id,classroomMembers.user)).where(eq(classroomMembers.classroom,classroom)).orderBy(users.name).limit(400);
      const rows:unknown[][]=[];
      if(format==='roster'){
        rows.push(['Name','Role','Enrollment status'],...roster.map(row=>[row.name,row.role,row.status]));
      }else{
        const sort=query.get('sort');
        const data=await gradebook(tx,classroom,actor.id,{export:true,assignment:identifier.safeParse(query.get('assignment')).data,
          search:(query.get('q')??'').slice(0,80),sort:sort==='assignment'||sort==='recent'?sort:'student'});
        rows.push(['Student','Assignment','Submission','Attempt','Evaluation','Published marks','Maximum marks']);
        for(const row of data.rows)rows.push([row.name,row.title,row.attempt?row.late?'Late':'On time':'Missing',row.number,
          row.status??(row.attempt?'Ungraded':''),row.individual_mark??row.team_mark,row.maximum]);
      }
      await audit(tx,actor.id,'classroom.export.'+format,'classroom',classroom,'Authorized academic CSV export');
      return new Response(rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="classroom-'+format+'.csv"'}});
    });
  }catch(error){return new Response(null,{status:error instanceof PlatformError?error.status:409});}
}

import {and,eq} from 'drizzle-orm';
import {assets,database,PlatformError,projectScope,submissions} from '@codesync/db';
import {id} from '@codesync/shared';
import {session} from '../../../../../lib/session';
import {cleanupUncommitted,openAsset,readBounded,storeAsset,uploadLimit} from '../../../../../lib/blob-assets';
import {assemblePackage,fingerprint,packageZip,type PackageValidation} from '../../../../../lib/academic/package';
import {submissionInput,type ReportData} from '../../../../../lib/academic/contracts';
import {downloadableReport} from '../../../../../lib/academic/sharing';
import {csvReport} from '../../../../../lib/academic/report';

export const runtime='nodejs';
export const maxDuration=60;
type Params={params:Promise<{project:string}>};
function attachment(data:Uint8Array|string|ReadableStream<Uint8Array>,mime:string,extension:string){
  return new Response(data as BodyInit,{headers:{'Content-Type':mime,'Content-Disposition':'attachment; filename="codesync-'+extension+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
const fail=(error:unknown)=>error instanceof Error&&'status' in error&&typeof error.status==='number'
  ?Response.json({error:error.message},{status:error.status})
  :Response.json({error:'The selected export is unavailable.'},{status:409});
export async function GET(request:Request,{params}:Params){
  const {project}=await params;
  const actor=await session();
  const query=new URL(request.url).searchParams;
  const record=query.get('id')??'',format=query.get('format');
  if(!actor||!id.safeParse(project).success||!id.safeParse(record).success)return new Response(null,{status:404});
  try{
    return await database().transaction(async tx=>{
      await projectScope(tx,project,actor.id,'read');
      if(format==='zip'){
        const [row]=await tx.select({url:assets.url}).from(submissions).innerJoin(assets,and(eq(assets.id,submissions.asset),eq(assets.project,project)))
          .where(and(eq(submissions.id,record),eq(submissions.project,project),eq(submissions.creator,actor.id)));
        if(!row)throw new PlatformError('No retained archive is available.',404);
        return attachment(await openAsset(row.url),'application/zip','submission.zip');
      }
      if(!['pdf','csv','json'].includes(format??''))throw new PlatformError('Unsupported export format.',400);
      const row=await downloadableReport(tx,project,actor.id,record);
      if(!row?.data)throw new PlatformError('No retained report is available.',404);
      const data=row.data as ReportData;
      if(format==='json')return attachment(JSON.stringify(data,null,2),'application/json','report.json');
      if(format==='csv')return attachment(csvReport(data),'text/csv; charset=utf-8','report.csv');
      const {pdfReport}=await import('../../../../../lib/academic/pdf');
      return attachment(new Uint8Array(await pdfReport(data)),'application/pdf','report.pdf');
    });
  }catch(error){return fail(error);}
}

export async function POST(request:Request,{params}:Params){
  const {project}=await params;
  const actor=await session();
  if(!actor||new URL(request.url).origin!==request.headers.get('origin')||!id.safeParse(project).success)return new Response(null,{status:403});
  const pending:string[]=[];
  try{
    const value=JSON.parse((await readBounded(request.body,2000)).toString('utf8')) as {id?:unknown};
    const record=id.parse(value.id);
    return await database().transaction(async tx=>{
      await projectScope(tx,project,actor.id,'write');
      const where=and(eq(submissions.id,record),eq(submissions.project,project),eq(submissions.creator,actor.id));
      const [row]=await tx.select().from(submissions).where(where);
      if(row?.status!=='prepared')throw new PlatformError('Validate this draft before exporting it.',409);
      const config=submissionInput.parse(row.configuration);
      const plan=await assemblePackage(tx,project,actor.id,row.id,config,new Date(),undefined,AbortSignal.any([request.signal,AbortSignal.timeout(35000)]));
      if(plan.validation.errors.length||(row.validation as PackageValidation|null)?.identity!==plan.validation.identity)
        throw new PlatformError('The validated files changed or became unavailable. Revalidate the draft before exporting.',409);
      const data=await packageZip(plan);
      if(config.retain&&data.length>uploadLimit)throw new PlatformError('This archive is too large to retain. Disable retention and revalidate for a one-time download.',413);
      const asset=config.retain?await storeAsset(tx,project,data,'application/zip',pending,request.signal):null;
      await tx.update(submissions).set({status:'generated',asset,manifest:plan.manifest,validation:plan.validation,fingerprint:fingerprint(JSON.stringify(plan.manifest)),updatedAt:new Date()}).where(where);
      return attachment(new Uint8Array(data),'application/zip','submission.zip');
    });
  }catch(error){if(pending.length)await cleanupUncommitted(pending);return fail(error);}
}

import {and,count,eq} from 'drizzle-orm';
import {activity,assets,database,projectScope,ProjectFeatureError,taskAttachments,taskRow} from '@codesync/db';
import {id} from '@codesync/shared';
import {assetType,cleanupUncommitted,FileRequestError,openAsset,readBounded,storeAsset,uploadLimit} from '../../../../../lib/blob-assets';
import {session} from '../../../../../lib/session';

type Context={params:Promise<{project:string}>};
function errorResponse(error:unknown){
  if(error instanceof ProjectFeatureError||error instanceof FileRequestError)return Response.json({error:error.message},{status:error.status});
  return Response.json({error:'Task attachment could not be accessed.'},{status:502});
}
export async function POST(request:Request,{params}:Context){
  const {project}=await params;
  const url=new URL(request.url);
  const task=url.searchParams.get('task')??'';
  const name=url.searchParams.get('name')??'';
  const user=await session();
  if(!user||request.headers.get('origin')!==url.origin||!id.safeParse(project).success||!id.safeParse(task).success)return new Response(null,{status:403});
  const pending:string[]=[];
  try{
    if(!name||name.length>120||/[\\/:\u0000-\u001f\u007f]/u.test(name))throw new FileRequestError('Invalid attachment name.');
    await database().transaction(async tx=>{await projectScope(tx,project,user.id,'write');await taskRow(tx,project,task);});
    const data=await readBounded(request.body,uploadLimit);
    let mime=assetType(name,data);
    if(!mime&&/\.(txt|md|log|csv|json)$/i.test(name)){
      try{new TextDecoder('utf-8',{fatal:true}).decode(data);mime='text/plain';}catch{throw new FileRequestError('Text attachment must use UTF-8.',415);}
    }
    if(!mime)throw new FileRequestError('Use a PNG, JPEG, GIF, WebP, PDF or supported text attachment.',415);
    const contentType=mime;
    const attachment=await database().transaction(async tx=>{
      await projectScope(tx,project,user.id,'write');
      const row=await taskRow(tx,project,task);
      if(row.archivedAt||row.deletedAt)throw new FileRequestError('Restore the task before adding attachments.',409);
      const [quota]=await tx.select({total:count()}).from(taskAttachments).where(eq(taskAttachments.task,task));
      if(quota.total>=10)throw new FileRequestError('The task already contains 10 attachments.',413);
      const asset=await storeAsset(tx,project,data,contentType,pending,request.signal);
      const [attachment]=await tx.insert(taskAttachments).values({task,asset,name}).returning({id:taskAttachments.id});
      await tx.insert(activity).values({project,actor:user.id,task,kind:'task.attachment',subject:row.title});
      return attachment;
    });
    return Response.json(attachment,{status:201});
  }catch(error){await cleanupUncommitted(pending);return errorResponse(error);}
}
export async function GET(request:Request,{params}:Context){
  const {project}=await params;
  const query=new URL(request.url).searchParams;
  const task=query.get('task')??'';
  const attachment=query.get('attachment')??'';
  const user=await session();
  if(!user||![project,task,attachment].every(value=>id.safeParse(value).success))return new Response(null,{status:404});
  try{
    return await database().transaction(async tx=>{
      await projectScope(tx,project,user.id,'read');
      await taskRow(tx,project,task);
      const [file]=await tx.select({name:taskAttachments.name,url:assets.url}).from(taskAttachments)
        .innerJoin(assets,and(eq(assets.id,taskAttachments.asset),eq(assets.project,project)))
        .where(and(eq(taskAttachments.task,task),eq(taskAttachments.id,attachment)));
      if(!file)throw new ProjectFeatureError('Attachment unavailable.',404);
      return new Response(await openAsset(file.url),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name).replaceAll("'","%27"),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
    });
  }catch(error){return errorResponse(error);}
}

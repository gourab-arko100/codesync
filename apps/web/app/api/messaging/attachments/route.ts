import { auth } from '@clerk/nextjs/server';
import { and,eq,isNull,sql } from 'drizzle-orm';
import { ChatError,database,lockChat,messageAttachments,messages } from '@codesync/db';
import { id,validTreePath } from '@codesync/shared';
import { del,put } from '@vercel/blob';
import { assetType,FileRequestError,openAsset,readBounded } from '../../../../lib/blob-assets';
import { parseArchive } from '../../../../lib/archive';
import { session } from '../../../../lib/session';

const setting=(name:string,fallback:number,max:number)=>{const value=Number(process.env[name]);return Number.isInteger(value)&&value>0&&value<=max?value:fallback;};
const limit=()=>setting('CODESYNC_CHAT_ATTACHMENT_BYTES',3*1024*1024,3*1024*1024);
const quota=()=>setting('CODESYNC_CHAT_STORAGE_BYTES',25*1024*1024,256*1024*1024);
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
function failure(error:unknown){return error instanceof ChatError||error instanceof FileRequestError?
  json({error:error.message},error.status):json({error:'Attachment request failed.'},502);}
async function actor(){
  if(!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)throw new ChatError('Messaging authentication is not configured.',503);
  if(!(await auth()).userId)throw new ChatError('Sign in to use messaging.',401);
  const account=await session();
  if(!account)throw new ChatError('Account unavailable.',403);
  return account.id;
}
function sameOrigin(request:Request){if(request.headers.get('origin')!==new URL(request.url).origin)throw new ChatError('Request origin rejected.',403);}
const key=(value:string|null)=>{const parsed=id.safeParse(value);if(!parsed.success)throw new ChatError('Attachment unavailable.',404);return parsed.data;};
async function removeIfOrphan(url:string){
  try {
    const [present]=await database().select({id:messageAttachments.id}).from(messageAttachments).where(eq(messageAttachments.url,url)).limit(1);
    if(!present)await del(url);
  }catch{ /* The reconciler can remove unrecorded objects later. */ }
}
async function attachmentType(name:string,buffer:Buffer,signal:AbortSignal){
  const binary=assetType(name,buffer);
  if(binary)return binary;
  if(/\.zip$/i.test(name)){
    try{await parseArchive(buffer,signal);}catch{throw new ChatError('ZIP archive is invalid or exceeds safety limits.',415);}
    return 'application/zip';
  }
  if(!/\.(txt|md|js|mjs|ts|py|json|css|html|sql|csv|tsx|jsx|java|c|cpp|rs|go|xml|yaml|yml|sh|rb|php)$/i.test(name))
    throw new ChatError('This attachment type is not supported.',415);
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}
  catch{throw new ChatError('Text and source attachments must be UTF-8.',415);}
  if(text.includes(String.fromCharCode(0)))throw new ChatError('Unsupported binary content.',415);
  return 'text/plain';
}
export async function POST(request:Request) {
  let stored:string|undefined;
  try{
    sameOrigin(request);
    const user=await actor();
    const params=new URL(request.url).searchParams;
    const conversation=key(params.get('conversation'));
    const name=params.get('name')??'';
    if(!validTreePath(name)||name.includes('/'))throw new ChatError('Choose a valid attachment filename.');
    await database().transaction(tx=>lockChat(tx,conversation,user));
    if(!process.env.BLOB_READ_WRITE_TOKEN)throw new ChatError('Private Blob is not configured. Text, snippets and project references are available.',503);
    const buffer=await readBounded(request.body,limit());
    if(!buffer.length)throw new ChatError('Choose a nonempty attachment.');
    const mime=await attachmentType(name,buffer,request.signal);
    const row=await database().transaction(async tx=>{
      await lockChat(tx,conversation,user,{write:true});
      const [usage]=await tx.select({size:sql<number>`coalesce(sum(${messageAttachments.size}),0)::integer`})
        .from(messageAttachments).where(eq(messageAttachments.conversation,conversation));
      if(usage.size+buffer.length>quota())throw new ChatError('Conversation attachment quota reached.',413);
      const pending=await tx.select({id:messageAttachments.id}).from(messageAttachments)
        .where(and(eq(messageAttachments.conversation,conversation),eq(messageAttachments.user,user),isNull(messageAttachments.message))).limit(12);
      if(pending.length>=12)throw new ChatError('Remove unused attachments before uploading more.',429);
      const blob=await put('codesync-chat/'+conversation+'/'+crypto.randomUUID(),buffer,
        {access:'private',contentType:mime,addRandomSuffix:false,abortSignal:AbortSignal.any([request.signal,AbortSignal.timeout(18000)])});
      stored=blob.url;
      const [added]=await tx.insert(messageAttachments).values({conversation,user,name,url:blob.url,mime,size:buffer.length})
        .returning({id:messageAttachments.id,name:messageAttachments.name,mime:messageAttachments.mime,size:messageAttachments.size});
      return added;
    });
    return json(row,201);
  }catch(error){if(stored)await removeIfOrphan(stored);return failure(error);}
}
export async function GET(request:Request){
  try{
    const user=await actor();
    const params=new URL(request.url).searchParams;
    const conversation=key(params.get('conversation')),id=key(params.get('id'));
    const attachment=await database().transaction(async tx=>{
      await lockChat(tx,conversation,user);
      const [row]=await tx.select().from(messageAttachments).where(and(eq(messageAttachments.id,id),eq(messageAttachments.conversation,conversation)));
      if(!row)throw new ChatError('Attachment unavailable.',404);
      if(!row.message){
        if(row.user!==user)throw new ChatError('Attachment unavailable.',404);
      }else{
        const [message]=await tx.select({id:messages.id}).from(messages).where(and(eq(messages.id,row.message),eq(messages.conversation,conversation),isNull(messages.deletedAt)));
        if(!message)throw new ChatError('Attachment unavailable.',404);
      }
      return row;
    });
    const inline=params.get('preview')==='1'&&['image/png','image/jpeg','image/gif','image/webp'].includes(attachment.mime);
    return new Response(await openAsset(attachment.url),{headers:{
      'Content-Type':inline?attachment.mime:'application/octet-stream',
      'Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(attachment.name).replace(/'/g,'%27'),
      'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
    }});
  }catch(error){return failure(error);}
}
export async function DELETE(request:Request){
  try{
    sameOrigin(request);
    const user=await actor();
    const params=new URL(request.url).searchParams;
    const conversation=key(params.get('conversation')),id=key(params.get('id'));
    const row=await database().transaction(async tx=>{
      await lockChat(tx,conversation,user,{write:true});
      const [deleted]=await tx.delete(messageAttachments).where(and(eq(messageAttachments.id,id),
        eq(messageAttachments.conversation,conversation),eq(messageAttachments.user,user),isNull(messageAttachments.message))).returning({url:messageAttachments.url});
      if(!deleted)throw new ChatError('Attachment unavailable.',404);
      return deleted;
    });
    await removeIfOrphan(row.url);
    return new Response(null,{status:204});
  }catch(error){return failure(error);}
}

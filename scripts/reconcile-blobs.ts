import {del,list} from '@vercel/blob';
import {and,eq,isNotNull,isNull,lt,or,sql} from 'drizzle-orm';
import {assets,database,messageAttachments,messages} from '@codesync/db';

import {loadLocalEnvironment} from './local-env.cjs';

loadLocalEnvironment('blobReconciliation');

if(!process.env.BLOB_READ_WRITE_TOKEN||!process.env.DATABASE_URL)throw new Error('DATABASE_URL and BLOB_READ_WRITE_TOKEN are required.');
const apply=process.argv.includes('--apply');
const chat=process.argv.includes('--messaging');
const cutoff=new Date(Date.now()-24*60*60*1000);
const deletedCutoff=new Date(Date.now()-7*24*60*60*1000);
const db=database();
const expired=or(
  and(isNull(messageAttachments.message),lt(messageAttachments.createdAt,cutoff)),
  and(isNotNull(messageAttachments.message),sql`exists(select 1 from ${messages} where ${messages.id}=${messageAttachments.message} and ${messages.deletedAt}<${deletedCutoff})`),
);
let expiredCount=0;
if(chat){
  const candidates=await db.select({id:messageAttachments.id}).from(messageAttachments).where(expired).limit(100);
  expiredCount=candidates.length;
  if(apply)for(const candidate of candidates){
    const [row]=await db.delete(messageAttachments).where(and(eq(messageAttachments.id,candidate.id),expired)).returning({url:messageAttachments.url});
    if(row)await del(row.url);
  }
}
const page=await list({prefix:chat?'codesync-chat/':'codesync/',limit:100,cursor:process.env.BLOB_CLEANUP_CURSOR||undefined});
let candidates=0;
for(const blob of page.blobs) {
  if(blob.uploadedAt>cutoff)continue;
  const recorded=chat?await db.query.messageAttachments.findFirst({columns:{id:true},where:eq(messageAttachments.url,blob.url)}):
    await db.query.assets.findFirst({columns:{id:true},where:eq(assets.url,blob.url)});
  if(!recorded){candidates++;if(apply)await del(blob.url);}
}
console.log(JSON.stringify({mode:apply?'delete':'dry-run',scope:chat?'messaging':'project-files',expiredCount,scanned:page.blobs.length,candidates,cursor:page.cursor??null}));

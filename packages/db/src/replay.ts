import {isSensitiveProjectPath} from '@codesync/shared';
import {createHash} from 'node:crypto';
import {and,desc,eq,inArray,lt,sql} from 'drizzle-orm';
import {replayCheckpoints} from './schema.ts';
import type {Transaction} from './index.ts';

export const revisionHash=(state:Buffer|null)=>createHash('sha256').update(state??Buffer.alloc(0)).digest('hex');

function configured(name:string,fallback:number,min:number,max:number){
  const value=Number(process.env[name]);
  return Number.isInteger(value)&&value>=min&&value<=max?value:fallback;
}
export function replaySettings(){
  return {
    enabled:process.env.CODESYNC_REPLAY_ENABLED!=='false',
    limit:configured('CODESYNC_REPLAY_CHECKPOINTS',80,10,250),
    days:configured('CODESYNC_REPLAY_RETENTION_DAYS',30,1,180),
    window:configured('CODESYNC_REPLAY_INTERVAL_SECONDS',120,30,600),
    bytes:16*1024*1024,
  };
}

export async function recordReplay(tx:Transaction,input:{project:string;id:string;lineage:string|null;path:string;state:Buffer},now=new Date()){
  const config=replaySettings();
  if(!config.enabled||isSensitiveProjectPath(input.path)||input.state.byteLength>1024*1024)return;
  const [lock]=(await tx.execute<{locked:boolean}>(sql`select pg_try_advisory_xact_lock(hashtextextended(${input.project},193112)) locked`)).rows;
  if(!lock?.locked)return;
  const bucket=Math.floor(now.getTime()/(config.window*1000));
  const hash=revisionHash(input.state);
  const [prior]=await tx.select({hash:replayCheckpoints.hash,bucket:replayCheckpoints.bucket})
    .from(replayCheckpoints).where(and(eq(replayCheckpoints.project,input.project),eq(replayCheckpoints.generation,input.id)))
    .orderBy(desc(replayCheckpoints.createdAt),desc(replayCheckpoints.id)).limit(1);
  if(prior?.hash===hash||prior?.bucket===bucket)return;
  await tx.delete(replayCheckpoints).where(and(eq(replayCheckpoints.project,input.project),lt(replayCheckpoints.createdAt,new Date(now.getTime()-config.days*86400000))));
  await tx.insert(replayCheckpoints).values({project:input.project,generation:input.id,lineage:input.lineage??input.id,path:input.path,
    state:input.state,hash,bucket,bytes:input.state.byteLength,createdAt:now}).onConflictDoNothing();
  const records=await tx.select({id:replayCheckpoints.id,bytes:replayCheckpoints.bytes}).from(replayCheckpoints)
    .where(eq(replayCheckpoints.project,input.project)).orderBy(desc(replayCheckpoints.createdAt),desc(replayCheckpoints.id));
  let bytes=0;
  const remove=records.filter((row,i)=>{bytes+=row.bytes;return i>=config.limit||bytes>config.bytes;}).map(row=>row.id);
  if(remove.length)await tx.delete(replayCheckpoints).where(inArray(replayCheckpoints.id,remove));
}

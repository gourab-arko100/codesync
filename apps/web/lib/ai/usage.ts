import {and,count,eq,gte,sql} from 'drizzle-orm';
import {aiPolicy,aiPreferences,aiUsage,platformActor,type Transaction} from '@codesync/db';
import {aiConfig} from './provider';

export async function aiAvailability(tx:Transaction,user:string){
  await platformActor(tx,user);
  const config=aiConfig();
  const [[policy],[preferences]]=await Promise.all([
    tx.select().from(aiPolicy).where(eq(aiPolicy.id,1)),tx.select().from(aiPreferences).where(eq(aiPreferences.user,user)),
  ]);
  return {
    enabled:config.enabled&&policy?.enabled!==false&&!preferences?.disabled&&!preferences?.restricted,
    configured:config.configured,history:preferences?.history!==false,disabled:preferences?.disabled??false,context:config.context,output:config.output,
    daily:Math.min(config.daily,policy?.daily??config.daily),monthly:Math.min(config.monthly,policy?.monthly??config.monthly),
    globalDaily:Math.min(config.globalDaily,policy?.globalDaily??config.globalDaily),
  };
}
function utcBoundaries(date:Date){
  return [new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())),new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1))];
}
export async function reserveAi(tx:Transaction,user:string,nonce:string,feature:string,now=new Date()){
  await tx.execute(sql`select pg_advisory_xact_lock(104192608)`);
  const settings=await aiAvailability(tx,user);
  if(!settings.enabled||!settings.configured)return {error:'Gemini is disabled, restricted, or unconfigured on this deployment.',status:503} as const;
  const [day,month]=utcBoundaries(now);
  const lastMinute=new Date(now.getTime()-60000);
  const activeSince=new Date(now.getTime()-90000);
  const billable=sql`${aiUsage.status}<>'limited'`;
  const [row]=await tx.select({
    today:sql<number>`count(*) filter(where ${aiUsage.owner}=${user} and ${aiUsage.createdAt}>=${day} and ${billable})::int`,
    month:sql<number>`count(*) filter(where ${aiUsage.owner}=${user} and ${aiUsage.createdAt}>=${month} and ${billable})::int`,
    global:sql<number>`count(*) filter(where ${aiUsage.createdAt}>=${day} and ${billable})::int`,
    minute:sql<number>`count(*) filter(where ${aiUsage.owner}=${user} and ${aiUsage.createdAt}>=${lastMinute} and ${billable})::int`,
    limited:sql<number>`count(*) filter(where ${aiUsage.owner}=${user} and ${aiUsage.createdAt}>=${lastMinute} and ${aiUsage.status}='limited')::int`,
    active:sql<number>`count(*) filter(where ${aiUsage.owner}=${user} and ${aiUsage.createdAt}>=${activeSince} and ${aiUsage.status}='running')::int`,
    globalActive:sql<number>`count(*) filter(where ${aiUsage.createdAt}>=${activeSince} and ${aiUsage.status}='running')::int`,
  }).from(aiUsage).where(gte(aiUsage.createdAt,month<activeSince?month:activeSince));
  if(row.today>=settings.daily||row.month>=settings.monthly||row.global>=settings.globalDaily||row.minute>=3||row.active>=1||row.globalActive>=5){
    if(!row.limited)await tx.insert(aiUsage).values({owner:user,nonce,feature,status:'limited',createdAt:now}).onConflictDoNothing();
    return {error:'AI request limits reached. Wait for the active request or the applicable quota reset.',status:429} as const;
  }
  const [reservation]=await tx.insert(aiUsage).values({owner:user,nonce,feature,status:'running',createdAt:now}).onConflictDoNothing().returning({id:aiUsage.id});
  if(!reservation)return {error:'This request was already submitted. Use a fresh request to try again.',status:409} as const;
  return {id:reservation.id,settings} as const;
}
export async function userUsage(tx:Transaction,user:string){
  const settings=await aiAvailability(tx,user);
  const [day,month]=utcBoundaries(new Date());
  const [total]=await tx.select({monthly:count(),daily:sql<number>`count(*) filter(where ${aiUsage.createdAt}>=${day})::int`})
    .from(aiUsage).where(and(eq(aiUsage.owner,user),gte(aiUsage.createdAt,month),sql`${aiUsage.status}<>'limited'`));
  return {settings,total};
}

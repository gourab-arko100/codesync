import {eq,sql} from 'drizzle-orm';
import {storageCleanup,maintenanceRuns} from './schema.ts';
import type {Transaction} from './index.ts';

type Counts={assets:number;staged:number;queued:number};
export async function stageStorageCleanup(tx:Transaction,dryRun:boolean){
  const candidates=sql`
    with asset_candidates as (
      select a.id from assets a where a.created_at<now()-interval '1 day'
        and not exists(select 1 from files f where f.asset=a.id)
        and not exists(select 1 from snapshot_entries e where e.asset=a.id)
        and not exists(select 1 from task_attachments t where t.asset=a.id)
        and not exists(select 1 from submissions s where s.asset=a.id)
      order by a.created_at limit 30 for update skip locked
    ), message_candidates as (
      select id from message_attachments where message is null and created_at<now()-interval '1 day'
      order by created_at limit 30 for update skip locked
    )`;
  const result=dryRun?await tx.execute<Counts>(sql`${candidates} select
    (select count(*)::int from asset_candidates) assets,
    (select count(*)::int from message_candidates) staged,
    (select count(*)::int from storage_cleanup) queued`):
    await tx.execute<Counts>(sql`${candidates},
      removed_assets as (delete from assets where id in(select id from asset_candidates) returning url),
      removed_staged as (delete from message_attachments where id in(select id from message_candidates) and message is null returning url),
      queued_rows as (
        insert into storage_cleanup(url) select url from removed_assets union select url from removed_staged
        on conflict(url) do nothing returning id
      )
      select (select count(*)::int from removed_assets) assets,
        (select count(*)::int from removed_staged) staged,(select count(*)::int from queued_rows) queued`);
  const counts=result.rows[0];
  if(!dryRun)await tx.insert(maintenanceRuns).values({kind:'storage',outcome:'success',dryRun,counts});
  return counts;
}

export async function retryStorageCleanup(tx:Transaction,remove:(url:string)=>Promise<void>){
  const [job]=(await tx.execute<{id:string;url:string}>(sql`
    select id,url from storage_cleanup where last_attempt is null or last_attempt<now()-interval '10 minutes'
    order by created_at limit 1 for update skip locked`)).rows;
  if(!job)return 'empty';
  const [reference]=(await tx.execute<{exists:boolean}>(sql`
    select exists(select 1 from assets where url=${job.url}) or
      exists(select 1 from message_attachments where url=${job.url}) as "exists"`)).rows;
  if(reference.exists){
    await tx.delete(storageCleanup).where(eq(storageCleanup.id,job.id));
    return 'referenced';
  }
  try{
    await remove(job.url);
    await tx.delete(storageCleanup).where(eq(storageCleanup.id,job.id));
    return 'deleted';
  }catch{
    await tx.update(storageCleanup).set({lastAttempt:new Date(),attempts:sql`${storageCleanup.attempts}+1`}).where(eq(storageCleanup.id,job.id));
    return 'failed';
  }
}

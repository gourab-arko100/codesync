import {and,eq,isNull,sql} from 'drizzle-orm';
import {files,PlatformError,projectScope,projectSnapshots,replayCheckpoints,replaySettings,snapshotEntries,snapshotEntryState,type Transaction} from '@codesync/db';
import type {z} from 'zod';
import {stateText} from './anchors';
import {replayFilter} from './contracts';

type Filter=z.infer<typeof replayFilter>;
type Frame={id:string;kind:'snapshot'|'recorded';path:string;lineage:string|null;at:Date|string;snapshot:string|null;name:string|null;bytes:number|null;binary:boolean};
export async function readReplay(tx:Transaction,project:string,user:string,filter:Filter){
  await projectScope(tx,project,user,'read');
  const from=filter.from?new Date(filter.from+'T00:00:00Z'):null;
  const until=filter.to?new Date(new Date(filter.to+'T00:00:00Z').getTime()+86400000):null;
  const cutoff=new Date(Date.now()-replaySettings().days*86400000);
  const prefix=filter.folder?filter.folder.replace(/\/$/,'')+'/':null;
  const rows=(await tx.execute<Frame>(sql`
    with checkpoints as (
      select r.id,'recorded' kind,r.path,r.lineage,r.created_at at,null::uuid snapshot,null::text name,r.bytes,false binary
      from replay_checkpoints r where r.project=${project} and r.created_at>=${cutoff}
        and ${filter.kind!=='snapshot'&&!filter.snapshot}
      union all
      select e.id,'snapshot',e.path,e.original,s.created_at,s.id,s.name,null::integer,e.asset is not null
      from snapshot_entries e join project_snapshots s on s.id=e.snapshot
      where s.project=${project} and e.kind='file' and ${filter.kind!=='recorded'}
        and (${filter.snapshot??null}::uuid is null or s.id=${filter.snapshot??null}::uuid)
    )
    select * from checkpoints where
      (${filter.lineage??null}::uuid is null or lineage=${filter.lineage??null}::uuid)
      and (${prefix}::text is null or left(path,length(${prefix}::text))=${prefix})
      and (${from}::timestamptz is null or at>=${from}::timestamptz)
      and (${until}::timestamptz is null or at<${until}::timestamptz)
    order by at desc,path,id desc limit 31 offset ${(filter.page-1)*30}
  `)).rows;
  const choices=(await tx.execute<{lineage:string;path:string}>(sql`
    select distinct on (lineage) lineage,path from (
      select coalesce(id_lineage,id) lineage,path,updated_at at from (
        select id,lineage id_lineage,path,updated_at from files where project=${project} and deleted_at is null and asset is null
      ) live
      union all select lineage,path,created_at from replay_checkpoints where project=${project} and created_at>=${cutoff}
      union all select e.original,e.path,s.created_at from snapshot_entries e join project_snapshots s on s.id=e.snapshot
        where s.project=${project} and e.kind='file' and e.original is not null
    ) entries order by lineage,at desc limit 250
  `)).rows.sort((a,b)=>a.path.localeCompare(b.path));
  const snapshots=await tx.select({id:projectSnapshots.id,name:projectSnapshots.name}).from(projectSnapshots).where(eq(projectSnapshots.project,project)).limit(30);
  const [storage]=(await tx.execute<{count:number;bytes:number}>(sql`select count(*)::int count,coalesce(sum(bytes),0)::int bytes from replay_checkpoints where project=${project} and created_at>=${cutoff}`)).rows;
  return {frames:rows.slice(0,30).reverse(),more:rows.length>30,choices,snapshots,storage};
}

export async function readReplayFrame(tx:Transaction,project:string,user:string,kind:Frame['kind'],id:string){
  await projectScope(tx,project,user,'read');
  if(kind==='recorded'){
    const [row]=await tx.select().from(replayCheckpoints).where(and(eq(replayCheckpoints.project,project),eq(replayCheckpoints.id,id)));
    if(!row||row.createdAt<new Date(Date.now()-replaySettings().days*86400000))throw new PlatformError('This recorded checkpoint is no longer available.',404);
    return {text:stateText(row.state),path:row.path,binary:false};
  }
  const [row]=await tx.select({entry:snapshotEntries}).from(snapshotEntries)
    .innerJoin(projectSnapshots,and(eq(projectSnapshots.id,snapshotEntries.snapshot),eq(projectSnapshots.project,project)))
    .where(and(eq(snapshotEntries.id,id),eq(snapshotEntries.kind,'file')));
  if(!row)throw new PlatformError('Snapshot file unavailable.',404);
  return {text:row.entry.asset?'':stateText(await snapshotEntryState(tx,project,row.entry)),path:row.entry.path,binary:Boolean(row.entry.asset)};
}
export async function currentLineage(tx:Transaction,project:string,user:string,id:string){
  await projectScope(tx,project,user,'read');
  const [row]=await tx.select({lineage:files.lineage,id:files.id}).from(files).where(and(eq(files.project,project),eq(files.id,id),isNull(files.deletedAt)));
  if(row)return row.lineage??row.id;
  const [historical]=await tx.select({lineage:replayCheckpoints.lineage}).from(replayCheckpoints)
    .where(and(eq(replayCheckpoints.project,project),eq(replayCheckpoints.generation,id))).limit(1);
  return historical?.lineage;
}

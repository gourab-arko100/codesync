import {createHash} from 'node:crypto';
import {and,asc,desc,eq,inArray,isNotNull,isNull,sql} from 'drizzle-orm';
import {parentPaths,pathConflict,validTreePath} from '@codesync/shared';
import type {Transaction} from './index.ts';
import {activity,assets,classroomAttempts,files,folders,projectSnapshots,snapshotContents,snapshotEntries} from './schema.ts';
import {assertExclusiveSourceReplacement,ProjectFeatureError,projectScope} from './project-features.ts';

const snapshotMax=40*1024*1024;
const projectMax=128*1024*1024;
const encode=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const snapshotLimit=()=>{
  const raw=Number(process.env.CODESYNC_SNAPSHOT_LIMIT);
  return Number.isInteger(raw)&&raw>=3&&raw<=30?raw:20;
};
export async function snapshotRow(tx:Transaction,project:string,snapshot:string){
  const [row]=await tx.select().from(projectSnapshots).where(and(eq(projectSnapshots.project,project),eq(projectSnapshots.id,snapshot)));
  if(!row)throw new ProjectFeatureError('Snapshot unavailable.',404);
  return row;
}
export async function removeUnusedSnapshotContents(tx:Transaction,project:string){
  await tx.delete(snapshotContents).where(and(eq(snapshotContents.project,project),
    sql`not exists(select 1 from snapshot_entries e where e.content=${snapshotContents.id})`));
}
async function retireSnapshotAssets(tx:Transaction,project:string,candidates:string[],retired:string[]){
  if(!candidates.length)return;
  const orphaned=await tx.delete(assets).where(and(eq(assets.project,project),inArray(assets.id,candidates),
    sql`not exists(select 1 from files f where f.asset=${assets.id})`,
    sql`not exists(select 1 from task_attachments a where a.asset=${assets.id})`,
    sql`not exists(select 1 from submissions s where s.asset=${assets.id})`,
    sql`not exists(select 1 from snapshot_entries e where e.asset=${assets.id})`)).returning({url:assets.url});
  retired.push(...orphaned.map(row=>row.url));
}

async function snapshotAssets(tx:Transaction,snapshot:string){
  const rows=await tx.select({asset:snapshotEntries.asset}).from(snapshotEntries)
    .where(and(eq(snapshotEntries.snapshot,snapshot),isNotNull(snapshotEntries.asset)));
  return rows.flatMap(({asset})=>asset?[asset]:[]);
}

export async function captureLocked(tx:Transaction,project:string,user:string,options:{name:string;description:string;automatic:boolean;preserve?:string;reuseTargetIfUnchanged?:boolean;retired?:string[]}){
  const dirs=await tx.select({path:folders.path}).from(folders)
    .where(and(eq(folders.project,project),isNull(folders.deletedAt))).orderBy(asc(folders.path)).limit(351);
  // Use metadata first to bound memory before loading document states.
  const rows=await tx.select({id:files.id,lineage:files.lineage,path:files.path,asset:files.asset,savedAt:files.updatedAt,
    size:sql<number>`coalesce(${assets.size},octet_length(${files.state}),0)`,assetExists:assets.id,
  }).from(files).leftJoin(assets,and(eq(assets.id,files.asset),eq(assets.project,project)))
    .where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path)).limit(151);
  if(dirs.length>350||rows.length>150)throw new ProjectFeatureError('This project exceeds snapshot file or folder limits.',413);
  if(rows.some(row=>row.asset&&!row.assetExists))throw new ProjectFeatureError('A binary asset reference is unavailable.',409);
  const bytes=rows.reduce((total,row)=>total+row.size,0);
  if(bytes>snapshotMax)throw new ProjectFeatureError('Saved project state exceeds the 40 MiB snapshot limit.',413);
  const entries=[];
  const identity=[];
  for(const row of rows){
    const [source]=row.asset?[]:await tx.select({state:files.state}).from(files).where(eq(files.id,row.id));
    const state=source?.state??null;
    const hash=state?encode(state):null;
    entries.push({row,hash,state});
    identity.push([row.path,row.lineage??row.id,hash,row.asset]);
  }
  const fingerprint=encode(JSON.stringify([dirs.map(item=>item.path),identity]));
  const prior=await tx.select().from(projectSnapshots).where(eq(projectSnapshots.project,project)).orderBy(desc(projectSnapshots.createdAt),desc(projectSnapshots.id));
  if(options.reuseTargetIfUnchanged){
    const matching=prior.find(row=>row.id===options.preserve&&row.fingerprint===fingerprint);
    if(matching)return matching;
  }
  const manual=prior.filter(row=>!row.automatic);
  const max=snapshotLimit();
  if(!options.automatic&&(manual.length>=max-1||manual.reduce((sum,row)=>sum+row.logicalBytes,0)+bytes>projectMax-snapshotMax))
    throw new ProjectFeatureError('Manual snapshot limit reached. Delete an old checkpoint to continue.',413);
  const pinned=new Set((await tx.select({id:classroomAttempts.snapshot}).from(classroomAttempts).where(inArray(classroomAttempts.snapshot,prior.length?prior.map(row=>row.id):['00000000-0000-4000-8000-000000000000']))).map(row=>row.id));
  const previous=prior.find(row=>row.automatic&&row.fingerprint===fingerprint);
  if(options.automatic&&previous)return previous;
  let total=prior.reduce((sum,row)=>sum+row.logicalBytes,0)+bytes;
  let count=prior.length+1;
  const orphanCandidates:string[]=[];
  for(const row of [...prior].reverse()){
    if(count<=max&&total<=projectMax)break;
    if(!row.automatic||row.id===options.preserve||pinned.has(row.id))continue;
    if(options.retired)orphanCandidates.push(...await snapshotAssets(tx,row.id));
    await tx.delete(projectSnapshots).where(eq(projectSnapshots.id,row.id));
    count--;total-=row.logicalBytes;
  }
  if(count>max||total>projectMax)throw new ProjectFeatureError('There is not enough retained snapshot capacity.',413);
  const [snapshot]=await tx.insert(projectSnapshots).values({project,creator:user,name:options.name,description:options.description,automatic:options.automatic,fingerprint,fileCount:rows.length,logicalBytes:bytes}).returning();
  const folderRows=dirs.map(dir=>({snapshot:snapshot.id,kind:'folder' as const,path:dir.path}));
  if(folderRows.length)await tx.insert(snapshotEntries).values(folderRows);
  for(const {row,hash,state} of entries){
    let content:string|null=null;
    if(hash&&state){
      const [inserted]=await tx.insert(snapshotContents).values({project,hash,state,size:state.byteLength}).onConflictDoNothing().returning({id:snapshotContents.id});
      if(inserted)content=inserted.id;
      else {
        const [existing]=await tx.select({id:snapshotContents.id}).from(snapshotContents).where(and(eq(snapshotContents.project,project),eq(snapshotContents.hash,hash)));
        if(!existing)throw new ProjectFeatureError('Snapshot content could not be recorded.',409);
        content=existing.id;
      }
    }
    await tx.insert(snapshotEntries).values({snapshot:snapshot.id,kind:'file',original:row.lineage??row.id,path:row.path,content,asset:row.asset,savedAt:row.savedAt});
  }
  await removeUnusedSnapshotContents(tx,project);
  if(options.retired)await retireSnapshotAssets(tx,project,[...new Set(orphanCandidates)],options.retired);
  await tx.insert(activity).values({project,actor:user,kind:options.automatic?'snapshot.backup':'snapshot.create',subject:options.name,snapshot:snapshot.id});
  return snapshot;
}
export async function createSnapshot(tx:Transaction,project:string,user:string,name:string,description:string,retired?:string[]){
  await projectScope(tx,project,user,'write');
  return captureLocked(tx,project,user,{name,description,automatic:false,retired});
}
export async function removeSnapshot(tx:Transaction,project:string,user:string,snapshot:string,retired?:string[]){
  await projectScope(tx,project,user,'owner');
  const row=await snapshotRow(tx,project,snapshot);
  const [submitted]=await tx.select({id:classroomAttempts.id}).from(classroomAttempts).where(eq(classroomAttempts.snapshot,row.id)).limit(1);
  if(submitted)throw new ProjectFeatureError('This checkpoint is linked to a submitted classroom attempt.',409);
  const candidates=retired?await snapshotAssets(tx,row.id):[];
  await tx.delete(projectSnapshots).where(eq(projectSnapshots.id,row.id));
  await removeUnusedSnapshotContents(tx,project);
  if(retired)await retireSnapshotAssets(tx,project,[...new Set(candidates)],retired);
  await tx.insert(activity).values({project,actor:user,kind:'snapshot.delete',subject:row.name,snapshot:row.id});
}
export async function snapshotEntryState(tx:Transaction,project:string,entry:typeof snapshotEntries.$inferSelect){
  const [content]=entry.content?await tx.select({state:snapshotContents.state}).from(snapshotContents).where(and(eq(snapshotContents.id,entry.content),eq(snapshotContents.project,project))):[];
  if(entry.content&&!content)throw new ProjectFeatureError('Retained document state is unavailable.',409);
  if(entry.asset){
    const [binary]=await tx.select({id:assets.id}).from(assets).where(and(eq(assets.id,entry.asset),eq(assets.project,project)));
    if(!binary)throw new ProjectFeatureError('A binary asset is unavailable.',409);
  }
  return content?.state??null;
}
export async function restoreSnapshot(tx:Transaction,project:string,user:string,input:{snapshot:string;entry?:string;path?:string;replace?:boolean},verifyAsset?:(url:string,size:number)=>Promise<void>,retired?:string[]){
  await projectScope(tx,project,user,'owner');
  const source=await snapshotRow(tx,project,input.snapshot);
  const all=await tx.select().from(snapshotEntries).where(eq(snapshotEntries.snapshot,source.id)).orderBy(asc(snapshotEntries.path));
  async function checkedState(entry:typeof snapshotEntries.$inferSelect){
    const state=await snapshotEntryState(tx,project,entry);
    if(entry.asset&&verifyAsset){
      const [asset]=await tx.select({url:assets.url,size:assets.size}).from(assets).where(and(eq(assets.id,entry.asset),eq(assets.project,project)));
      if(!asset)throw new ProjectFeatureError('Historical asset unavailable.',409);
      await verifyAsset(asset.url,asset.size);
    }
    return state;
  }
  if(input.entry){
    const entry=all.find(row=>row.id===input.entry&&row.kind==='file');
    if(!entry)throw new ProjectFeatureError('Historical file unavailable.',404);
    const path=input.path??entry.path;
    if(!validTreePath(path))throw new ProjectFeatureError('Choose a valid destination path.');
    const docs=await tx.select({id:files.id,lineage:files.lineage,path:files.path}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt)));
    const dirs=await tx.select({path:folders.path}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt)));
    const same=docs.find(row=>row.path===path);
    const replacing=Boolean(same&&(same.lineage??same.id)===entry.original&&input.replace);
    const occupied=[...docs.filter(row=>!replacing||row.id!==same?.id).map(row=>({path:row.path,kind:'file' as const})),
      ...dirs.map(row=>({path:row.path,kind:'folder' as const}))];
    if(pathConflict(occupied,{path,kind:'file'}))throw new ProjectFeatureError('Choose a free name or explicitly replace the corresponding file.',409);
    const missing=parentPaths(path).filter(parent=>!dirs.some(dir=>dir.path===parent));
    if((!replacing&&docs.length>=150)||dirs.length+missing.length>350)throw new ProjectFeatureError('Project file or folder limit reached.',413);
    if(replacing)await assertExclusiveSourceReplacement(tx,project,user);
    const state=await checkedState(entry);
    await captureLocked(tx,project,user,{name:'Before restoring '+entry.path,description:'Automatic recovery checkpoint',automatic:true,preserve:source.id,retired});
    if(replacing&&same)await tx.delete(files).where(eq(files.id,same.id));
    if(missing.length)await tx.insert(folders).values(missing.map(parent=>({project,path:parent}))).onConflictDoNothing();
    const [created]=await tx.insert(files).values({project,path,state,asset:entry.asset,lineage:entry.original}).returning({id:files.id});
    await tx.insert(activity).values({project,actor:user,kind:'snapshot.restore-file',subject:path,file:created.id,snapshot:source.id});
    return {file:created.id};
  }
  await assertExclusiveSourceReplacement(tx,project,user);
  const stored=[];
  for(const entry of all)if(entry.kind==='file')stored.push({project,path:entry.path,asset:entry.asset,lineage:entry.original,
    state:await checkedState(entry)});
  const checkpoint=await captureLocked(tx,project,user,{name:'Before restoring '+source.name,description:'Automatic recovery checkpoint',automatic:true,preserve:source.id,reuseTargetIfUnchanged:true,retired});
  if(checkpoint.id===source.id)return {};
  await tx.delete(files).where(and(eq(files.project,project),isNull(files.deletedAt)));
  await tx.delete(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt)));
  const restoredDirs=all.filter(item=>item.kind==='folder').map(entry=>({project,path:entry.path}));
  if(restoredDirs.length)await tx.insert(folders).values(restoredDirs);
  if(stored.length)await tx.insert(files).values(stored);
  await tx.insert(activity).values({project,actor:user,kind:'snapshot.restore',subject:source.name,snapshot:source.id});
  return {};
}

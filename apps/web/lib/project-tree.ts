import { and, eq, isNull, isNotNull, inArray } from 'drizzle-orm';
import { files, folders, type Transaction } from '@codesync/db';
import { filePath, parentPaths, pathConflict, relocatePath, validTreePath, within } from '@codesync/shared';
import { z } from 'zod';

export const folderOperation = z.object({
  type:z.enum(['folder.create','folder.move','folder.duplicate','folder.delete','folder.restore']),
  id:z.uuid().optional(),
  path:filePath.optional(),
});

export async function treeState(tx:Transaction,project:string) {
  const directories = await tx.select({id:folders.id,path:folders.path}).from(folders)
    .where(and(eq(folders.project,project),isNull(folders.deletedAt)));
  const documents = await tx.select({id:files.id,path:files.path}).from(files)
    .where(and(eq(files.project,project),isNull(files.deletedAt)));
  const entries = [
    ...directories.map(d=>({...d,kind:'folder' as const})),
    ...documents.map(d=>({...d,kind:'file' as const})),
  ];
  return {directories,documents,entries};
}

export async function ensureParents(tx:Transaction,project:string,paths:string[]) {
  const parents = [...new Set(paths.flatMap(parentPaths))];
  if (parents.length) await tx.insert(folders).values(parents.map(path=>({path,project}))).onConflictDoNothing();
}

export async function mutateFolder(tx:Transaction,project:string,op:z.infer<typeof folderOperation>) {
  const active = await treeState(tx,project);
  const target = op.path;
  if (op.type === 'folder.create') {
    if (!target || !validTreePath(target) || pathConflict(active.entries,{kind:'folder',path:target})) return {error:'Folder path is invalid or already occupied.'};
    if (active.directories.length + 1 + parentPaths(target).filter(path=>!active.directories.some(folder=>folder.path===path)).length > 350)
      return {error:'Folder limit reached.'};
    await ensureParents(tx,project,[target]);
    await tx.insert(folders).values({project,path:target});
    return {subject:target};
  }
  if (!op.id) return {error:'Folder unavailable.'};
  const root = op.type === 'folder.restore'
    ? await tx.query.folders.findFirst({where:and(eq(folders.project,project),eq(folders.id,op.id),isNotNull(folders.deletedAt))})
    : active.directories.find(folder=>folder.id===op.id);
  if (!root) return {error:'Folder unavailable.'};
  const source = root.path;
  const group = 'trashGroup' in root && typeof root.trashGroup==='string' ? root.trashGroup : null;
  if (op.type === 'folder.restore' && !group) return {error:'Folder recovery information is unavailable.'};
  const dirs = group ? await tx.select().from(folders).where(and(eq(folders.project,project),eq(folders.trashGroup,group))) :
    active.directories.filter(folder=>within(folder.path,source));
  if (group && dirs.some(folder=>folder.id!==op.id && within(source,folder.path))) return {error:'Restore the root folder for this Trash entry.'};
  // Lock each document copied or moved to serialize with collaborative persistence.
  const ids = active.documents.filter(file=>within(file.path,source)).map(file=>file.id);
  const docs = group ? await tx.select().from(files).where(and(eq(files.project,project),eq(files.trashGroup,group))).for('update') :
    ids.length ? await tx.select().from(files).where(and(eq(files.project,project),inArray(files.id,ids))).orderBy(files.id).for('update') : [];
  if (op.type === 'folder.delete') {
    const [trashFiles,trashFolders] = await Promise.all([
      tx.select({id:files.id}).from(files).where(and(eq(files.project,project),isNotNull(files.deletedAt))).limit(151),
      tx.select({id:folders.id}).from(folders).where(and(eq(folders.project,project),isNotNull(folders.deletedAt))).limit(351),
    ]);
    if (trashFiles.length+docs.length>150 || trashFolders.length+dirs.length>350) return {error:'Trash does not have room for this folder.'};
    const trashGroup = crypto.randomUUID();
    const deletedAt = new Date();
    await tx.update(folders).set({deletedAt,trashGroup}).where(inArray(folders.id,dirs.map(row=>row.id)));
    if (docs.length) await tx.update(files).set({deletedAt,trashGroup}).where(inArray(files.id,docs.map(row=>row.id)));
    return {subject:source};
  }
  if (!target || !validTreePath(target)) return {error:'Choose a valid folder path.'};
  const moving = op.type === 'folder.move';
  if (op.type !== 'folder.restore' && within(target,source)) return {error:'Choose a destination outside this folder.'};
  const directoryTargets = dirs.map(row=>({...row,path:relocatePath(row.path,source,target),kind:'folder' as const}));
  const fileTargets = docs.map(row=>({...row,path:relocatePath(row.path,source,target),kind:'file' as const}));
  const replacing = new Set(moving ? [...dirs,...docs].map(row=>row.id) : []);
  const other = active.entries.filter(row=>!replacing.has(row.id));
  const plan = [...directoryTargets,...fileTargets];
  if (plan.some((row,i)=>!validTreePath(row.path) || pathConflict(other,row) || pathConflict(plan.slice(0,i),row)) ||
    other.some(row=>within(row.path,target))) return {error:'The destination overlaps an existing path or exceeds path limits.'};
  const addedParents = parentPaths(target).filter(path=>!active.directories.some(folder=>folder.path===path)).length;
  if (active.directories.length+(moving?0:dirs.length)+addedParents>350 || active.documents.length+(moving?0:docs.length)>150)
    return {error:'This operation exceeds the project file or folder limit.'};
  await ensureParents(tx,project,[target]);
  if (moving) {
    for (const row of directoryTargets) await tx.update(folders).set({path:row.path}).where(eq(folders.id,row.id));
    for (const row of fileTargets) await tx.update(files).set({path:row.path,updatedAt:new Date()}).where(eq(files.id,row.id));
  } else {
    await tx.insert(folders).values(directoryTargets.map(row=>({project,path:row.path})));
    if (fileTargets.length) await tx.insert(files).values(fileTargets.map(row=>({project,path:row.path,state:row.state,asset:row.asset})));
    if (group) {
      await tx.delete(files).where(and(eq(files.project,project),eq(files.trashGroup,group)));
      await tx.delete(folders).where(and(eq(folders.project,project),eq(folders.trashGroup,group)));
    }
  }
  return {subject:target};
}

export async function bulkFiles(tx:Transaction,project:string,ids:string[],destination:string,operation:'move'|'duplicate') {
  const active=await treeState(tx,project);
  if(destination&&!active.directories.some(row=>row.path===destination)) return {error:'Choose an existing destination folder.'};
  const idsSet=new Set(ids);
  const selected=active.documents.filter(row=>idsSet.has(row.id));
  if(selected.length!==idsSet.size) return {error:'A selected file is unavailable.'};
  if(operation==='duplicate'&&active.documents.length+selected.length>150) return {error:'File limit reached.'};
  const entries=active.entries.filter(row=>operation==='duplicate'||!idsSet.has(row.id));
  const targets=selected.map(row=>({id:row.id,path:(destination?destination+'/':'')+row.path.split('/').at(-1),kind:'file' as const}));
  for(const target of targets) {
    if(!validTreePath(target.path)||pathConflict(entries,target)) return {error:'One or more file names conflict at the destination.'};
    entries.push(target);
  }
  if(operation==='move') {
    for(const row of targets)await tx.update(files).set({path:row.path,updatedAt:new Date()}).where(and(eq(files.id,row.id),eq(files.project,project)));
  } else {
    const copies=await tx.select().from(files).where(and(eq(files.project,project),inArray(files.id,ids))).orderBy(files.id).for('update');
    const byId=new Map(copies.map(row=>[row.id,row]));
    await tx.insert(files).values(targets.map(target=>({project,path:target.path,asset:byId.get(target.id)?.asset,state:byId.get(target.id)?.state})));
  }
  return {subject:targets.length+' files'};
}

export async function restoreFiles(tx:Transaction,project:string,requested:string[]){
  const ids=[...new Set(requested)];
  const active=await treeState(tx,project);
  if(!ids.length||ids.length+active.documents.length>150)return {error:'Selection exceeds the project file limit.'};
  const rows=await tx.select().from(files).where(and(eq(files.project,project),inArray(files.id,ids),isNotNull(files.deletedAt),isNull(files.trashGroup))).orderBy(files.id).for('update');
  if(rows.length!==ids.length)return {error:'One or more selected files must be restored through their original Trash folder.'};
  const paths=[...active.entries];
  for(const row of rows){
    if(!validTreePath(row.path)||pathConflict(paths,{path:row.path,kind:'file'}))return {error:'Restore path is occupied: '+row.path};
    paths.push({id:row.id,path:row.path,kind:'file'});
  }
  const directories=new Set(active.directories.map(row=>row.path));
  for(const row of rows)for(const path of parentPaths(row.path))directories.add(path);
  if(directories.size>350)return {error:'Folder limit reached.'};
  await ensureParents(tx,project,rows.map(row=>row.path));
  await tx.insert(files).values(rows.map(row=>({project,path:row.path,state:row.state,asset:row.asset,lineage:row.lineage??row.id})));
  await tx.delete(files).where(and(eq(files.project,project),inArray(files.id,ids)));
  return {subject:rows.length+' files'};
}

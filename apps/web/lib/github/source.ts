import {and,eq,isNull} from 'drizzle-orm';
import * as Y from 'yjs';
import {assets,files,folders,PlatformError,type Transaction} from '@codesync/db';
import {parentPaths} from '@codesync/shared';
import {assetType,openAsset,readBounded,storeAsset} from '../blob-assets';
import {stateText} from '../collab-work/anchors';
import {ensureParents} from '../project-tree';
import {bytesLimit,dimensions,entryLimit,excludedPath,fileLimit,sha,type Tree} from './provider';

export function textState(text:string){
  const doc=new Y.Doc();
  try{doc.getText('content').insert(0,text);return Buffer.from(Y.encodeStateAsUpdate(doc));}
  finally{doc.destroy();}
}
export async function putSource(tx:Transaction,project:string,path:string,bytes:Buffer,pending:string[],signal:AbortSignal,lineage?:string){
  const mime=assetType(path,bytes);
  if(mime){
    const asset=await storeAsset(tx,project,bytes,mime,pending,signal);
    await tx.insert(files).values({project,path,asset,lineage});return;
  }
  let text:string;
  try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}
  catch{throw new PlatformError('Unsupported binary or invalid UTF-8: '+path,415);}
  if(text.includes('\0')||text.startsWith('version https://git-lfs.github.com/spec/v1\n'))throw new PlatformError('Unsupported file or Git LFS pointer: '+path,415);
  await tx.insert(files).values({project,path,state:textState(text),lineage});
}
export async function currentSource(tx:Transaction,project:string,base:Tree,signal=AbortSignal.timeout(35000)){
  const rows=await tx.select({id:files.id,path:files.path,asset:files.asset,lineage:files.lineage}).from(files)
    .where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(files.path).limit(fileLimit+1);
  if(rows.length>fileLimit)throw new PlatformError('Project exceeds the source-control file limit.',413);
  const tree:Tree=Object.create(null),data=new Map<string,Buffer>();
  const excluded:string[]=[];
  let total=0;
  for(const entry of rows){
    signal.throwIfAborted();
    if(excludedPath(entry.path)){excluded.push(entry.path);continue;}
    let bytes:Buffer;
    if(entry.asset){
      const [asset]=await tx.select().from(assets).where(and(eq(assets.project,project),eq(assets.id,entry.asset)));
      if(!asset||asset.size>entryLimit)throw new PlatformError('A saved binary is unavailable or too large.',409);
      bytes=await readBounded(await openAsset(asset.url),asset.size);
      if(bytes.length!==asset.size)throw new PlatformError('Saved binary size changed.',409);
    }else{
      const [file]=await tx.select({state:files.state}).from(files).where(and(eq(files.project,project),eq(files.id,entry.id)));
      bytes=Buffer.from(stateText(file?.state??null));
    }
    total+=bytes.length;
    if(bytes.length>entryLimit||total>bytesLimit)throw new PlatformError('Saved source exceeds the GitHub integration limits.',413);
    tree[entry.path]={sha:sha(bytes),mode:base[entry.path]?.mode??'100644'};data.set(entry.path,bytes);
  }
  dimensions(tree);
  return {tree,data,rows,excluded};
}
export async function ensureSourceParents(tx:Transaction,project:string,paths:string[]){
  const existing=await tx.select({path:folders.path}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt)));
  const occupied=new Set(existing.map(row=>row.path));
  if(paths.some(path=>occupied.has(path)))throw new PlatformError('A file is blocked by an existing directory. Resolve the path in the workspace first.',409);
  for(const path of paths)for(const parent of parentPaths(path))occupied.add(parent);
  if(occupied.size>350)throw new PlatformError('Project folder limit reached.',413);
  await ensureParents(tx,project,paths);
}

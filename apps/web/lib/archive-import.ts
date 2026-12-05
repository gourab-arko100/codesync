import {and,eq,isNotNull} from 'drizzle-orm';
import * as Y from 'yjs';
import {activity,assertExclusiveSourceReplacement,captureLocked,ProjectFeatureError,database,files,folders,members,membership,projects,users} from '@codesync/db';
import {canWrite,id,parentPaths,pathConflict,projectInput,validTreePath} from '@codesync/shared';
import {blobLimit,cleanupUncommitted,FileRequestError,readBounded,storeAsset} from './blob-assets';
import {parseArchive} from './archive';
import {ensureParents,treeState} from './project-tree';
import {session} from './session';

export async function importProjectArchive(request:Request,project?:string) {
  const url=new URL(request.url);
  if (request.headers.get('origin')!==url.origin || (project&&!id.safeParse(project).success)) return new Response(null,{status:403});
  const actor=await session();
  if (!actor) return new Response(null,{status:403});
  const pending:string[]=[];
  const retired:string[]=[];
  try {
    if (project && !await membership(project,actor.id).then(role=>role&&canWrite(role))) throw new FileRequestError('Project editing access is required.',403);
    const bytes=await readBounded(request.body,blobLimit);
    const entries=await parseArchive(bytes,request.signal).catch(error=>{
      if (error instanceof FileRequestError) throw error;
      throw new FileRequestError('The ZIP is invalid or cannot be read.');
    });
    const blobReady=Boolean(process.env.BLOB_READ_WRITE_TOKEN);
    if (url.searchParams.get('preview')==='1') {
      return Response.json({blobReady,entries:entries.map(({path,kind})=>({path,kind}))});
    }
    const mode=url.searchParams.get('conflict')??'skip';
    if (!['skip','rename','replace'].includes(mode)) throw new FileRequestError('Choose a conflict policy.');
    const textOnly=url.searchParams.get('textOnly')==='1';
    if (!blobReady && !textOnly && entries.some(entry=>entry.kind==='asset')) throw new FileRequestError('Configure private Vercel Blob or select text-only import.',503);
    const outcome=await database().transaction(async tx=>{
      let key=project;
      if (!key) {
        const values=projectInput.safeParse({name:url.searchParams.get('name'),description:''});
        if (!values.success) throw new FileRequestError('Name the new project.');
        await tx.select({id:users.id}).from(users).where(eq(users.id,actor.id)).for('update');
        const owned=await tx.select({project:members.project}).from(members).where(and(eq(members.user,actor.id),eq(members.role,'owner'))).limit(30);
        if (owned.length>=30) throw new FileRequestError('Project limit reached.',413);
        const [created]=await tx.insert(projects).values(values.data).returning({id:projects.id});
        key=created.id;
        await tx.insert(members).values({project:key,user:actor.id,role:'owner'});
      } else {
        const [current]=await tx.select({archived:projects.archivedAt}).from(projects).where(eq(projects.id,key)).for('update');
        if(current?.archived)throw new FileRequestError('Restore this archived project before importing.',409);
        const role=await membership(key,actor.id,tx);
        if (!role || !canWrite(role)) throw new FileRequestError('Project editing access is required.',403);
      }
      const state=await treeState(tx,key);
      const active=[...state.entries];
      if(mode==='replace'&&entries.some(entry=>entry.kind!=='unsupported'&&entry.kind!=='folder'&&!(entry.kind==='asset'&&textOnly)&&active.some(row=>row.kind==='file'&&row.path===entry.path))){
        try{await assertExclusiveSourceReplacement(tx,key,actor.id);await captureLocked(tx,key,actor.id,{name:'Before ZIP replacement',description:'Automatic recovery checkpoint',automatic:true,retired});}
        catch(error){if(error instanceof ProjectFeatureError)throw new FileRequestError(error.message,error.status);throw error;}
      }
      let trash=(await tx.select({id:files.id}).from(files).where(and(eq(files.project,key),isNotNull(files.deletedAt))).limit(151)).length;
      const skipped:{path:string;reason:string}[]=[];
      const imported:{from:string;path:string}[]=[];
      for (const entry of [...entries].sort((a,b)=>(a.kind==='folder'?0:1)-(b.kind==='folder'?0:1)||a.path.localeCompare(b.path))) {
        request.signal.throwIfAborted();
        if (entry.kind==='unsupported' || (entry.kind==='asset'&&textOnly)) {skipped.push({path:entry.path,reason:'Unsupported or excluded by text-only import.'});continue;}
        let path=entry.path;
        const kind=entry.kind==='folder'?'folder':'file';
        let replaced:string|undefined;
        if (kind==='folder' && active.some(row=>row.path===path&&row.kind==='folder')) continue;
        if (pathConflict(active,{kind,path})) {
          const current=active.find(row=>row.path===path&&row.kind==='file');
          if (mode==='replace'&&kind==='file'&&current&&!pathConflict(active.filter(row=>row.id!==current.id),{kind,path})) {
            if (trash>=150) throw new FileRequestError('Trash is full. Use Skip or Rename.',409);
            replaced=current.id;
          } else if (mode==='rename'&&kind==='file') {
            const leaf=path.split('/').at(-1)??path;
            const dot=leaf.lastIndexOf('.');
            const stem=dot>0?path.slice(0,path.length-leaf.length+dot):path;
            const extension=dot>0?leaf.slice(dot):'';
            let i=1;
            while(i<=150&&pathConflict(active,{kind,path})) path=stem+'-import-'+(i++)+extension;
            if (!validTreePath(path)||pathConflict(active,{kind,path})) {skipped.push({path:entry.path,reason:'No available file name.'});continue;}
          } else {skipped.push({path,reason:'Conflicting path.'});continue;}
        }
        const missing=parentPaths(path).filter(parent=>!active.some(row=>row.kind==='folder'&&row.path===parent));
        if (active.filter(row=>row.kind==='folder').length+missing.length+(kind==='folder'?1:0)>350 ||
          (!replaced&&kind==='file'&&active.filter(row=>row.kind==='file').length>=150)) throw new FileRequestError('Import exceeds the project file or folder limit.',413);
        await ensureParents(tx,key,[path]);
        for(const parent of missing) active.push({id:crypto.randomUUID(),path:parent,kind:'folder'});
        if (replaced) {
          await tx.update(files).set({deletedAt:new Date()}).where(and(eq(files.project,key),eq(files.id,replaced)));
          active.splice(active.findIndex(row=>row.id===replaced),1);
          trash++;
        }
        let entryId:string;
        if (entry.kind==='folder') {
          const [row]=await tx.insert(folders).values({project:key,path}).returning({id:folders.id});
          entryId=row.id;
        } else {
          let state:Buffer|null=null;
          let asset:string|null=null;
          if (entry.kind==='asset') asset=await storeAsset(tx,key,entry.data,entry.mime,pending,request.signal);
          else {
            const doc=new Y.Doc();
            try {doc.getText('content').insert(0,entry.text);state=Buffer.from(Y.encodeStateAsUpdate(doc));}
            finally{doc.destroy();}
          }
          const [row]=await tx.insert(files).values({project:key,path,state,asset}).returning({id:files.id});
          entryId=row.id;
        }
        active.push({id:entryId,path,kind});
        imported.push({from:entry.path,path});
      }
      await tx.insert(activity).values({project:key,actor:actor.id,kind:'archive.import',subject:imported.length+' entries imported'});
      return {project:key,imported,skipped};
    });
    if(retired.length)await cleanupUncommitted(retired);
    return Response.json(outcome,{status:201});
  } catch (error) {
    await cleanupUncommitted(pending);
    return Response.json({error:error instanceof FileRequestError?error.message:'Archive import failed.'},{status:error instanceof FileRequestError?error.status:502});
  }
}

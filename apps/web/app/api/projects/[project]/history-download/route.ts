import {and,asc,eq} from 'drizzle-orm';
import JSZip from 'jszip';
import * as Y from 'yjs';
import {assets,database,projectScope,ProjectFeatureError,snapshotEntries,snapshotEntryState,snapshotRow} from '@codesync/db';
import {id,validTreePath} from '@codesync/shared';
import {session} from '../../../../../lib/session';
import {FileRequestError,openAsset,readBounded,uploadLimit} from '../../../../../lib/blob-assets';

export async function GET(request:Request,{params}:{params:Promise<{project:string}>}){
  const {project}=await params;
  const query=new URL(request.url).searchParams;
  const snapshot=query.get('snapshot')??'';
  const entry=query.get('entry');
  const user=await session();
  if(!user||![project,snapshot,...(entry?[entry]:[])].every(value=>id.safeParse(value).success))return new Response(null,{status:404});
  try{
    return await database().transaction(async tx=>{
      await projectScope(tx,project,user.id,'read');
      const saved=await snapshotRow(tx,project,snapshot);
      const rows=await tx.select().from(snapshotEntries).where(and(eq(snapshotEntries.snapshot,snapshot),entry?eq(snapshotEntries.id,entry):undefined)).orderBy(asc(snapshotEntries.path));
      async function content(row:typeof snapshotEntries.$inferSelect){
        const state=await snapshotEntryState(tx,project,row);
        if(row.asset){
          const [asset]=await tx.select({url:assets.url,size:assets.size}).from(assets).where(and(eq(assets.project,project),eq(assets.id,row.asset)));
          if(!asset)throw new ProjectFeatureError('Historical asset unavailable.',404);
          const body=await readBounded(await openAsset(asset.url),Math.max(uploadLimit,asset.size));
          if(body.length!==asset.size)throw new ProjectFeatureError('Historical asset is incomplete.',502);
          return body;
        }
        const doc=new Y.Doc();
        try{
          if(state)Y.applyUpdate(doc,new Uint8Array(state));
          return Buffer.from(doc.getText('content').toString());
        }finally{doc.destroy();}
      }
      const headers={'Content-Type':'application/octet-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
      const disposition=(name:string)=>"attachment; filename*=UTF-8''"+encodeURIComponent(name).replaceAll("'","%27");
      if(entry){
        const [row]=rows;
        if(!row||row.kind!=='file')throw new ProjectFeatureError('File version unavailable.',404);
        return new Response(new Uint8Array(await content(row)),{headers:{...headers,'Content-Disposition':disposition(row.path.split('/').at(-1)??'file')}});
      }
      const zip=new JSZip();
      let total=0;
      for(const row of rows){
        if(!validTreePath(row.path))throw new ProjectFeatureError('An invalid retained path prevents this export.',409);
        if(row.kind==='folder'){zip.folder(row.path);continue;}
        const body=await content(row);
        total+=body.byteLength;
        if(total>40*1024*1024)throw new ProjectFeatureError('Export exceeds the 40 MiB limit.',413);
        zip.file(row.path,body);
      }
      const buffer=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
      return new Response(new Uint8Array(buffer),{headers:{...headers,'Content-Type':'application/zip','Content-Disposition':disposition('codesync-'+saved.id+'.zip')}});
    });
  }catch(error){
    if(error instanceof ProjectFeatureError||error instanceof FileRequestError)return Response.json({error:error.message},{status:error.status});
    return Response.json({error:'Snapshot download failed.'},{status:502});
  }
}

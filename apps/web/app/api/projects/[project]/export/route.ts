import {createHash} from 'node:crypto';
import {z} from 'zod';
import {and,asc,eq,isNull} from 'drizzle-orm';
import JSZip from 'jszip';
import * as Y from 'yjs';
import {assets,database,files,folders,membership,projects} from '@codesync/db';
import {filePath,id,isSensitiveProjectPath,within} from '@codesync/shared';
import {openAsset,readBounded,FileRequestError,blobLimit} from '../../../../../lib/blob-assets';
import {session} from '../../../../../lib/session';


const manifest=z.object({
  files:z.array(z.uuid()).max(150).optional(),
  expected:z.array(z.object({id:z.uuid(),sha256:z.string().regex(/^[a-f0-9]{64}$/)})).max(150).default([]),
}).refine(value=>(!value.files||value.files.length>0)&&new Set(value.expected.map(item=>item.id)).size===value.expected.length,'Invalid export selection.');
type Manifest=z.infer<typeof manifest>;
type Context={params:Promise<{project:string}>};

export async function GET(request:Request,context:Context){
  return exportProject(request,context);
}
export async function POST(request:Request,context:Context){
  if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(null,{status:403});
  try {
    const body=await readBounded(request.body,24000);
    return exportProject(request,context,manifest.parse(JSON.parse(body.toString('utf8'))));
  } catch {return Response.json({error:'Invalid export selection.'},{status:400});}
}

async function exportProject(request:Request,{params}:Context,input?:Manifest) {
  const {project}=await params;
  const actor=await session();
  if (!actor||!id.safeParse(project).success) return new Response(null,{status:404});
  const query=new URL(request.url).searchParams;
  const selection=query.get('folder');
  const textOnly=query.get('text')==='1';
  if (selection&&!id.safeParse(selection).success) return new Response(null,{status:404});
  const zip=new JSZip();
  let size=0;
  try {
    const snapshot=await database().transaction(async tx=>{
      const [row]=await tx.select({id:projects.id}).from(projects).where(eq(projects.id,project)).for('share');
      if (!row||!await membership(project,actor.id,tx)) return;
      const dirs=await tx.select({id:folders.id,path:folders.path}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt)));
      const folder=selection?dirs.find(dir=>dir.id===selection):undefined;
      if (selection&&!folder) return;
      const tree=await tx.select({id:files.id,path:files.path,asset:files.asset,url:assets.url,size:assets.size}).from(files)
        .leftJoin(assets,and(eq(files.asset,assets.id),eq(assets.project,project)))
        .where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path));
      const prefix=folder?.path.split('/').slice(0,-1).join('/')??'';
      const relative=(path:string)=>filePath.parse(prefix?path.slice(prefix.length+1):path);
      const included=new Set(input?.files??[]);
      const selectionOnly=included.size>0;
      const expected=new Map(input?.expected.map(item=>[item.id,item.sha256])??[]);
      const binaries:{path:string;url:string;size:number}[]=[];
      for(const dir of dirs) if(!included.size&&(!folder||within(dir.path,folder.path))) zip.folder(relative(dir.path));
      for(const file of tree) {
        if (folder&&!within(file.path,folder.path)||selectionOnly&&!included.has(file.id)) continue;
        included.delete(file.id);
        if (textOnly&&(file.asset||! /\.(html|css|m?js|ts|py)$/i.test(file.path)||isSensitiveProjectPath(file.path))) continue;
        const path=relative(file.path);
        if (file.asset) {
          if (!file.url||file.size===null) throw new FileRequestError('An asset record is unavailable.',502);
          size+=file.size;
          binaries.push({path,url:file.url,size:file.size});
        } else {
          const [current]=await tx.select({state:files.state}).from(files).where(eq(files.id,file.id));
          const doc=new Y.Doc();
          try {
            if(current?.state)Y.applyUpdate(doc,current.state);
            const content=doc.getText('content').toString();
            const wanted=expected.get(file.id);
            if(wanted&&createHash('sha256').update(content).digest('hex')!==wanted)throw new FileRequestError('An open document has not synchronized. Retry after saving.',409);
            expected.delete(file.id);
            size+=Buffer.byteLength(content);
            zip.file(path,content,{createFolders:false});
          } finally {doc.destroy();}
        }
        if(size>32*1024*1024) throw new FileRequestError('Export exceeds 32 MiB.',413);
      }
      if(included.size||expected.size)throw new FileRequestError('The export selection changed. Refresh the workspace and try again.',409);
      return binaries;
    },{isolationLevel:'repeatable read'});
    if (!snapshot) return new Response(null,{status:404});
    for (const file of snapshot) {
      const data=await readBounded(await openAsset(file.url),blobLimit);
      if(data.length!==file.size) throw new FileRequestError('A stored asset changed or could not be read.',502);
      zip.file(file.path,data,{createFolders:false});
    }
    return new Response(await zip.generateAsync({type:'arraybuffer'}),{headers:{
      'Content-Type':'application/zip',
      'Content-Disposition':'attachment; filename="codesync-'+(selection??project)+'.zip"',
      'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    }});
  } catch(error) {
    return Response.json({error:error instanceof FileRequestError?error.message:'Could not produce a consistent ZIP. Try again.'},{status:error instanceof FileRequestError?error.status:502});
  }
}

import {and,asc,eq,isNull} from 'drizzle-orm';
import * as Y from 'yjs';
import {database,files,membership,projects} from '@codesync/db';
import {id} from '@codesync/shared';
import {session} from '../../../../../lib/session';

export async function GET(request:Request,{params}:{params:Promise<{project:string}>}){
  if(!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)return new Response(null,{status:503});
  const user=await session();
  const {project}=await params;
  if(!user||!id.safeParse(project).success)return new Response(null,{status:404});
  const namesOnly=new URL(request.url).searchParams.get('names')==='1';
  try{
    const result=await database().transaction(async tx=>{
      const [scope]=await tx.select({id:projects.id}).from(projects).where(eq(projects.id,project)).for('share');
      if(!scope||!await membership(project,user.id,tx))return;
      const docs=await tx.select({id:files.id,path:files.path}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt),isNull(files.asset))).orderBy(asc(files.path)).limit(151);
      const output:{id:string;path:string;text:string}[]=[];
      let bytes=0,limited=docs.length>150;
      for(const entry of docs.slice(0,150)){
        request.signal.throwIfAborted();
        let text='';
        if(!namesOnly){
          const [row]=await tx.select({state:files.state}).from(files).where(eq(files.id,entry.id));
          if(row?.state){
            const doc=new Y.Doc();
            try{Y.applyUpdate(doc,row.state);text=doc.getText('content').toString();}
            finally{doc.destroy();}
          }
        }
        const size=Buffer.byteLength(text);
        if(size>131072||bytes+size>2*1024*1024){limited=true;continue;}
        bytes+=size;
        output.push({...entry,text});
      }
      return {files:output,limited};
    },{isolationLevel:'repeatable read'});
    if(!result)return new Response(null,{status:404});
    return Response.json(result,{headers:{'Cache-Control':'private, no-store'}});
  }catch{return new Response('Search snapshot unavailable. Retry when connected.',{status:503});}
}

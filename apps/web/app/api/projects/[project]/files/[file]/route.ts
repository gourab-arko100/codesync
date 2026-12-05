import {and, eq, isNull} from 'drizzle-orm';
import * as Y from 'yjs';
import {assets, database, files, membership, projects} from '@codesync/db';
import {id} from '@codesync/shared';
import {FileRequestError,openAsset} from '../../../../../../lib/blob-assets';
import {session} from '../../../../../../lib/session';

export async function GET(request: Request, {params}: {params:Promise<{project:string;file:string}>}) {
  const {project,file} = await params;
  if (!id.safeParse(project).success || !id.safeParse(file).success) return new Response(null,{status:404});
  const user = await session();
  if (!user) return new Response(null,{status:404});
  const row = await database().transaction(async tx => {
    const [locked] = await tx.select({id:projects.id}).from(projects).where(eq(projects.id,project)).for('share');
    if (!locked || !await membership(project,user.id,tx)) return;
    const doc=await tx.query.files.findFirst({where:and(eq(files.id,file),eq(files.project,project),isNull(files.deletedAt))});
    if (!doc) return;
    const binary=doc.asset?await tx.query.assets.findFirst({where:and(eq(assets.id,doc.asset),eq(assets.project,project))}):null;
    return {...doc,binary};
  });
  if (!row) return new Response(null,{status:404});
  const name = encodeURIComponent(row.path.split('/').at(-1) || 'file').replace(/'/g,'%27');
  if (row.asset) {
    if (!row.binary) return new Response(null,{status:404});
    try {
      const inline=new URL(request.url).searchParams.get('preview')==='1' &&
        ['image/png','image/jpeg','image/gif','image/webp'].includes(row.binary.mime);
      return new Response(await openAsset(row.binary.url),{headers:{
        'Content-Type':inline?row.binary.mime:'application/octet-stream',
        'Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+name,
        'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; sandbox",
      }});
    } catch(error) {
      return new Response(error instanceof FileRequestError?error.message:'Asset unavailable.',{status:error instanceof FileRequestError?error.status:502});
    }
  }
  const doc = new Y.Doc();
  try {
    if (row.state) Y.applyUpdate(doc,row.state);
    return new Response(doc.getText('content').toString(),{headers:{
      'Content-Type':'application/octet-stream',
      'Content-Disposition':"attachment; filename*=UTF-8''" + name,
      'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff',
    }});
  } finally { doc.destroy(); }
}

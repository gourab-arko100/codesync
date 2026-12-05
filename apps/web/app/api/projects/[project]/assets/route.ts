import {eq} from 'drizzle-orm';
import {activity,database,files,membership,projects} from '@codesync/db';
import {canWrite,id,parentPaths,pathConflict,validTreePath} from '@codesync/shared';
import {session} from '../../../../../lib/session';
import {assetType,uploadLimit,cleanupUncommitted,FileRequestError,readBounded,storeAsset} from '../../../../../lib/blob-assets';
import {ensureParents,treeState} from '../../../../../lib/project-tree';

export async function POST(request:Request,{params}:{params:Promise<{project:string}>}) {
  const {project}=await params;
  if (!id.safeParse(project).success || request.headers.get('origin')!==new URL(request.url).origin) return new Response(null,{status:403});
  const actor=await session();
  if (!actor) return new Response(null,{status:403});
  const pending:string[]=[];
  try {
    if (!await membership(project,actor.id).then(role=>role&&canWrite(role))) throw new FileRequestError('Project editing access is required.',403);
    const path=new URL(request.url).searchParams.get('path')??'';
    if (!validTreePath(path)) throw new FileRequestError('Invalid file path.');
    const data=await readBounded(request.body,uploadLimit);
    const mime=assetType(path,data);
    if (!mime) throw new FileRequestError('Supported binary files are PNG, JPEG, GIF, WebP and PDF.',415);
    await database().transaction(async tx=>{
      const [current]=await tx.select({archived:projects.archivedAt}).from(projects).where(eq(projects.id,project)).for('update');
      if(current?.archived)throw new FileRequestError('Restore this archived project before uploading.',409);
      const role=await membership(project,actor.id,tx);
      if (!role||!canWrite(role)) throw new FileRequestError('Project editing access is required.',403);
      const active=await treeState(tx,project);
      if (active.documents.length>=150 || active.directories.length+parentPaths(path).filter(parent=>!active.directories.some(dir=>dir.path===parent)).length>350)
        throw new FileRequestError('Project file or folder limit reached.',413);
      if (pathConflict(active.entries,{path,kind:'file'})) throw new FileRequestError('That path is already occupied.',409);
      const asset=await storeAsset(tx,project,data,mime,pending,request.signal);
      await ensureParents(tx,project,[path]);
      await tx.insert(files).values({path,project,asset});
      await tx.insert(activity).values({project,actor:actor.id,kind:'asset.upload',subject:path});
    });
    return Response.json({path},{status:201});
  } catch (error) {
    await cleanupUncommitted(pending);
    return Response.json({error:error instanceof FileRequestError?error.message:'Binary upload failed.'},{status:error instanceof FileRequestError?error.status:502});
  }
}

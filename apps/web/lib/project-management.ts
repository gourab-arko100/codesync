'use server';
import {currentUser} from '@clerk/nextjs/server';
import {and,count,eq,isNull,sql} from 'drizzle-orm';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {z} from 'zod';
import {activity,assets,database,files,folders,members,membership,projectPreferences,projects,users,type Transaction} from '@codesync/db';
import {editorPreferences,id,projectDetails,usernameInput} from '@codesync/shared';
import {blobLimit,cleanupUncommitted,openAsset,projectStorageLimit,readBounded,storeAsset} from './blob-assets';
import {session} from './session';

async function actor() {
  const user=await session();
  if(!user)throw new Error('Account unavailable.');
  return user;
}

export async function markOpened(projectArg:unknown) {
  const parsed=id.safeParse(projectArg);
  if(!parsed.success)return;
  const user=await actor();
  const project=parsed.data;
  await database().transaction(async tx=>{
    await tx.select({id:projects.id}).from(projects).where(eq(projects.id,project)).for('share');
    if(!await membership(project,user.id,tx))return;
    await tx.insert(projectPreferences).values({project,user:user.id,lastOpened:new Date()})
      .onConflictDoUpdate({target:[projectPreferences.project,projectPreferences.user],set:{lastOpened:new Date()},
        setWhere:sql`${projectPreferences.lastOpened} IS NULL OR ${projectPreferences.lastOpened}<now()-interval '60 seconds'`});
  });
}
export async function favoriteProject(projectArg:unknown,value:unknown) {
  const project=id.parse(projectArg);
  const favorite=z.boolean().parse(value);
  const user=await actor();
  await database().transaction(async tx=>{
    await tx.select({id:projects.id}).from(projects).where(eq(projects.id,project)).for('share');
    if(!await membership(project,user.id,tx))throw new Error('Project unavailable.');
    await tx.insert(projectPreferences).values({project,user:user.id,favorite})
      .onConflictDoUpdate({target:[projectPreferences.project,projectPreferences.user],set:{favorite}});
  });
  revalidatePath('/dashboard');revalidatePath('/projects/'+project);
}

async function ownerProject(tx:Transaction,project:string,user:string) {
  const [row]=await tx.select().from(projects).where(eq(projects.id,project)).for('update');
  if(!row||await membership(project,user,tx)!=='owner')throw new Error('Project ownership required.');
  return row;
}

export async function updateProject(projectArg:unknown,input:unknown) {
  const project=id.parse(projectArg);
  const result=projectDetails.safeParse(input);
  if(!result.success)return {error:'Check project names, tags and dates.'};
  const user=await actor();
  try{
    await database().transaction(async tx=>{
      await ownerProject(tx,project,user.id);
      await tx.update(projects).set({...result.data,deadline:result.data.deadline||null,updatedAt:new Date()}).where(eq(projects.id,project));
      await tx.insert(activity).values({project,actor:user.id,kind:'project.update',subject:result.data.name});
    });
  }catch{return {error:'Could not update the project.'};}
  revalidatePath('/dashboard');revalidatePath('/projects/'+project);revalidatePath('/workspace/'+project);
  return {ok:true};
}

export async function archiveProject(projectArg:unknown,value:unknown) {
  const project=id.parse(projectArg);
  const archived=z.boolean().parse(value);
  const user=await actor();
  try{
    await database().transaction(async tx=>{
      const row=await ownerProject(tx,project,user.id);
      if(Boolean(row.archivedAt)===archived)return;
      await tx.update(projects).set({archivedAt:archived?new Date():null,updatedAt:new Date()}).where(eq(projects.id,project));
      await tx.insert(activity).values({project,actor:user.id,kind:archived?'project.archive':'project.restore',subject:row.name});
    });
  }catch{return {error:'Could not change the archive state.'};}
  revalidatePath('/dashboard');revalidatePath('/projects/'+project);revalidatePath('/workspace/'+project);
  return {ok:true};
}

export async function duplicateProject(projectArg:unknown,newName:unknown) {
  const project=id.parse(projectArg);
  const name=z.string().trim().min(1).max(100).parse(newName);
  const user=await actor();
  const pending:string[]=[];
  let created:string;
  try{
    created=await database().transaction(async tx=>{
      const source=await ownerProject(tx,project,user.id);
      await tx.select({id:users.id}).from(users).where(eq(users.id,user.id)).for('update');
      const [total]=await tx.select({total:count()}).from(members).where(and(eq(members.user,user.id),eq(members.role,'owner')));
      if(total.total>=30)throw new Error('Project limit reached.');
      const dirs=await tx.select({path:folders.path}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt))).limit(351);
      const docs=await tx.select().from(files).where(and(eq(files.project,project),isNull(files.deletedAt))).limit(151).for('share');
      if(dirs.length>350||docs.length>150||docs.reduce((sum,doc)=>sum+(doc.state?.byteLength??0),0)>16*1024*1024)
        throw new Error('The project is too large to duplicate in one request.');
      const [target]=await tx.insert(projects).values({name,description:source.description,language:source.language,
        deadline:source.deadline,tags:source.tags,status:'Planning'}).returning({id:projects.id});
      await tx.insert(members).values({project:target.id,user:user.id,role:'owner'});
      if(dirs.length)await tx.insert(folders).values(dirs.map(dir=>({project:target.id,path:dir.path})));
      if(docs.some(doc=>doc.asset)&&!process.env.BLOB_READ_WRITE_TOKEN)throw new Error('Configure the private Vercel Blob store to duplicate binary assets.');
      const copies=new Map<string,string>();
      let bytes=0;
      const deadline=AbortSignal.timeout(25000);
      for(const doc of docs) {
        let asset=doc.asset?copies.get(doc.asset):undefined;
        if(doc.asset&&!asset) {
          const [original]=await tx.select().from(assets).where(and(eq(assets.project,project),eq(assets.id,doc.asset)));
          if(!original)throw new Error('A binary asset is unavailable.');
          bytes+=original.size;
          if(bytes>Math.min(projectStorageLimit,12*1024*1024))throw new Error('Binary copy exceeds the duplication limit.');
          deadline.throwIfAborted();
          const binary=await readBounded(await openAsset(original.url),blobLimit);
          if(binary.length!==original.size)throw new Error('A binary asset is incomplete.');
          asset=await storeAsset(tx,target.id,binary,original.mime,pending,deadline);
          copies.set(doc.asset,asset);
        }
        await tx.insert(files).values({project:target.id,path:doc.path,state:doc.state,asset});
      }
      return target.id;
    });
  }catch(error){
    await cleanupUncommitted(pending);
    return {error:error instanceof Error&&/limit|too large|unavailable|incomplete|private Vercel Blob/.test(error.message)?error.message:'Project duplication failed.'};
  }
  revalidatePath('/dashboard');
  redirect('/projects/'+created);
}

export async function deleteProject(projectArg:unknown,confirmation:unknown) {
  const project=id.parse(projectArg);
  const name=z.string().max(100).parse(confirmation);
  const user=await actor();
  let retired:string[];
  try{
    retired=await database().transaction(async tx=>{
      const current=await ownerProject(tx,project,user.id);
      if(current.name!==name)throw new Error('Project name confirmation did not match.');
      const stored=await tx.select({url:assets.url}).from(assets).where(eq(assets.project,project));
      await tx.delete(projects).where(eq(projects.id,project));
      return stored.map(row=>row.url);
    });
  } catch(error){return {error:error instanceof Error&&error.message.includes('confirmation')?error.message:'Could not delete the project.'};}
  await cleanupUncommitted(retired);
  revalidatePath('/dashboard');
  redirect('/dashboard');
}

const profileInput=z.object({
  name:z.string().trim().min(1).max(80),
  username:usernameInput.optional(),
  biography:z.string().trim().max(300),
  github:z.union([z.literal(''),z.url().refine(value=>{const url=new URL(value);return url.protocol==='https:'&&url.hostname==='github.com'&&!url.username&&!url.password;})]),
  portfolio:z.union([z.literal(''),z.url().max(240).refine(value=>{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;})]),
});

export async function saveProfile(input:unknown) {
  const result=profileInput.safeParse(input);
  if(!result.success)return {error:'Check the username, biography and HTTPS links.'};
  const user=await actor();
  try{
    await database().update(users).set({...result.data,github:result.data.github||null,portfolio:result.data.portfolio||null})
      .where(and(eq(users.id,user.id),isNull(users.disabledAt)));
  }catch{return {error:'Could not update the profile. The username may already be taken.'};}
  revalidatePath('/settings');
  return {ok:true};
}

export async function refreshProfileImage(){
  const user=await actor();
  const clerk=await currentUser();
  if(!clerk||clerk.id!==user.id)return {error:'Could not load your Clerk profile.'};
  await database().update(users).set({image:clerk.imageUrl}).where(and(eq(users.id,user.id),isNull(users.disabledAt)));
  revalidatePath('/settings');
  return {ok:true};
}

export async function saveEditorSettings(input:unknown) {
  const result=editorPreferences.safeParse(input);
  if(!result.success)return {error:'Check the editor setting values.'};
  const user=await actor();
  await database().update(users).set({editorSettings:result.data}).where(and(eq(users.id,user.id),isNull(users.disabledAt)));
  revalidatePath('/settings');
  return {ok:true};
}

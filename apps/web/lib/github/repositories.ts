import {and,count,eq} from 'drizzle-orm';
import {activity,audit,githubLinks,members,PlatformError,platformActor,projectScope,projects,type Transaction} from '@codesync/db';
import {authorized,client,needsConfig} from './auth';
import {blob,remoteTree,repository,revision,safeBranch,safeHash,secretContent,verifyRepository} from './provider';
import {ensureSourceParents,putSource} from './source';

export type SourceInput={slug:string;installation?:number;reference?:string};
export const userClient=(tx:Transaction,user:string)=>authorized(tx,user);
export async function inspect(tx:Transaction,user:string,input:SourceInput){
  needsConfig();
  const params=repository(input.slug);
  const github=input.installation?await userClient(tx,user):client();
  const meta=input.installation?(await verifyRepository(github,input.installation,input.slug)).data:(await github.rest.repos.get(params)).data;
  if(!input.installation&&meta.private)throw new PlatformError('Select an authorized private repository from your installation.',403);
  const reference=input.reference||meta.default_branch;
  const head=await revision(github,params,reference);
  const tree=await remoteTree(github,params,head.tree);
  return {github,params,meta,reference,head,tree};
}
export async function importRepository(tx:Transaction,user:string,input:SourceInput,confirmed:string,pending:string[]){
  await platformActor(tx,user);
  const {github,meta,params,head,tree}=await inspect(tx,user,input);
  if(head.head!==confirmed)throw new PlatformError('The source revision changed. Refresh the import preview.',409);
  const [quota]=await tx.select({total:count()}).from(members).where(and(eq(members.user,user),eq(members.role,'owner')));
  if(quota.total>=25)throw new PlatformError('Project ownership limit reached.',413);
  const [project]=await tx.insert(projects).values({name:meta.name.slice(0,100),description:(meta.description??'Imported GitHub repository').slice(0,600)}).returning({id:projects.id});
  await tx.insert(members).values({project:project.id,user,role:'owner'});
  const paths=Object.keys(tree.entries);
  await ensureSourceParents(tx,project.id,paths);
  const signal=AbortSignal.timeout(40000);
  for(const path of paths){
    signal.throwIfAborted();
    const bytes=await blob(github,params,tree.entries[path].sha);
    if(secretContent(bytes))throw new PlatformError('Potential credential in '+path+'. Import was stopped.',409);
    await putSource(tx,project.id,path,bytes,pending,signal);
  }
  await tx.insert(activity).values({project:project.id,actor:user,kind:'github.import',subject:meta.full_name});
  return project.id;
}
export async function linkRepository(tx:Transaction,user:string,project:string,input:SourceInput,confirmed:string){
  const access=await projectScope(tx,project,user,'owner');
  if(access.project.archivedAt||!input.installation||!safeHash(confirmed))throw new PlatformError('An active project and authorized installation are required.',409);
  const {github,params,meta}=await inspect(tx,user,input);
  const branch=input.reference??meta.default_branch;
  if(!safeBranch(branch))throw new PlatformError('Choose an existing branch.',400);
  const githubBranch=(await github.rest.repos.getBranch({...params,branch})).data;
  const head=await revision(github,params,githubBranch.commit.sha);
  if(head.head!==confirmed)throw new PlatformError('The branch moved. Review the preview again.',409);
  const result=await remoteTree(github,params,head.tree,true);
  const [existing]=await tx.select().from(githubLinks).where(eq(githubLinks.project,project));
  if(existing)throw new PlatformError('Unlink the existing branch before linking another one.',409);
  await tx.insert(githubLinks).values({project,owner:user,repository:String(meta.id),installation:String(input.installation),
    slug:meta.full_name,branch,private:meta.private,base:head.head,tree:head.tree,entries:{...result.entries}});
  await audit(tx,user,'github.link','project',project,'GitHub source linked for comparison');
}
export async function createRepository(tx:Transaction,user:string,project:string,input:{name:string;description:string;public:boolean;org?:string;readme:boolean;license?:string;ignore?:string}){
  const scope=await projectScope(tx,project,user,'owner');
  if(scope.project.archivedAt)throw new PlatformError('Restore the project before creating a repository.',409);
  const github=await userClient(tx,user);
  const params={name:input.name,description:input.description,private:!input.public,auto_init:input.readme,license_template:input.license,gitignore_template:input.ignore};
  const result=input.org?await github.rest.repos.createInOrg({...params,org:input.org}):await github.rest.repos.createForAuthenticatedUser(params);
  await audit(tx,user,'github.repository.create','project',project,'Provider confirmed repository creation');
  return {slug:result.data.full_name,url:'https://github.com/'+result.data.full_name};
}

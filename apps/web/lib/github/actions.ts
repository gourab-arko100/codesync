'use server';

import {and,desc,eq,isNull} from 'drizzle-orm';
import {z} from 'zod';
import {audit,codeReviews,database,githubAccounts,githubLinks,githubOAuthStates,githubReferences,tasks,PlatformError,platformActor,projectScope,type Transaction} from '@codesync/db';
import {session} from '../session';
import {cleanupUncommitted} from '../blob-assets';
import {githubPolicyEnabled,requireGithubEnabled,setGithubPolicy} from './policy';
import {config,renewAuthorization} from './auth';
import {installationRepos,safeBranch,safeHash,secretContent} from './provider';
import {createRepository,importRepository,inspect,linkRepository,userClient} from './repositories';
import {applyPull,compareFile,linked,prepareCommit,pullFile,pullPlan,push,stage,status} from './sync';

const id=z.uuid();
const sha=z.string().refine(safeHash);
const branch=z.string().refine(safeBranch);
const source=z.object({slug:z.string().trim().min(3).max(160),installation:z.number().int().positive().optional(),reference:z.string().max(120).optional()});
const outputError=(error:unknown)=>{
  if(error instanceof PlatformError||error instanceof Error&&['ProjectFeatureError','FileRequestError'].includes(error.name))return (error as Error).message;
  if(error instanceof z.ZodError)return 'Check the supplied GitHub fields.';
  const status=error&&typeof error==='object'&&'status' in error?Number(error.status):0;
  if(status===401)return 'GitHub authorization expired or was revoked. Reauthorize the integration.';
  if(status===429||status===403&&error instanceof Error&&/rate limit/i.test(error.message))return 'GitHub rate limit reached. Wait before retrying.';
  if(status===403)return 'GitHub rejected this operation under its repository permissions or rules.';
  if(status===404)return 'The GitHub resource is unavailable.';
  if(status===409||status===422)return 'GitHub rejected the requested revision or branch change.';
  return 'The GitHub operation could not be confirmed. Refresh before retrying.';
};
async function run<T>(task:(tx:Transaction,user:string,pending:string[])=>Promise<T>,renew=true){
  const user=await session();
  if(!user)return {error:'Sign in to continue.'} as const;
  const pending:string[]=[];
  if(renew)try{await renewAuthorization(user.id);}catch{ /* A provider operation will report the authorization failure if needed. */ }
  try{return {data:await database().transaction(async tx=>{await platformActor(tx,user.id);if(renew)await requireGithubEnabled(tx);return task(tx,user.id,pending);})} as const;}
  catch(error){if(pending.length)await cleanupUncommitted(pending);return {error:outputError(error)} as const;}
}
export async function githubSettings(){
  return run(async(tx,user)=>{
    const [account]=await tx.select({login:githubAccounts.login,avatar:githubAccounts.avatar}).from(githubAccounts).where(eq(githubAccounts.user,user));
    const app=config();
    return {enabled:Boolean(app)&&await githubPolicyEnabled(tx),install:app?'https://github.com/apps/'+app.slug+'/installations/new':null,account};
  },false);
}
export async function githubBrowse(install?:number,page=1){
  return run(async(_tx,user)=>{
    const github=await userClient(_tx,user);
    const installations=(await github.rest.apps.listInstallationsForAuthenticatedUser({per_page:100})).data.installations
      .filter(row=>!row.suspended_at).map(row=>({id:row.id,owner:row.account&&'login' in row.account?row.account.login:'GitHub account'}));
    if(install&&!installations.some(row=>row.id===install))throw new PlatformError('Installation unavailable.',404);
    const repositories=install?await installationRepos(github,install,z.number().int().min(1).max(100).parse(page)):[];
    return {installations,repositories:repositories.map(row=>({slug:row.full_name,private:row.private,archived:row.archived,branch:row.default_branch,
      language:row.language,description:row.description,updated:row.updated_at})),more:repositories.length===30};
  });
}
export async function githubPreview(input:unknown){
  return run(async(_tx,user)=>{
    const result=await inspect(_tx,user,source.parse(input));
    return {slug:result.meta.full_name,private:result.meta.private,license:result.meta.license?.spdx_id,description:result.meta.description,
      branch:result.reference,head:result.head.head,paths:Object.keys(result.tree.entries),excluded:result.tree.excluded,size:result.tree.size};
  });
}
export async function githubImport(input:unknown,confirmed:string){
  return run((tx,user,pending)=>importRepository(tx,user,source.parse(input),sha.parse(confirmed),pending));
}
export async function githubLink(project:string,input:unknown,confirmed:string){
  return run((tx,user)=>linkRepository(tx,user,id.parse(project),source.parse(input),sha.parse(confirmed)));
}
export async function githubDisconnect(project?:string){
  return run(async(tx,user)=>{
    if(project){
      await projectScope(tx,id.parse(project),user,'owner');
      await tx.delete(githubLinks).where(eq(githubLinks.project,project));
      await audit(tx,user,'github.unlink','project',project,'User removed the repository link');
    }else{
      await tx.delete(githubOAuthStates).where(eq(githubOAuthStates.user,user));
      await tx.delete(githubAccounts).where(eq(githubAccounts.user,user));
    }
    return true;
  },false);
}
export async function githubProject(project:string){
  return run(async(tx,user)=>{
    const access=await projectScope(tx,id.parse(project),user,'owner');
    const [link]=await tx.select({owner:githubLinks.owner,slug:githubLinks.slug,branch:githubLinks.branch,base:githubLinks.base,remote:githubLinks.remote,
      private:githubLinks.private,syncedAt:githubLinks.syncedAt}).from(githubLinks).where(eq(githubLinks.project,project));
    return {linked:Boolean(link),link:link?.owner===user?link:undefined,enabled:Boolean(config())&&await githubPolicyEnabled(tx),archived:Boolean(access.project.archivedAt)};
  },false);
}
export async function githubCreateRepo(project:string,input:unknown){
  const form=z.object({name:z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/).refine(value=>value!=='.'&&value!=='..'),description:z.string().max(300),
    public:z.boolean(),confirmed:z.boolean(),org:z.string().regex(/^[A-Za-z0-9-]{1,39}$/).optional(),readme:z.boolean(),
    license:z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/).optional(),ignore:z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/).optional()});
  return run((tx,user)=>{
    const config=form.parse(input);
    if(config.public&&!config.confirmed)throw new PlatformError('Confirm public repository creation explicitly.',400);
    return createRepository(tx,user,id.parse(project),config);
  });
}
export async function githubStatus(project:string){return run((tx,user)=>status(tx,user,id.parse(project)));}
export async function githubStage(project:string,paths:string[],remove=false,all=false){
  return run(async(tx,user)=>{await stage(tx,user,id.parse(project),z.array(z.string().max(300)).max(150).parse(paths),remove,all);return true;});
}
export async function githubCompare(project:string,path:string){
  return run((tx,user)=>compareFile(tx,user,id.parse(project),z.string().max(300).parse(path)));
}
export async function githubPrepare(project:string,message:string){
  return run((tx,user)=>prepareCommit(tx,user,id.parse(project),z.string().trim().min(1).max(4000).parse(message)));
}
export async function githubPush(project:string,operation:string){
  return run((tx,user)=>push(tx,user,id.parse(project),id.parse(operation)));
}
export async function githubPullPreview(project:string,to?:string){
  return run(async(tx,user)=>{
    const result=await pullPlan(tx,user,id.parse(project),to?branch.parse(to):undefined);
    return {identity:result.identity,head:result.head.head,branch:result.selected,changes:result.changes};
  });
}
export async function githubPull(project:string,input:unknown){
  return run((tx,user,pending)=>applyPull(tx,user,id.parse(project),{...z.object({identity:z.string().regex(/^[0-9a-f]{64}$/),branch:branch.optional(),
    choices:z.record(z.string().max(300),z.object({choice:z.enum(['local','remote','manual']),text:z.string().max(250000).optional()})).refine(rows=>Object.keys(rows).length<=150),
  }).parse(input),pending}));
}
export async function githubRemote(project:string,area:'branches'|'commits'|'pulls'|'issues',page=1,closed=false){
  return run(async(tx,user)=>{
    const {link,github,params}=await linked(tx,user,id.parse(project));
    const paging={per_page:25,page:z.number().int().min(1).max(100).parse(page)};
    let rows:{id:string;title:string;detail:string;url:string}[];
    if(area==='branches')rows=(await github.rest.repos.listBranches({...params,...paging})).data.map(row=>({
      id:row.name,title:row.name,detail:row.commit.sha+(row.protected?' · protected':''),url:'https://github.com/'+link.slug+'/tree/'+encodeURIComponent(row.name)}));
    else if(area==='commits')rows=(await github.rest.repos.listCommits({...params,...paging,sha:link.branch})).data.map(row=>({
      id:row.sha,title:row.commit.message,detail:[row.commit.author?.name,row.commit.author?.date,row.parents.map(item=>item.sha.slice(0,8)).join(', ')].filter(Boolean).join(' · '),
      url:'https://github.com/'+link.slug+'/commit/'+row.sha}));
    else if(area==='pulls')rows=(await github.rest.pulls.list({...params,...paging,state:closed?'closed':'open'})).data.map(row=>({
      id:String(row.number),title:row.title,detail:row.head.ref+' → '+row.base.ref+' · '+row.state,url:'https://github.com/'+link.slug+'/pull/'+row.number}));
    else if(area==='issues')rows=(await github.rest.issues.listForRepo({...params,...paging,state:closed?'closed':'open'})).data.filter(row=>!row.pull_request).map(row=>({
      id:String(row.number),title:row.title,detail:row.state,url:'https://github.com/'+link.slug+'/issues/'+row.number}));
    else throw new PlatformError('Unknown GitHub view.',400);
    return {rows,more:rows.length===25};
  });
}
export async function githubCreateBranch(project:string,name:string){
  return run(async(tx,user)=>{
    const {link,github,params}=await linked(tx,user,id.parse(project),true);
    const branchName=branch.parse(name);
    const ref=(await github.rest.git.createRef({...params,ref:'refs/heads/'+branchName,sha:link.base})).data;
    if(ref.object.sha!==link.base)throw new PlatformError('The branch could not be confirmed.',409);
    return branchName;
  });
}
export async function githubCreatePull(project:string,input:unknown){
  return run(async(tx,user)=>{
    const {github,params,link}=await linked(tx,user,id.parse(project),true);
    const details=z.object({title:z.string().min(1).max(250),body:z.string().max(8000),head:branch,base:branch}).parse(input);
    if(secretContent(Buffer.from(details.title+'\n'+details.body)))throw new PlatformError('The pull request text contains a possible credential.',409);
    await Promise.all([github.rest.repos.getBranch({...params,branch:details.head}),github.rest.repos.getBranch({...params,branch:details.base})]);
    const result=(await github.rest.pulls.create({...params,...details})).data;
    return 'https://github.com/'+link.slug+'/pull/'+result.number;
  });
}

export async function githubDetails(project:string,area:'pulls'|'commits',value:string){
  return run(async(tx,user)=>{
    const {github,params}=await linked(tx,user,id.parse(project));
    if(area==='commits'){
      const commit=(await github.rest.repos.getCommit({...params,ref:sha.parse(value),per_page:30})).data;
      return {title:commit.commit.message,description:commit.commit.author?.name??'',files:(commit.files??[]).map(file=>({path:file.filename,status:file.status})),reviews:[] as string[]};
    }
    if(area!=='pulls')throw new PlatformError('GitHub detail unavailable.',400);
    const pull_number=z.coerce.number().int().min(1).max(1000000000).parse(value);
    const [pull,files,reviews]=await Promise.all([github.rest.pulls.get({...params,pull_number}),
      github.rest.pulls.listFiles({...params,pull_number,per_page:30}),github.rest.pulls.listReviews({...params,pull_number,per_page:30})]);
    return {title:pull.data.title,description:(pull.data.body??'').slice(0,12000),
      files:files.data.map(file=>({path:file.filename,status:file.status})),reviews:reviews.data.map(review=>(review.user?.login??'GitHub user')+' · '+review.state)};
  });
}
export async function githubReferencesForProject(project:string){
  return run(async(tx,user)=>{
    await linked(tx,user,id.parse(project));
    const [records,work,review]=await Promise.all([
      tx.select().from(githubReferences).where(eq(githubReferences.project,project)).orderBy(desc(githubReferences.createdAt)).limit(50),
      tx.select({id:tasks.id,title:tasks.title}).from(tasks).where(and(eq(tasks.project,project),isNull(tasks.deletedAt))).limit(75),
      tx.select({id:codeReviews.id,title:codeReviews.title}).from(codeReviews).where(eq(codeReviews.project,project)).limit(75),
    ]);
    return {records,work,review};
  });
}
export async function githubReference(project:string,input:unknown){
  const contract=z.object({kind:z.enum(['pull','issue']),number:z.number().int().min(1).max(1000000000),target:id,targetType:z.enum(['task','review'])});
  return run(async(tx,user)=>{
    const data=contract.parse(input);
    const {github,params}=await linked(tx,user,id.parse(project),true);
    if(data.targetType==='task'){
      const [target]=await tx.select({id:tasks.id}).from(tasks).where(and(eq(tasks.id,data.target),eq(tasks.project,project),isNull(tasks.deletedAt)));
      if(!target)throw new PlatformError('Project task unavailable.',404);
    }else{
      const [target]=await tx.select({id:codeReviews.id}).from(codeReviews).where(and(eq(codeReviews.id,data.target),eq(codeReviews.project,project)));
      if(!target||data.kind!=='pull')throw new PlatformError('Project review unavailable.',404);
    }
    if(data.kind==='pull')await github.rest.pulls.get({...params,pull_number:data.number});
    else {
      const issue=await github.rest.issues.get({...params,issue_number:data.number});
      if(issue.data.pull_request)throw new PlatformError('Choose an issue rather than a pull request.',409);
    }
    await tx.insert(githubReferences).values({project,author:user,kind:data.kind,number:data.number,
      task:data.targetType==='task'?data.target:null,review:data.targetType==='review'?data.target:null}).onConflictDoNothing();
    return true;
  });
}

export async function githubPullCompare(project:string,to:string,identity:string,path:string){
  return run((tx,user)=>pullFile(tx,user,id.parse(project),branch.parse(to),z.string().regex(/^[0-9a-f]{64}$/).parse(identity),z.string().max(300).parse(path)));
}

export async function updateGithubPolicy(input:unknown){
  return run(async(tx,user)=>{const value=z.object({enabled:z.boolean(),reason:z.string().trim().min(5).max(500)}).parse(input);
    await setGithubPolicy(tx,user,value.enabled,value.reason);return true;},false);
}

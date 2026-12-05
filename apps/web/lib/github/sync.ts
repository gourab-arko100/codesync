import {and,desc,eq,isNull,ne} from 'drizzle-orm';
import {activity,captureLocked,files,githubLinks,githubOperations,githubStages,members,PlatformError,projectScope,type Transaction} from '@codesync/db';
import {githubNotice} from './notices';
import {digest} from './auth';
import {blob,bytesLimit,diff,dimensions,entryLimit,excludedPath,fileLimit,remoteTree,revision,safeBranch,safeHash,safePath,sensitive,sha,threeWay,verifyRepository,type Tree} from './provider';
import {userClient} from './repositories';
import {currentSource,ensureSourceParents,putSource} from './source';

export async function linked(tx:Transaction,user:string,project:string,write=false){
  const state=await projectScope(tx,project,user,'owner');
  if(write&&state.project.archivedAt)throw new PlatformError('Archived projects are read-only.',409);
  const [link]=await tx.select().from(githubLinks).where(eq(githubLinks.project,project));
  if(!link||link.owner!==user)throw new PlatformError('Link a repository using your own GitHub authorization first.',404);
  const github=await userClient(tx,user);
  const {params,data}=await verifyRepository(github,Number(link.installation),link.slug,write);
  if(String(data.id)!==link.repository||data.private!==link.private)throw new PlatformError('Repository identity or visibility changed. Relink explicitly.',409);
  return {link,github,params,data};
}
async function branchHead(context:Awaited<ReturnType<typeof linked>>){
  return (await context.github.rest.git.getRef({...context.params,ref:'heads/'+context.link.branch})).data.object.sha;
}
export async function status(tx:Transaction,user:string,project:string){
  const context=await linked(tx,user,project);
  const {link}=context;
  const [head,saved,staged,operations]=await Promise.all([branchHead(context),currentSource(tx,project,link.entries),
    tx.select({path:githubStages.path,sha:githubStages.sha,mode:githubStages.mode}).from(githubStages).where(eq(githubStages.project,project)),
    tx.select().from(githubOperations).where(eq(githubOperations.project,project)).orderBy(desc(githubOperations.createdAt)).limit(15)]);
  return {link:{slug:link.slug,branch:link.branch,base:link.base,private:link.private,syncedAt:link.syncedAt},head,
    changes:diff(link.entries,saved.tree),staged:staged.map(row=>({...row,newer:(saved.tree[row.path]?.sha??null)!==row.sha})),excluded:saved.excluded,operations};
}
export async function stage(tx:Transaction,user:string,project:string,paths:string[],remove:boolean,all:boolean){
  const {link}=await linked(tx,user,project,true);
  if(remove){
    if(all)await tx.delete(githubStages).where(eq(githubStages.project,project));
    else for(const path of paths)await tx.delete(githubStages).where(and(eq(githubStages.project,project),eq(githubStages.path,path)));
    return;
  }
  const source=await currentSource(tx,project,link.entries);
  const changes=diff(link.entries,source.tree);
  const selection=all?changes:paths.map(path=>changes.find(change=>change.path===path));
  if(selection.some(item=>!item))throw new PlatformError('A selected file is no longer changed.',409);
  for(const item of selection){
    const {path,after}=item!;
    const content=after?source.data.get(path)!:null;
    if(excludedPath(path)||/^\.github\/workflows\//i.test(path)||content&&sensitive(path,content))
      throw new PlatformError('Potential secret or blocked path: '+path,409);
    const values={sha:after?.sha??null,mode:after?.mode??item!.before?.mode??'100644',content};
    await tx.insert(githubStages).values({project,path,...values}).onConflictDoUpdate({target:[githubStages.project,githubStages.path],set:values});
  }
}
export async function compareFile(tx:Transaction,user:string,project:string,path:string){
  if(!safePath(path)||excludedPath(path))throw new PlatformError('File unavailable.',404);
  const {link,github,params}=await linked(tx,user,project);
  const saved=await currentSource(tx,project,link.entries);
  const [staged]=await tx.select().from(githubStages).where(and(eq(githubStages.project,project),eq(githubStages.path,path)));
  const base=link.entries[path]?await blob(github,params,link.entries[path].sha):null;
  const read=(value:Buffer|null|undefined)=>{
    if(!value)return '';
    try{const text=new TextDecoder('utf-8',{fatal:true}).decode(value);return text.includes('\0')?null:text.slice(0,150000);}catch{return null;}
  };
  return {base:read(base),local:read(saved.data.get(path)),staged:staged?read(staged.content):undefined};
}
export async function prepareCommit(tx:Transaction,user:string,project:string,message:string){
  if(sensitive('commit.txt',Buffer.from(message)))throw new PlatformError('The commit message contains a possible credential.',409);
  const context=await linked(tx,user,project,true);
  const {link,github,params}=context;
  if(await branchHead(context)!==link.base)throw new PlatformError('The remote branch moved. Review and pull before committing.',409);
  const rows=await tx.select().from(githubStages).where(eq(githubStages.project,project)).orderBy(githubStages.path);
  if(!rows.length||rows.reduce((total,row)=>total+(row.content?.length??0),0)>bytesLimit)throw new PlatformError('Select a bounded set of staged changes.',409);
  const tree:Tree=Object.assign(Object.create(null),link.entries);
  const entries:{path:string;mode:'100644'|'100755';type:'blob';sha:string|null}[]=[];
  const deadline=AbortSignal.timeout(35000);
  for(const row of rows){
    deadline.throwIfAborted();
    if(!safePath(row.path)||excludedPath(row.path)||row.content&&(sensitive(row.path,Buffer.from(row.content))||sha(row.content)!==row.sha))
      throw new PlatformError('Staged bytes failed validation.',409);
    if(row.content){
      const remote=(await github.rest.git.createBlob({...params,encoding:'base64',content:Buffer.from(row.content).toString('base64')})).data;
      if(remote.sha!==row.sha)throw new PlatformError('GitHub blob integrity verification failed.',409);
      tree[row.path]={sha:remote.sha,mode:row.mode};
    }else delete tree[row.path];
    entries.push({path:row.path,mode:row.mode==='100755'?'100755':'100644',type:'blob',sha:row.sha});
  }
  dimensions(tree);
  if(Object.keys(tree).length>fileLimit)throw new PlatformError('The staged tree exceeds the file limit.',413);
  const saved=(await github.rest.git.createTree({...params,base_tree:link.tree,tree:entries})).data;
  const commit=(await github.rest.git.createCommit({...params,message,tree:saved.sha,parents:[link.base]})).data;
  if(!safeHash(commit.sha))throw new PlatformError('GitHub did not return a valid commit.',409);
  const [operation]=await tx.insert(githubOperations).values({project,actor:user,kind:'push',status:'prepared',base:link.base,commit:commit.sha,summary:message}).returning({id:githubOperations.id});
  return operation.id;
}
export async function push(tx:Transaction,user:string,project:string,id:string){
  const context=await linked(tx,user,project,true);
  const {link,github,params}=context;
  const [op]=await tx.select().from(githubOperations).where(and(eq(githubOperations.id,id),eq(githubOperations.project,project),eq(githubOperations.actor,user)));
  if(!op||!op.commit||op.kind!=='push')throw new PlatformError('Prepared commit unavailable.',404);
  if(op.status==='pushed')return {state:'pushed',sha:op.commit};
  if(op.base!==link.base)throw new PlatformError('This commit was prepared against a different base.',409);
  const prepared=await revision(github,params,op.commit);
  const target=await remoteTree(github,params,prepared.tree,true);
  let head=await branchHead(context);
  if(head!==op.base&&head!==op.commit)throw new PlatformError('The remote head changed. No branch update was attempted.',409);
  if(head!==op.commit){
    try{
      await github.rest.git.updateRef({...params,ref:'heads/'+link.branch,sha:op.commit,force:false});
      head=await branchHead(context);
    }catch(error){
      const rejected=error&&typeof error==='object'&&'status' in error&&[403,409,422].includes(Number(error.status));
      try{head=await branchHead(context);}catch{head='';}
      if(head!==op.commit){
        const state=head===op.base&&rejected?'rejected':'unconfirmed';
        await tx.update(githubOperations).set({status:state}).where(eq(githubOperations.id,id));
        return {state,sha:op.commit};
      }
    }
  }
  if(head!==op.commit){
    await tx.update(githubOperations).set({status:'unconfirmed'}).where(eq(githubOperations.id,id));
    return {state:'unconfirmed',sha:op.commit};
  }
  await tx.update(githubLinks).set({base:head,remote:head,tree:prepared.tree,entries:{...target.entries},syncedAt:new Date()}).where(eq(githubLinks.project,project));
  const stages=await tx.select().from(githubStages).where(eq(githubStages.project,project));
  for(const row of stages)if((target.entries[row.path]?.sha??null)===row.sha)
    await tx.delete(githubStages).where(and(eq(githubStages.project,project),eq(githubStages.path,row.path)));
  await tx.update(githubOperations).set({status:'pushed'}).where(eq(githubOperations.id,id));
  await tx.insert(activity).values({project,actor:user,kind:'github.push',subject:head});
  await githubNotice(tx,project,user,'pushed',id);
  return {state:'pushed',sha:head};
}
export async function pullPlan(tx:Transaction,user:string,project:string,branch?:string){
  const context=await linked(tx,user,project);
  const selected=branch??context.link.branch;
  if(!safeBranch(selected))throw new PlatformError('Invalid branch.',400);
  const ref=(await context.github.rest.git.getRef({...context.params,ref:'heads/'+selected})).data.object.sha;
  const head=await revision(context.github,context.params,ref);
  const remote=await remoteTree(context.github,context.params,head.tree,true);
  const local=await currentSource(tx,project,context.link.entries);
  const changes=threeWay(context.link.entries,local.tree,remote.entries);
  const identity=digest(JSON.stringify([context.link.base,selected,head.head,Object.entries(local.tree).sort()]));
  return {context,local,remote,head,selected,changes,identity};
}
export async function applyPull(tx:Transaction,user:string,project:string,input:{
  identity:string;branch?:string;choices:Record<string,{choice:'local'|'remote'|'manual';text?:string}>;pending:string[];
}){
  const access=await projectScope(tx,project,user,'owner');
  if(access.project.archivedAt)throw new PlatformError('Archived projects are read-only.',409);
  const plan=await pullPlan(tx,user,project,input.branch);
  if(plan.identity!==input.identity)throw new PlatformError('Saved source or the branch changed. Refresh the pull preview.',409);
  const {context,local,remote,head,selected}=plan;
  const staged=await tx.select({path:githubStages.path}).from(githubStages).where(eq(githubStages.project,project)).limit(1);
  if(staged.length)throw new PlatformError('Unstage or push the staged batch before pulling.',409);
  const chosen=new Map<string,Buffer|null>();
  const expected:Tree=Object.assign(Object.create(null),local.tree);
  const signal=AbortSignal.timeout(35000);
  for(const item of plan.changes){
    signal.throwIfAborted();
    const choice=Object.hasOwn(input.choices,item.path)?input.choices[item.path]:undefined;
    if(item.conflict&&!choice)throw new PlatformError('Resolve the conflict at '+item.path,409);
    if(choice?.choice==='local')continue;
    if(excludedPath(item.path))throw new PlatformError('Pull would affect an excluded path: '+item.path,409);
    const bytes=choice?.choice==='manual'?Buffer.from(choice.text??''):item.after?await blob(context.github,context.params,item.after.sha):null;
    if(bytes&&(bytes.length>entryLimit||sensitive(item.path,bytes)))throw new PlatformError('Potential credential, blocked workflow or oversized file: '+item.path,409);
    if((bytes?sha(bytes):null)===(local.tree[item.path]?.sha??null))continue;
    if(bytes)expected[item.path]={sha:sha(bytes),mode:item.after?.mode??'100644'};else delete expected[item.path];
    chosen.set(item.path,bytes);
  }
  dimensions(expected);
  if(Object.keys(expected).length>fileLimit)throw new PlatformError('Merged source exceeds the project file limit.',413);
  const writers=await tx.select({user:members.user}).from(members).where(and(eq(members.project,project),ne(members.user,user),ne(members.role,'viewer'))).limit(1);
  if(writers.length&&[...chosen.keys()].some(path=>local.rows.some(row=>row.path===path)))
    throw new PlatformError('This shared project cannot safely replace a live file. Import the remote revision into a separate project or keep the local versions.',409);
  const currentByPath=new Map(local.rows.map(row=>[row.path,row]));
  const checkpoint=chosen.size?await captureLocked(tx,project,user,{name:'Before GitHub pull',description:'Base '+context.link.base,automatic:true}):undefined;
  for(const [path] of chosen){
    const current=currentByPath.get(path);
    if(current)await tx.delete(files).where(and(eq(files.id,current.id),eq(files.project,project),isNull(files.deletedAt)));
  }
  await ensureSourceParents(tx,project,[...chosen].filter(([,data])=>data!==null).map(([path])=>path));
  for(const [path,bytes] of chosen)if(bytes){
    const previous=currentByPath.get(path);
    await putSource(tx,project,path,bytes,input.pending,signal,previous?.lineage??previous?.id);
  }
  await tx.update(githubLinks).set({base:head.head,remote:head.head,branch:selected,tree:head.tree,entries:{...remote.entries},syncedAt:new Date()})
    .where(eq(githubLinks.project,project));
  const [operation]=await tx.insert(githubOperations).values({project,actor:user,kind:'pull',status:'applied',base:context.link.base,commit:head.head,summary:'Applied '+chosen.size+' changes'}).returning({id:githubOperations.id});
  await githubNotice(tx,project,user,'pulled',operation.id);
  await tx.insert(activity).values({project,actor:user,kind:'github.pull',subject:head.head,snapshot:checkpoint?.id});
  return head.head;
}

export async function pullFile(tx:Transaction,user:string,project:string,branch:string,identity:string,path:string){
  const plan=await pullPlan(tx,user,project,branch);
  if(plan.identity!==identity||!plan.changes.some(item=>item.path===path)||excludedPath(path))
    throw new PlatformError('The pull preview is stale or the file is unavailable.',409);
  const {github,params,link}=plan.context;
  const render=(bytes:Buffer|undefined)=>{
    if(!bytes)return '';
    try{const output=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return output.includes('\0')?null:output.slice(0,150000);}
    catch{return null;}
  };
  return {base:render(link.entries[path]?await blob(github,params,link.entries[path].sha):undefined),
    local:render(plan.local.data.get(path)),remote:render(plan.remote.entries[path]?await blob(github,params,plan.remote.entries[path].sha):undefined)};
}

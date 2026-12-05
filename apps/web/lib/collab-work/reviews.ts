import {createHash} from 'node:crypto';
import {and,asc,count,desc,eq,gte,inArray,isNull,lt,sql} from 'drizzle-orm';
import {activity,changeTask,codeReviews,files,members,notifications,PlatformError,projectScope,reviewAssignments,reviewComments,reviewDecisions,reviewFiles,
  reviewThreads,revisionHash,snapshotEntries,snapshotEntryState,snapshotRow,taskRow,tasks,users,type Transaction} from '@codesync/db';
import type {z} from 'zod';
import {sensitivePath} from '../ai/redaction';
import {decoded,lineRange,makeAnchor,resolvedAnchor,stateText} from './anchors';
import {reviewFilter,type ReviewCommand} from './contracts';

const textHash=(value:string)=>createHash('sha256').update(value).digest('hex');
type Captured={path:string;generation:string|null;lineage:string|null;asset:string|null;load:()=>Promise<Buffer|null>};
type Status=typeof codeReviews.$inferSelect.status;
const transitions:Record<Status,Status[]>={
  draft:['open'],open:['in-review','changes-requested','approved','closed'],'in-review':['changes-requested','approved','closed'],
  'changes-requested':['open','in-review','closed'],approved:['closed'],closed:['open'],
};

export async function activePeople(tx:Transaction,project:string,ids:string[]){
  const unique=[...new Set(ids)];
  if(!unique.length)return unique;
  const people=await tx.select({id:members.user}).from(members).innerJoin(users,eq(users.id,members.user))
    .where(and(eq(members.project,project),inArray(members.user,unique),isNull(users.disabledAt)));
  if(people.length!==unique.length)throw new PlatformError('Select active project members only.',409);
  return unique;
}
async function eligibleReviewers(tx:Transaction,project:string,ids:string[]){
  const people=await activePeople(tx,project,ids);
  if(!people.length)return people;
  const rows=await tx.select({id:members.user}).from(members).where(and(eq(members.project,project),inArray(members.user,people),inArray(members.role,['owner','editor'])));
  if(rows.length!==people.length)throw new PlatformError('Assign active project editors or owners as reviewers.',409);
  return people;
}
async function reviewRow(tx:Transaction,project:string,id:string){
  const [row]=await tx.select().from(codeReviews).where(and(eq(codeReviews.project,project),eq(codeReviews.id,id)));
  if(!row)throw new PlatformError('Review unavailable.',404);
  return row;
}
async function getThread(tx:Transaction,review:string,id:string){
  const [thread]=await tx.select().from(reviewThreads).where(and(eq(reviewThreads.id,id),eq(reviewThreads.review,review)));
  if(!thread)throw new PlatformError('Review discussion unavailable.',404);
  return thread;
}
async function savedFiles(tx:Transaction,project:string,snapshot?:string):Promise<Captured[]>{
  if(snapshot){
    await snapshotRow(tx,project,snapshot);
    const entries=await tx.select().from(snapshotEntries).where(and(eq(snapshotEntries.snapshot,snapshot),eq(snapshotEntries.kind,'file'))).orderBy(asc(snapshotEntries.path)).limit(150);
    return entries.map(entry=>({path:entry.path,generation:null,lineage:entry.original,asset:entry.asset,load:()=>snapshotEntryState(tx,project,entry)}));
  }
  const list=await tx.select({id:files.id,path:files.path,lineage:files.lineage,asset:files.asset}).from(files)
    .where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path)).limit(150);
  return list.map(row=>({generation:row.id,path:row.path,lineage:row.lineage??row.id,asset:row.asset,load:async()=>{
    const [entry]=await tx.select({state:files.state}).from(files).where(and(eq(files.id,row.id),eq(files.project,project),isNull(files.deletedAt)));
    if(!entry)throw new PlatformError('A file changed during review capture.',409);
    return entry.state;
  }}));
}
const hashSource=(asset:string|null,state:Buffer|null)=>asset?'asset:'+asset:'text:'+revisionHash(state);

async function captureReview(tx:Transaction,project:string,op:Extract<ReviewCommand,{type:'create'}>){
  if(op.target&&(!op.base||op.target===op.base||op.files.length))throw new PlatformError('Choose two different snapshots or select current files.');
  if(!op.target&&!op.files.length)throw new PlatformError('Select at least one current file.');
  const current=(await savedFiles(tx,project,op.target)).filter(row=>!sensitivePath(row.path));
  const base=op.base?(await savedFiles(tx,project,op.base)).filter(row=>!sensitivePath(row.path)):[];
  const pairs:{current?:Captured;base?:Captured;start?:number;end?:number;expected?:string}[]=[];
  if(op.target){
    const used=new Set<Captured>();
    for(const file of current){
      const match=base.find(row=>!used.has(row)&&row.lineage===file.lineage&&row.path===file.path)
        ??base.find(row=>!used.has(row)&&file.lineage&&row.lineage===file.lineage)
        ??base.find(row=>!used.has(row)&&row.path===file.path);
      if(match)used.add(match);
      pairs.push({current:file,base:match});
    }
    for(const file of base.filter(file=>!used.has(file)))pairs.push({base:file});
    if(pairs.length>24)throw new PlatformError('Snapshot comparisons support up to 24 file pairs. Use selected current files for a narrower review.',413);
  }else{
    if(new Set(op.files.map(row=>row.file)).size!==op.files.length)throw new PlatformError('Select each file once.');
    for(const requested of op.files){
      const file=current.find(item=>item.generation===requested.file);
      if(!file)throw new PlatformError('One or more selected files are unavailable.',404);
      const match=base.find(item=>item.path===file.path&&item.lineage===file.lineage)
        ??base.find(item=>file.lineage&&item.lineage===file.lineage)??base.find(item=>item.path===file.path);
      pairs.push({current:file,base:match,start:requested.start,end:requested.end,expected:requested.expected});
    }
  }
  if(!pairs.length)throw new PlatformError('The selected revisions contain no files.',409);
  let bytes=0;
  const result=[];
  for(const pair of pairs){
    const current=pair.current,base=pair.base;
    const state=current&&!current.asset?await current.load():null;
    const baseState=base&&!base.asset?await base.load():null;
    bytes+=(state?.byteLength??0)+(baseState?.byteLength??0);
    if(bytes>2*1024*1024)throw new PlatformError('Review copies are limited to 2 MiB combined. Select fewer files.',413);
    if(pair.start||pair.end||pair.expected!==undefined){
      const text=stateText(state);
      const range=pair.start?lineRange(text,pair.start,pair.end??pair.start):null;
      if(!current||current.asset||!range)throw new PlatformError('Choose a valid nonempty line range.');
      if(pair.expected!==undefined&&text.slice(range.start,range.end)!==pair.expected)throw new PlatformError('The selected editor lines differ from the server-saved file. Wait for sync and capture the selection again.',409);
    }
    const selected=current??base!;
    result.push({file:current?.generation,lineage:selected.lineage,path:selected.path,basePath:base?.path,baseState,state,
      exists:Boolean(current),baseExists:Boolean(base),binary:Boolean(current?.asset),baseBinary:Boolean(base?.asset),
      hash:current?hashSource(current.asset,state):'removed',baseHash:base?hashSource(base.asset,baseState):null,startLine:pair.start,endLine:pair.end??pair.start});
  }
  return result;
}

async function reviewEvent(tx:Transaction,info:{project:string;review:string;actor:string;title:string;event:string;thread?:string;body?:string;recipients?:string[];task?:string|null}){
  const {project,review,actor,title,event,thread,body,task}=info;
  const [entry]=await tx.insert(activity).values({project,actor,kind:'review.'+event,subject:title,review,task}).returning({id:activity.id});
  const audience=new Set(info.recipients??[]);
  if(body){
    const usernames=[...new Set([...body.matchAll(/(?:^|[^a-z0-9_])@([a-z][a-z0-9_]{2,23})\b/gi)].map(match=>match[1].toLowerCase()))].slice(0,15);
    if(usernames.length){
      const people=await tx.select({id:users.id}).from(members).innerJoin(users,eq(users.id,members.user))
        .where(and(eq(members.project,project),inArray(users.username,usernames),isNull(users.disabledAt)));
      for(const person of people)if(person.id!==actor){
        audience.delete(person.id);
        const key='review-mention:'+entry.id;
        await tx.execute(sql`select codesync_notify(${person.id},${key},'mention','review.mention',${project}::uuid,null,null)`);
        await tx.update(notifications).set({review,discussion:thread}).where(and(eq(notifications.recipient,person.id),eq(notifications.key,key)));
      }
    }
  }
  if(!audience.size)return;
  const confirmed=await tx.select({id:members.user}).from(members).where(and(eq(members.project,project),inArray(members.user,[...audience])));
  for(const {id} of confirmed)if(id!==actor){
    const key='review:'+entry.id;
    await tx.execute(sql`select codesync_notify(${id},${key},'project',${'review.'+event},${project}::uuid,null,null)`);
    await tx.update(notifications).set({review,discussion:thread}).where(and(eq(notifications.recipient,id),eq(notifications.key,key)));
  }
}

export async function writeReview(tx:Transaction,project:string,user:string,op:ReviewCommand){
  const scope=await projectScope(tx,project,user,'write');
  if(op.type==='create'){
    const [n]=await tx.select({total:count()}).from(codeReviews).where(eq(codeReviews.project,project));
    if(n.total>=50)throw new PlatformError('The project has reached its 50-review history limit.',413);
    const captured=await captureReview(tx,project,op);
    const [capacity]=await tx.select({bytes:sql<number>`coalesce(sum(coalesce(octet_length(${reviewFiles.state}),0)+coalesce(octet_length(${reviewFiles.baseState}),0)),0)::int`})
      .from(reviewFiles).innerJoin(codeReviews,eq(codeReviews.id,reviewFiles.review)).where(eq(codeReviews.project,project));
    const capturedBytes=captured.reduce((total,row)=>total+(row.state?.byteLength??0)+(row.baseState?.byteLength??0),0);
    if(capacity.bytes+capturedBytes>24*1024*1024)throw new PlatformError('This project reached its 24 MiB immutable review storage limit.',413);
    const people=await eligibleReviewers(tx,project,op.reviewers.filter(person=>person!==user));
    const revision=textHash(JSON.stringify(captured.map(row=>[row.path,row.hash,row.basePath,row.baseHash,row.startLine,row.endLine])));
    const [review]=await tx.insert(codeReviews).values({project,author:user,title:op.title,description:op.description,baseSnapshot:op.base,targetSnapshot:op.target,revision}).returning();
    await tx.insert(reviewFiles).values(captured.map(row=>({...row,review:review.id})));
    if(people.length)await tx.insert(reviewAssignments).values(people.map(person=>({review:review.id,user:person})));
    return {id:review.id};
  }
  const row=await reviewRow(tx,project,op.review);
  if(row.archivedAt)throw new PlatformError('Archived reviews are read-only.',409);
  const assignments=await tx.select({user:reviewAssignments.user}).from(reviewAssignments).where(eq(reviewAssignments.review,row.id));
  const reviewers=assignments.map(item=>item.user);
  const manager=row.author===user||scope.role==='owner';
  const reviewer=reviewers.includes(user)&&row.author!==user;
  let event:string=op.type,thread:string|undefined,body:string|undefined,recipients=[row.author,...reviewers],task=row.task;
  if(op.type==='assign'){
    if(!manager||row.status==='closed'||row.status==='approved')throw new PlatformError('Review assignments cannot be changed.',403);
    const people=await eligibleReviewers(tx,project,op.reviewers.filter(person=>person!==row.author));
    const removed=reviewers.filter(person=>!people.includes(person));
    const added=people.filter(person=>!reviewers.includes(person));
    if(removed.length)await tx.delete(reviewAssignments).where(and(eq(reviewAssignments.review,row.id),inArray(reviewAssignments.user,removed)));
    if(added.length)await tx.insert(reviewAssignments).values(added.map(person=>({review:row.id,user:person})));
    recipients=row.status==='draft'?[]:added;
    if(!removed.length&&!added.length)return {id:row.id};
  }else if(op.type==='status'){
    if(row.status===op.status)return {id:row.id};
    const reviewDecision=['in-review','changes-requested','approved'].includes(op.status);
    if(!transitions[row.status].includes(op.status)||!(reviewDecision?reviewer:manager))throw new PlatformError('This review transition is unavailable.',403);
    if(op.status==='open'){
      if(!reviewers.length)throw new PlatformError('Assign at least one reviewer before submitting.',409);
      await eligibleReviewers(tx,project,reviewers);
    }
    await tx.update(codeReviews).set({status:op.status}).where(eq(codeReviews.id,row.id));
    await tx.insert(reviewDecisions).values({review:row.id,actor:user,status:op.status,revision:row.revision});
    event=op.status;
  }else if(op.type==='archive'){
    if(!manager||!['approved','closed'].includes(row.status))throw new PlatformError('Only completed reviews can be archived.',409);
    await tx.update(codeReviews).set({archivedAt:new Date()}).where(eq(codeReviews.id,row.id));
  }else{
    if(row.status==='closed'||(row.status==='draft'&&!manager))throw new PlatformError('Open this review before discussing changes.',409);
    if(op.type==='thread'){
      const [n]=await tx.select({total:count()}).from(reviewThreads).where(eq(reviewThreads.review,row.id));
      if(n.total>=100)throw new PlatformError('This review has reached its discussion limit.',413);
      let anchor;
      if(op.file){
        const [file]=await tx.select().from(reviewFiles).where(and(eq(reviewFiles.review,row.id),eq(reviewFiles.id,op.file)));
        if(!file||!file.exists||file.binary||!op.start)throw new PlatformError('Select a text file and valid line range.');
        const doc=decoded(file.state);
        try{
          const y=doc.getText('content');
          const range=lineRange(y.toString(),op.start,op.end??op.start);
          if(!range||range.end-range.start>8000)throw new PlatformError('Select a nonempty code range up to 8,000 characters.');
          anchor=makeAnchor(y,range.start,range.end);
        }finally{doc.destroy();}
      }else if(op.start||op.end||op.replacement!==undefined)throw new PlatformError('Source discussions require a reviewed file.');
      if(op.replacement!==undefined&&(!anchor||op.replacement===anchor.quote))throw new PlatformError('Provide a different replacement for this range.');
      const [created]=await tx.insert(reviewThreads).values({review:row.id,author:user,file:op.file,startLine:op.start,endLine:op.end??op.start,
        startAnchor:anchor?.start,endAnchor:anchor?.end,quote:anchor?.quote,replacement:op.replacement,suggestion:op.replacement===undefined?undefined:'pending'}).returning();
      thread=created.id;body=op.body;
      await tx.insert(reviewComments).values({thread,actor:user,body});
      event=op.replacement===undefined?'comment':'suggestion';
    }else if(op.type==='comment'){
      const [comment]=await tx.select({comment:reviewComments}).from(reviewComments)
        .innerJoin(reviewThreads,and(eq(reviewThreads.id,reviewComments.thread),eq(reviewThreads.review,row.id)))
        .where(and(eq(reviewComments.id,op.comment),eq(reviewComments.actor,user),isNull(reviewComments.deletedAt)));
      if(!comment||!op.body&&!op.remove)throw new PlatformError('Owned comment unavailable.',404);
      thread=comment.comment.thread;
      await tx.update(reviewComments).set(op.remove?{body:'',deletedAt:new Date()}:{body:op.body,editedAt:new Date()}).where(eq(reviewComments.id,op.comment));
      recipients=[];
      event=op.remove?'comment-deleted':'comment-edited';
    }else if(op.type==='task'){
      const discussion=op.thread?await getThread(tx,row.id,op.thread):undefined;
      if(!op.task&&!op.title)throw new PlatformError('Choose an existing task or enter a title.');
      if(op.task){const linked=await taskRow(tx,project,op.task);if(linked.deletedAt)throw new PlatformError('Task unavailable.',404);task=linked.id;}
      else{
        const [file]=discussion?.file?await tx.select().from(reviewFiles).where(eq(reviewFiles.id,discussion.file)):[];
        const [live]=file?.file?await tx.select({id:files.id}).from(files).where(and(eq(files.project,project),eq(files.id,file.file),isNull(files.deletedAt))):[];
        task=(await changeTask(tx,project,user,{type:'create',fields:{title:op.title!,description:'Created from code review '+row.title,priority:'Medium',deadline:null,category:'Code review',labels:[],assignees:[]},
          reference:live?.id,startLine:live?discussion?.startLine??undefined:undefined,endLine:live?discussion?.endLine??undefined:undefined})).id;
      }
      if(discussion){thread=discussion.id;await tx.update(reviewThreads).set({task}).where(eq(reviewThreads.id,thread));}
      else await tx.update(codeReviews).set({task}).where(eq(codeReviews.id,row.id));
      recipients=[];
    }else{
      const discussion=await getThread(tx,row.id,op.thread);
      thread=discussion.id;
      if(op.type==='reply'){
        const [n]=await tx.select({total:count()}).from(reviewComments).where(eq(reviewComments.thread,thread));
        if(n.total>=40)throw new PlatformError('This discussion has reached its reply limit.',413);
        body=op.body;
        await tx.insert(reviewComments).values({thread,actor:user,body});
        recipients.push(discussion.author);
      }else if(op.type==='resolve'){
        if(!manager&&!reviewer&&discussion.author!==user)throw new PlatformError('Only reviewers, the author or the owner can change resolution.',403);
        if(Boolean(discussion.resolvedAt)===op.resolved)return {id:row.id,thread};
        await tx.update(reviewThreads).set({resolvedAt:op.resolved?new Date():null}).where(eq(reviewThreads.id,thread));
        event=op.resolved?'resolved':'reopened';
      }else{
        if(discussion.suggestion!=='pending')throw new PlatformError('This suggestion is no longer pending.',409);
        if(op.type==='prepare-suggestion'){
          if(discussion.applyBy&&discussion.applyBy!==user&&discussion.applyUntil&&discussion.applyUntil>new Date())
            throw new PlatformError('Another editor is verifying this suggestion.',409);
          const [reviewed]=discussion.file?await tx.select({file:reviewFiles.file}).from(reviewFiles).where(eq(reviewFiles.id,discussion.file)):[];
          const [live]=reviewed?.file?await tx.select({state:files.state}).from(files)
            .where(and(eq(files.id,reviewed.file),eq(files.project,project),isNull(files.deletedAt),isNull(files.asset))):[];
          if(!live||!discussion.startAnchor||!discussion.endAnchor||discussion.quote===null||discussion.replacement===null)
            throw new PlatformError('The original document generation or range is unavailable.',409);
          const doc=decoded(live.state);
          try{
            const y=doc.getText('content');
            const range=resolvedAnchor(y,{start:discussion.startAnchor,end:discussion.endAnchor,quote:discussion.quote});
            if(!range)throw new PlatformError('The saved suggestion range is stale or detached.',409);
            const source=y.toString();
            const expected=textHash(source.slice(0,range.start)+discussion.replacement+source.slice(range.end));
            await tx.update(reviewThreads).set({applyBy:user,applyHash:expected,applyOffset:range.start,applyUntil:new Date(Date.now()+600000)}).where(eq(reviewThreads.id,thread));
            return {id:row.id,thread,expected,offset:range.start};
          }finally{doc.destroy();}
        }
        if(op.status==='applied'){
          if(discussion.applyBy!==user||!discussion.applyUntil||discussion.applyUntil<new Date()||discussion.applyHash!==op.expected||discussion.applyOffset!==op.offset)
            throw new PlatformError('Prepare a matching live replacement before verifying it.',409);
          const [reviewed]=discussion.file?await tx.select().from(reviewFiles).where(eq(reviewFiles.id,discussion.file)):[];
          const [live]=reviewed?.file?await tx.select({state:files.state}).from(files)
            .where(and(eq(files.id,reviewed.file),eq(files.project,project),isNull(files.deletedAt),isNull(files.asset))):[];
          const text=live?stateText(live.state):undefined;
          if(text===undefined||op.offset===undefined||!op.expected||textHash(text)!==op.expected||
              text.slice(op.offset,op.offset+(discussion.replacement?.length??0))!==discussion.replacement)
            throw new PlatformError('The suggested edit has not synced to this saved document. Recheck after sync.',409);
        }
        await tx.update(reviewThreads).set({suggestion:op.status,applyBy:null,applyHash:null,applyOffset:null,applyUntil:null}).where(eq(reviewThreads.id,thread));
        event='suggestion-'+op.status;
      }
    }
  }
  await tx.update(codeReviews).set({updatedAt:new Date()}).where(eq(codeReviews.id,row.id));
  if(row.status==='draft'&&event!=='open')return {id:row.id,thread,task};
  await reviewEvent(tx,{project,review:row.id,actor:user,title:row.title,event,thread,body,recipients,task});
  return {id:row.id,thread,task};
}

export async function listReviews(tx:Transaction,project:string,user:string,filter:z.infer<typeof reviewFilter>){
  const scope=await projectScope(tx,project,user,'read');
  const rows=await tx.select({row:codeReviews,author:users.name}).from(codeReviews).innerJoin(users,eq(users.id,codeReviews.author))
    .where(and(eq(codeReviews.project,project),sql`(${codeReviews.status}<>'draft' or ${codeReviews.author}=${user} or ${scope.role}='owner')`,
      filter.archived?sql`${codeReviews.archivedAt} is not null`:isNull(codeReviews.archivedAt),
      filter.mine?eq(codeReviews.author,user):undefined,filter.status?eq(codeReviews.status,filter.status):undefined,
      filter.search?sql`strpos(lower(${codeReviews.title} || ' ' || ${codeReviews.description}),lower(${filter.search}))>0`:undefined,
      filter.reviewer?sql`exists(select 1 from review_assignments a where a.review=${codeReviews.id} and a."user"=${filter.reviewer})`:undefined,
      filter.from?gte(codeReviews.createdAt,new Date(filter.from+'T00:00:00Z')):undefined,
      filter.to?lt(codeReviews.createdAt,new Date(new Date(filter.to+'T00:00:00Z').getTime()+86400000)):undefined))
    .orderBy(desc(codeReviews.updatedAt),desc(codeReviews.id)).limit(16).offset((filter.page-1)*15);
  const [team,documents,snapshots]=await Promise.all([
    tx.select({id:users.id,name:users.name,role:members.role}).from(members).innerJoin(users,eq(users.id,members.user))
      .where(and(eq(members.project,project),isNull(users.disabledAt))).orderBy(asc(users.name)),
    tx.select({id:files.id,path:files.path}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path)),
    tx.execute<{id:string;name:string}>(sql`select id,name from project_snapshots where project=${project} order by created_at desc limit 30`).then(r=>r.rows),
  ]);
  return {rows:rows.slice(0,15),more:rows.length>15,team,documents:documents.filter(item=>!sensitivePath(item.path)),snapshots,user,role:scope.role,writable:scope.role!=='viewer'&&!scope.project.archivedAt};
}

export async function readReview(tx:Transaction,project:string,user:string,id:string){
  const scope=await projectScope(tx,project,user,'read');
  const review=await reviewRow(tx,project,id);
  if(review.status==='draft'&&review.author!==user&&scope.role!=='owner')throw new PlatformError('Review unavailable.',404);
  const [author,assignments,items,threads,comments,history,linkedTasks,staleFiles]=await Promise.all([
    tx.select({name:users.name}).from(users).where(eq(users.id,review.author)),
    tx.select({id:users.id,name:users.name}).from(reviewAssignments).innerJoin(users,eq(users.id,reviewAssignments.user)).where(eq(reviewAssignments.review,id)),
    tx.select({id:reviewFiles.id,file:reviewFiles.file,path:reviewFiles.path,basePath:reviewFiles.basePath,exists:reviewFiles.exists,baseExists:reviewFiles.baseExists,
      binary:reviewFiles.binary,baseBinary:reviewFiles.baseBinary,startLine:reviewFiles.startLine,endLine:reviewFiles.endLine,hash:reviewFiles.hash,baseHash:reviewFiles.baseHash})
      .from(reviewFiles).where(eq(reviewFiles.review,id)).orderBy(asc(reviewFiles.path)),
    tx.select().from(reviewThreads).where(eq(reviewThreads.review,id)).orderBy(asc(reviewThreads.createdAt)).limit(100),
    tx.select({row:reviewComments,name:users.name}).from(reviewComments).innerJoin(reviewThreads,and(eq(reviewThreads.id,reviewComments.thread),eq(reviewThreads.review,id)))
      .innerJoin(users,eq(users.id,reviewComments.actor)).orderBy(asc(reviewComments.createdAt),asc(reviewComments.id)).limit(1000),
    tx.select({row:reviewDecisions,name:users.name}).from(reviewDecisions).innerJoin(users,eq(users.id,reviewDecisions.actor)).where(eq(reviewDecisions.review,id)).orderBy(desc(reviewDecisions.createdAt)).limit(100),
    tx.select({id:tasks.id,title:tasks.title,status:tasks.status}).from(tasks).where(and(eq(tasks.project,project),isNull(tasks.deletedAt))).orderBy(asc(tasks.title)).limit(400),
    review.targetSnapshot?[]:tx.select({id:reviewFiles.id}).from(reviewFiles).leftJoin(files,and(eq(files.id,reviewFiles.file),eq(files.project,project),isNull(files.deletedAt)))
      .where(and(eq(reviewFiles.review,id),sql`(${files.id} is null or ${files.path}<>${reviewFiles.path} or ${files.state} is distinct from ${reviewFiles.state} or (${files.asset} is not null)<>${reviewFiles.binary} or (${files.asset} is not null and 'asset:'||${files.asset}::text<>${reviewFiles.hash}))`)).limit(24),
  ]);
  return {review,staleFiles:staleFiles.map(item=>item.id),author:author[0]?.name,assignments,items,threads,comments,history,linkedTasks,user,role:scope.role,writable:scope.role!=='viewer'&&!scope.project.archivedAt&&!review.archivedAt};
}

export async function compareReviewFile(tx:Transaction,project:string,user:string,id:string,item:string){
  const scope=await projectScope(tx,project,user,'read');
  const review=await reviewRow(tx,project,id);
  if(review.status==='draft'&&review.author!==user&&scope.role!=='owner')throw new PlatformError('Review unavailable.',404);
  const [file]=await tx.select().from(reviewFiles).where(and(eq(reviewFiles.review,id),eq(reviewFiles.id,item)));
  if(!file)throw new PlatformError('Reviewed file unavailable.',404);
  const [live]=file.file?await tx.select({id:files.id,path:files.path,state:files.state,asset:files.asset,updated:files.updatedAt})
    .from(files).where(and(eq(files.project,project),eq(files.id,file.file),isNull(files.deletedAt))):[];
  const liveHash=live?hashSource(live.asset,live.state):null;
  return {path:file.path,basePath:file.basePath,baseExists:file.baseExists,exists:file.exists,binary:file.binary,baseBinary:file.baseBinary,
    original:file.baseBinary?'':stateText(file.baseState),reviewed:file.binary?'':stateText(file.state),
    current:live&&!live.asset?stateText(live.state):'',live:live?{id:live.id,path:live.path,binary:Boolean(live.asset),updated:live.updated,hash:liveHash}:null,
    outdated:!review.targetSnapshot&&(liveHash!==file.hash||live?.path!==file.path),revision:file.hash};
}

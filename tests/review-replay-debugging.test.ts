import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {and,eq} from 'drizzle-orm';
import {afterAll,afterEach,beforeAll,expect,test,vi} from 'vitest';
import WebSocket from 'ws';
import * as Y from 'yjs';
import * as schema from '@codesync/db/schema';
import type {database,Transaction} from '@codesync/db';

const fixture=vi.hoisted(()=>({actor:'owner-review',db:()=>{throw new Error('Fixture unavailable');}} as {actor:string;db:()=>unknown}));
vi.mock('@codesync/db',async load=>({...await load<typeof import('@codesync/db')>(),database:()=>fixture.db()}));
vi.mock('../apps/web/lib/session',()=>({session:async()=>({id:fixture.actor})}));

import {compareReplay,changeDebug,changeReview,loadDebug,loadDebugSession,loadEditorMarks,loadReplay,loadReplayFrame,loadReview,loadReviewFile,loadReviews} from '../apps/web/lib/collab-work/actions';
import {lineRange,makeAnchor,resolvedAnchor,stateText} from '../apps/web/lib/collab-work/anchors';
import {loadContributions,loadTask} from '../apps/web/lib/project-work';
import {createSnapshot,maintainPlatform,noticeDestination,recordReplay} from '@codesync/db';
import {eventsServer} from '../apps/realtime/src/events';

const pg=new PGlite();
const db=drizzle(pg,{schema});
fixture.db=()=>db;
const owner='owner-review',reviewer='editor-review',viewer='viewer-review',outsider='outside-review',uninvited='editor-uninvited';
const project=crypto.randomUUID(),foreign=crypto.randomUUID(),file=crypto.randomUUID(),otherFile=crypto.randomUUID(),task=crypto.randomUUID();
const text='/* Example */\nconst a = 1;\nconsole.log(a);';
const as=(actor:string)=>{fixture.actor=actor;};
function encode(value:string){
  const doc=new Y.Doc();
  try{doc.getText('content').insert(0,value);return Buffer.from(Y.encodeStateAsUpdate(doc));}finally{doc.destroy();}
}
const original=encode(text);
const tx=<T,>(work:(transaction:Transaction)=>Promise<T>)=>db.transaction(transaction=>work(transaction as unknown as Transaction));
async function review(input:unknown){
  const result=await changeReview(project,input);
  if(!result.data)throw new Error(result.error);
  return result.data;
}
async function debug(input:unknown){
  const result=await changeDebug(project,input);
  if(!result.data)throw new Error(result.error);
  return result.data;
}
async function draft(){
  as(owner);
  const result=await review({type:'create',title:'Check greeting',description:'Assess the printed value.',
    files:[{file,start:2,end:2}],reviewers:[reviewer]});
  const detail=(await loadReview(project,result.id)).data!;
  return {id:result.id,item:detail.items[0].id,revision:detail.review.revision};
}
beforeAll(async()=>{
  const dir=new URL('../packages/db/drizzle/',import.meta.url);
  for(const name of (await readdir(dir)).filter(item=>item.endsWith('.sql')).sort())await pg.exec(await readFile(new URL(name,dir),'utf8'));
  await db.insert(schema.users).values([{id:owner,name:'Owner',username:'owner'},{id:reviewer,name:'Reviewer',username:'reviewer'},
    {id:viewer,name:'Viewer'},{id:outsider,name:'Outsider'},{id:uninvited,name:'Uninvited editor'}]);
  await db.insert(schema.projects).values([{id:project,name:'Review project',description:''},{id:foreign,name:'Other project',description:''}]);
  await db.insert(schema.members).values([{project,user:owner,role:'owner'},{project,user:reviewer,role:'editor'},{project,user:viewer,role:'viewer'},
    {project,user:uninvited,role:'editor'},{project:foreign,user:outsider,role:'owner'}]);
  await db.insert(schema.files).values([{id:file,project,path:'src/main.js',state:original},{id:otherFile,project:foreign,path:'private.js',state:encode('other source')}]);
  await db.insert(schema.tasks).values({id:task,project,title:'Test the change'});
},20000);
afterEach(()=>vi.unstubAllEnvs());
afterAll(()=>pg.close());

test('Yjs anchors follow earlier edits and detach when selected source changes',()=>{
  const doc=new Y.Doc();
  const content=doc.getText('content');
  content.insert(0,text);
  const range=lineRange(content.toString(),2,2)!;
  const anchor=makeAnchor(content,range.start,range.end);
  content.insert(0,'// Header\n');
  expect(resolvedAnchor(content,anchor)).toEqual({start:range.start+10,end:range.end+10});
  const shifted=resolvedAnchor(content,anchor)!;
  content.delete(shifted.start,5);
  expect(resolvedAnchor(content,anchor)).toBeNull();
  const unrelated=new Y.Doc();
  unrelated.getText('content').insert(0,text);
  expect(resolvedAnchor(unrelated.getText('content'),anchor)).toBeNull();
  doc.destroy();unrelated.destroy();
});

test('review capture and approvals stay tied to one immutable revision',async()=>{
  const recorded=await draft();
  as(reviewer);
  expect(await loadReview(project,recorded.id)).toHaveProperty('error');
  as(owner);
  await review({type:'status',review:recorded.id,status:'open'});
  expect(await changeReview(project,{type:'status',review:recorded.id,status:'approved'})).toHaveProperty('error');
  as(reviewer);
  await review({type:'status',review:recorded.id,status:'in-review'});
  await review({type:'status',review:recorded.id,status:'approved'});
  const changed=encode('/* New revision */\nconst a = 2;');
  await db.update(schema.files).set({state:changed}).where(eq(schema.files.id,file));
  try{
    const comparison=(await loadReviewFile(project,recorded.id,recorded.item)).data!;
    expect(comparison.reviewed).toBe(text);
    expect(comparison.current).toContain('a = 2');
    expect(comparison.outdated).toBe(true);
    const view=(await loadReview(project,recorded.id)).data!;
    expect(view.review.status).toBe('approved');
    expect(view.history.find(event=>event.row.status==='approved')?.row.revision).toBe(recorded.revision);
  }finally{await db.update(schema.files).set({state:original}).where(eq(schema.files.id,file));}
  as(owner);
  await review({type:'status',review:recorded.id,status:'closed'});
  await review({type:'archive',review:recorded.id});
  expect((await loadReviews(project,{archived:true})).data?.rows.map(row=>row.row.id)).toContain(recorded.id);
});

test('review assignments, cross-project scope, and lifecycle authorization reject invalid changes',async()=>{
  as(owner);
  expect(await changeReview(project,{type:'create',title:'Invalid reviewer',description:'',files:[{file}],reviewers:[viewer]})).toHaveProperty('error');
  expect(await changeReview(project,{type:'create',title:'Foreign file',description:'',files:[{file:otherFile}],reviewers:[reviewer]})).toHaveProperty('error');
  expect(await changeReview(project,{type:'create',title:'Unsynced editor selection',description:'',files:[{file,start:2,end:2,expected:'Unsynced text'}],reviewers:[reviewer]})).toMatchObject({error:expect.stringContaining('differ')});
  const recorded=await draft();
  await review({type:'status',review:recorded.id,status:'open'});
  as(uninvited);
  expect(await changeReview(project,{type:'status',review:recorded.id,status:'changes-requested'})).toHaveProperty('error');
  as(viewer);
  expect((await loadReview(project,recorded.id)).data?.review.id).toBe(recorded.id);
  expect(await changeReview(project,{type:'thread',review:recorded.id,body:'Cannot write'})).toHaveProperty('error');
  as(outsider);
  expect(await loadReview(project,recorded.id)).toHaveProperty('error');
  expect(await loadReviewFile(foreign,recorded.id,recorded.item)).toHaveProperty('error');
  await db.update(schema.projects).set({archivedAt:new Date()}).where(eq(schema.projects.id,project));
  try{as(owner);expect(await changeReview(project,{type:'status',review:recorded.id,status:'closed'})).toHaveProperty('error');}
  finally{await db.update(schema.projects).set({archivedAt:null}).where(eq(schema.projects.id,project));}
});

test('inline discussion replies, ownership, task links, and saved suggestion verification use project scope',async()=>{
  const recorded=await draft();
  await review({type:'status',review:recorded.id,status:'open'});
  as(reviewer);
  const item=await review({type:'thread',review:recorded.id,file:recorded.item,start:2,end:2,body:'@owner <script>inert</script>',replacement:'const a = 3;'});
  const thread=item.thread!;
  const detail=(await loadReview(project,recorded.id)).data!;
  const initial=detail.comments.find(comment=>comment.row.thread===thread)!.row;
  expect(initial.body).toContain('<script>');
  expect(detail.threads.find(item=>item.id===thread)?.quote).toBe('const a = 1;');
  const marks=(await loadEditorMarks(project,file)).data!;
  expect(marks.reviews).toEqual(expect.arrayContaining([expect.objectContaining({id:thread,review:recorded.id})]));
  as(owner);
  expect(await changeReview(project,{type:'comment',review:recorded.id,comment:initial.id,body:'Cannot edit'})).toHaveProperty('error');
  await review({type:'reply',review:recorded.id,thread,body:'Thanks for the suggestion.'});
  await review({type:'task',review:recorded.id,thread,task});
  expect((await loadTask(project,task)).data?.relatedReviews).toContainEqual({id:recorded.id,title:'Check greeting',thread});
  const replacement=text.replace('const a = 1;','const a = 3;');
  const expected=createHash('sha256').update(replacement).digest('hex');
  const confirmation={type:'suggestion',review:recorded.id,thread,status:'applied',offset:text.indexOf('const'),expected};
  expect(await changeReview(project,confirmation)).toHaveProperty('error');
  as(viewer);
  expect(await changeReview(project,confirmation)).toHaveProperty('error');
  as(owner);
  const prepared=await review({type:'prepare-suggestion',review:recorded.id,thread});
  expect(prepared).toMatchObject({expected,offset:text.indexOf('const')});
  await db.update(schema.files).set({state:encode(replacement)}).where(eq(schema.files.id,file));
  try{await review(confirmation);}finally{await db.update(schema.files).set({state:original}).where(eq(schema.files.id,file));}
  await review({type:'resolve',review:recorded.id,thread,resolved:true});
  expect((await loadEditorMarks(project,file)).data?.reviews.some(mark=>mark.id===thread)).toBe(false);
  await review({type:'resolve',review:recorded.id,thread,resolved:false});
  const [notice]=await db.select().from(schema.notifications).where(and(eq(schema.notifications.review,recorded.id),eq(schema.notifications.recipient,owner),eq(schema.notifications.event,'review.mention')));
  expect(await tx(t=>noticeDestination(t,owner,notice.id))).toBe('/projects/'+project+'/reviews?review='+recorded.id+'&thread='+thread);
  await expect(tx(t=>noticeDestination(t,viewer,notice.id))).rejects.toThrow();
});

test('snapshot comparison captures both recorded versions and recognizes renamed files',async()=>{
  as(owner);
  const first=await tx(t=>createSnapshot(t,project,owner,'Before move',''));
  await db.update(schema.files).set({path:'src/renamed.js',state:encode('renamed version')}).where(eq(schema.files.id,file));
  const second=await tx(t=>createSnapshot(t,project,owner,'After move',''));
  await db.update(schema.files).set({path:'src/main.js',state:original}).where(eq(schema.files.id,file));
  const recorded=await review({type:'create',title:'Compare checkpoints',description:'',base:first.id,target:second.id,reviewers:[reviewer]});
  const detail=(await loadReview(project,recorded.id)).data!;
  expect(detail.items).toHaveLength(1);
  const result=(await loadReviewFile(project,recorded.id,detail.items[0].id)).data!;
  expect(result).toMatchObject({path:'src/renamed.js',basePath:'src/main.js',original:text,reviewed:'renamed version',live:null});
});

test('recorded replay deduplicates and combines available snapshots with accurate file states',async()=>{
  const first=new Date(Date.now()-600000);
  const state={project,id:file,lineage:null,path:'src/main.js',state:original};
  await tx(t=>recordReplay(t,state,first));
  await tx(t=>recordReplay(t,state,new Date(first.getTime()+150000)));
  await tx(t=>recordReplay(t,{...state,state:encode('second recorded state')},new Date(first.getTime()+300000)));
  const saved=await db.select().from(schema.replayCheckpoints).where(eq(schema.replayCheckpoints.project,project));
  expect(saved).toHaveLength(2);
  as(viewer);
  const timeline=(await loadReplay(project,{lineage:file})).data!;
  expect(timeline.frames.filter(item=>item.kind==='recorded')).toHaveLength(2);
  expect(timeline.frames.some(item=>item.kind==='snapshot')).toBe(true);
  const record=timeline.frames.find(item=>item.kind==='recorded')!;
  expect((await loadReplayFrame(project,record.kind,record.id)).data?.text).toBe(text);
  const second=timeline.frames.filter(item=>item.kind==='recorded')[1];
  expect((await compareReplay(project,{from:record,to:second})).data?.right.text).toBe('second recorded state');
  as(outsider);
  expect(await compareReplay(project,{from:record,to:second})).toHaveProperty('error');
  expect(await loadReplayFrame(foreign,record.kind,record.id)).toHaveProperty('error');
  expect(await loadReplay(project)).toHaveProperty('error');
});

test('retention preview and removal leave active source and snapshots unchanged',async()=>{
  vi.stubEnv('CODESYNC_REPLAY_RETENTION_DAYS','1');
  await db.update(schema.replayCheckpoints).set({createdAt:new Date(Date.now()-2*86400000)}).where(eq(schema.replayCheckpoints.project,project));
  const snapshots=await db.select().from(schema.projectSnapshots).where(eq(schema.projectSnapshots.project,project));
  expect((await tx(t=>maintainPlatform(t,'replay',true))).expiredReplay).toBeGreaterThan(0);
  expect(await db.select().from(schema.replayCheckpoints)).not.toEqual([]);
  expect((await tx(t=>maintainPlatform(t,'replay',false))).expiredReplay).toBeGreaterThan(0);
  expect(await db.select().from(schema.replayCheckpoints)).toEqual([]);
  expect(await db.select().from(schema.projectSnapshots).where(eq(schema.projectSnapshots.project,project))).toEqual(snapshots);
  const [live]=await db.select({state:schema.files.state}).from(schema.files).where(eq(schema.files.id,file));
  expect(stateText(live.state)).toBe(text);
});

test('debugging context stays invitation-scoped and requires explicit joined sharing',async()=>{
  as(owner);
  const created=await debug({type:'create',title:'Private debugging title',problem:'Find a greeting issue',participants:[reviewer,viewer]});
  as(uninvited);
  expect(await loadDebugSession(project,created.id)).toHaveProperty('error');
  expect((await loadDebug(project)).data?.sessions).toEqual([]);
  expect(JSON.stringify((await loadContributions(project,{})).data)).not.toContain('Private debugging title');
  as(reviewer);
  expect(await changeDebug(project,{type:'entry',session:created.id,kind:'note',body:'Join first',confirmed:true})).toHaveProperty('error');
  await debug({type:'join',session:created.id,joined:true});
  expect(await changeDebug(project,{type:'entry',session:created.id,kind:'execution',body:'Private output',executionSource:'JavaScript',confirmed:false})).toHaveProperty('error');
  expect(await changeDebug(project,{type:'entry',session:created.id,kind:'diagnostic',body:'Foreign file',file:otherFile,confirmed:true})).toHaveProperty('error');
  const digest=createHash('sha256').update(text).digest('hex');
  await debug({type:'entry',session:created.id,kind:'execution',body:'const password = "fixture-password";',file,executionSource:'JavaScript',observedRevision:digest,confirmed:true});
  const mark=await debug({type:'entry',session:created.id,kind:'bookmark',body:'Investigate this line',file,line:2,task,confirmed:true});
  const view=(await loadDebugSession(project,created.id)).data!;
  expect(view.entries.find(item=>item.row.kind==='execution')?.row).toMatchObject({body:'const [REDACTED];',revision:digest});
  expect(view.entries.some(item=>item.row.task===task)).toBe(true);
  expect((await loadEditorMarks(project,file)).data?.debugging).toEqual(expect.arrayContaining([expect.objectContaining({id:mark.entry,line:2})]));
  await debug({type:'annotation',session:created.id,entry:mark.entry,resolved:true});
  expect((await loadEditorMarks(project,file)).data?.debugging.some(item=>item.id===mark.entry)).toBe(false);
  await debug({type:'resolve',session:created.id,cause:'Incorrect constant',solution:'Update it',remaining:'',summary:'Greeting issue',evidence:[mark.entry]});
  expect((await loadDebugSession(project,created.id)).data?.session).toMatchObject({status:'resolved',resolution:{summary:'Greeting issue',evidence:[mark.entry]}});
  as(viewer);
  expect((await loadDebugSession(project,created.id)).data?.session.id).toBe(created.id);
  expect(await changeDebug(project,{type:'join',session:created.id,joined:true})).toHaveProperty('error');
  as(owner);
  await debug({type:'reopen',session:created.id});
  expect((await loadDebugSession(project,created.id)).data?.session.status).toBe('open');
});

test('existing project event socket announces committed review and debugging revisions',async()=>{
  const http=createServer();
  const realtime=eventsServer('fixture',['http://localhost'],()=>[],{database:()=>db as unknown as ReturnType<typeof database>,
    verify:async()=>({sub:owner,exp:Math.floor(Date.now()/1000)+30}),pollMs:75});
  http.on('upgrade',(request,socket,head)=>realtime.handleUpgrade(request,socket,head,ws=>realtime.emit('connection',ws,request)));
  await new Promise<void>(resolve=>http.listen(0,'127.0.0.1',resolve));
  const address=http.address();
  if(!address||typeof address==='string')throw new Error('Missing loopback address');
  try{
    const updates=await new Promise<number>((resolve,reject)=>{
      const ws=new WebSocket('ws://127.0.0.1:'+address.port);
      let n=0;
      ws.once('error',reject);
      ws.once('close',code=>{if(n<2)reject(new Error('Project event socket closed with '+code));});
      ws.on('open',()=>ws.send(JSON.stringify({project,token:'fixture-token'})));
      ws.on('message',value=>{
        if(value.toString()!=='refresh')return;
        if(++n===1){as(owner);void debug({type:'create',title:'Socket test',problem:'Commit a local revision',participants:[]}).catch(reject);}
        else{ws.close();resolve(n);}
      });
    });
    expect(updates).toBe(2);
  }finally{
    for(const socket of realtime.clients)socket.terminate();
    realtime.close();
    await new Promise<void>(resolve=>http.close(()=>resolve()));
  }
},12000);

test('replay recording enforces count limits and excludes credential paths',async()=>{
  vi.stubEnv('CODESYNC_REPLAY_CHECKPOINTS','10');
  vi.stubEnv('CODESYNC_REPLAY_INTERVAL_SECONDS','30');
  const start=Date.now()-600000;
  for(let i=0;i<12;i++)await tx(t=>recordReplay(t,{project:foreign,id:otherFile,lineage:null,path:'private.js',state:encode('version '+i)},new Date(start+i*31000)));
  await tx(t=>recordReplay(t,{project:foreign,id:otherFile,lineage:null,path:'.env.local',state:encode('secret example')},new Date()));
  const retained=await db.select().from(schema.replayCheckpoints).where(eq(schema.replayCheckpoints.project,foreign));
  expect(retained).toHaveLength(10);
  expect(retained.every(item=>item.path==='private.js')).toBe(true);
  expect(retained.map(item=>stateText(item.state))).not.toContain('version 0');
});

test('binary snapshot reviews compare recorded asset references without downloading Blob data',async()=>{
  as(outsider);
  const binary=crypto.randomUUID();
  const [one,two]=await db.insert(schema.assets).values([
    {project:foreign,url:'https://example.invalid/review-first',mime:'image/png',size:12},
    {project:foreign,url:'https://example.invalid/review-second',mime:'image/png',size:13},
  ]).returning();
  await db.insert(schema.files).values({id:binary,project:foreign,path:'icon.png',asset:one.id});
  const first=await tx(t=>createSnapshot(t,foreign,outsider,'First image',''));
  await db.update(schema.files).set({asset:two.id}).where(eq(schema.files.id,binary));
  const next=await tx(t=>createSnapshot(t,foreign,outsider,'Second image',''));
  const created=(await changeReview(foreign,{type:'create',title:'Compare images',description:'',base:first.id,target:next.id})).data!;
  const item=(await loadReview(foreign,created.id)).data?.items.find(row=>row.path==='icon.png');
  expect(item).toMatchObject({baseBinary:true,binary:true,baseHash:'asset:'+one.id,hash:'asset:'+two.id});
});

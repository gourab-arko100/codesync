import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {and,eq,isNull} from 'drizzle-orm';
import {afterAll,beforeAll,expect,test,vi} from 'vitest';
import * as schema from '@codesync/db/schema';
import * as Y from 'yjs';

const fixture=vi.hoisted(()=>({actor:'owner-work',db:()=>{throw new Error('Test fixture unavailable');}} as {actor:string;db:()=>unknown}));
vi.mock('@codesync/db',async original=>({...await original<typeof import('@codesync/db')>(),database:()=>fixture.db()}));
vi.mock('../apps/web/lib/session',()=>({session:async()=>({id:fixture.actor})}));
vi.mock('../apps/web/lib/blob-assets',async original=>({...await original<typeof import('../apps/web/lib/blob-assets')>(),openAsset:vi.fn(async()=>{throw new Error('Object removed');}),cleanupUncommitted:vi.fn(async()=>{})}));

import {compareProjectVersions,loadContributions,loadHistory,loadTask,loadWork,snapshotText,updateContribution,updateHistory,updateTask} from '../apps/web/lib/project-work';
import {GET as download} from '../apps/web/app/api/projects/[project]/history-download/route';
import JSZip from 'jszip';

const pg=new PGlite();
const db=drizzle(pg,{schema});
fixture.db=()=>db;
const project=crypto.randomUUID(),other=crypto.randomUUID(),file=crypto.randomUUID();
const owner='owner-work',editor='editor-work',viewer='viewer-work';
const setActor=(actor:string)=>{fixture.actor=actor;};
const fields=(title:string)=>({title,priority:'High',deadline:'2030-01-05',labels:['accessibility'],assignees:[editor]});
const command=async(value:unknown)=>{
  const result=await updateTask(project,value);
  if(!result.data)throw new Error(result.error);
  return result.data.id;
};
function state(text:string){
  const doc=new Y.Doc();
  try{doc.getText('content').insert(0,text);return Buffer.from(Y.encodeStateAsUpdate(doc));}finally{doc.destroy();}
}
beforeAll(async()=>{
  const dir=new URL('../packages/db/drizzle/',import.meta.url);
  for(const name of (await readdir(dir)).filter(item=>item.endsWith('.sql')).sort()){
    if(name.startsWith('0005')){
      await pg.query("insert into users(id,name) values ('owner-work','Owner'),('editor-work','Editor'),('viewer-work','Viewer')");
      await pg.query("insert into projects(id,name,description) values ($1,'Work project',''),($2,'Private project','')",[project,other]);
      await pg.query("insert into members(project,\"user\",role) values ($1,'owner-work','owner'),($1,'editor-work','editor'),($1,'viewer-work','viewer'),($2,'editor-work','owner')",[project,other]);
      await pg.query("insert into tasks(project,title,status) values ($1,'Legacy task','done')",[project]);
      await pg.query("insert into files(id,project,path,state) values ($1,$2,'main.js',$3)",[file,project,state('original content')]);
    }
    await pg.exec(await readFile(new URL(name,dir),'utf8'));
  }
},20000);
afterAll(()=>pg.close());

test('migration keeps legacy tasks and task edits validate active project assignees',async()=>{
  setActor(owner);
  expect((await loadWork(project)).data?.rows[0]).toMatchObject({title:'Legacy task',position:1,completedAt:null,firstCompletedAt:null});
  const task=await command({type:'create',fields:fields('Improve navigation'),reference:file,startLine:2,endLine:4});
  await command({type:'edit',task,fields:{...fields('Improve keyboard navigation'),priority:'Urgent'}});
  const row=(await loadWork(project)).data?.rows.find(item=>item.id===task);
  expect(row).toMatchObject({title:'Improve keyboard navigation',priority:'Urgent',deadline:'2030-01-05',labels:['accessibility'],assignees:[editor]});
  expect((await loadTask(project,task)).data?.links[0]).toMatchObject({file,path:'main.js',startLine:2,endLine:4});
  expect(await updateTask(project,{type:'edit',task,fields:{...fields('Other'),assignees:['unrelated']}})).toHaveProperty('error');
  expect(await updateTask(project,{type:'create',fields:fields('Rollback'),reference:crypto.randomUUID()})).toHaveProperty('error');
  expect((await loadWork(project)).data?.rows.some(item=>item.title==='Rollback')).toBe(false);
});

test('checklists, subtasks, activity, comments, archive and Trash preserve state',async()=>{
  setActor(editor);
  const task=await command({type:'create',fields:fields('Checklist host')});
  await command({type:'add-item',task,kind:'checklist',title:'Review keyboard order'});
  await command({type:'add-item',task,kind:'subtask',title:'Check screen reader'});
  const item=(await loadTask(project,task)).data?.items[0];
  await command({type:'item',task,item:item?.id,checked:true});
  await command({type:'comment',task,body:'Review complete'});
  await command({type:'archive',task,enabled:true});
  expect(await updateTask(project,{type:'comment',task,body:'Archived'})).toHaveProperty('error');
  await command({type:'delete',task});
  await command({type:'restore',task});
  await command({type:'archive',task,enabled:false});
  const detail=(await loadTask(project,task)).data!;
  expect(detail.items.map(item=>item.kind).sort()).toEqual(['checklist','subtask']);
  expect(detail.items.filter(item=>item.checked)).toHaveLength(1);
  expect(detail.comments[0]).toMatchObject({name:'Editor',body:'Review complete'});
  expect(detail.events.some(event=>event.kind==='task.restore')).toBe(true);
});

test('dependency cycles and incomplete prerequisites are rejected, and first completion counts once',async()=>{
  setActor(owner);
  const first=await command({type:'create',fields:fields('Prerequisite')});
  const follow=await command({type:'create',fields:fields('Dependent')});
  await command({type:'dependency',task:follow,prerequisite:first,enabled:true});
  expect(await updateTask(project,{type:'dependency',task:first,prerequisite:follow,enabled:true})).toMatchObject({error:expect.stringContaining('cycle')});
  expect(await updateTask(project,{type:'move',task:follow,status:'done'})).toMatchObject({error:expect.stringContaining('prerequisites')});
  await command({type:'move',task:first,status:'done'});
  await command({type:'move',task:follow,status:'done'});
  const firstAt=(await loadWork(project)).data?.rows.find(task=>task.id===follow)?.firstCompletedAt;
  await command({type:'move',task:follow,status:'doing'});
  expect((await loadWork(project)).data?.rows.find(task=>task.id===follow)).toMatchObject({completedAt:null,firstCompletedAt:firstAt});
  await command({type:'move',task:follow,status:'done'});
  expect((await loadTask(project,follow)).data?.events.filter(event=>event.kind==='task.complete')).toHaveLength(1);
});

test('concurrent task movement yields a dense common destination column',async()=>{
  setActor(owner);
  const ids=await Promise.all(['Concurrent A','Concurrent B','Concurrent C'].map(title=>command({type:'create',fields:fields(title)})));
  await Promise.all(ids.map(task=>command({type:'move',task,status:'review'})));
  await command({type:'move',task:ids[2],status:'review',before:ids[0]});
  const rows=(await loadWork(project)).data?.rows.filter(row=>row.status==='review')??[];
  expect(rows.map(row=>row.position)).toEqual([1,2,3]);
  expect(rows.findIndex(row=>row.id===ids[2])).toBeLessThan(rows.findIndex(row=>row.id===ids[0]));
  await command({type:'archive',task:ids[2],enabled:true});
  await command({type:'move',task:ids[1],status:'review'});
  await command({type:'archive',task:ids[2],enabled:false});
  expect((await loadWork(project)).data?.rows.filter(row=>row.status==='review').map(row=>row.position)).toEqual([1,2,3]);
});

test('viewers can inspect scoped work but cannot mutate, and archived projects reject writes',async()=>{
  setActor(viewer);
  expect((await loadWork(project)).data?.editable).toBe(false);
  expect(await loadWork(other)).toHaveProperty('error');
  expect(await updateTask(project,{type:'create',fields:fields('Forbidden')})).toHaveProperty('error');
  expect(await updateHistory(project,{type:'create',name:'Forbidden',description:''})).toHaveProperty('error');
  setActor(owner);
  await db.update(schema.projects).set({archivedAt:new Date()}).where(eq(schema.projects.id,project));
  try{expect(await updateTask(project,{type:'create',fields:fields('Archived')})).toMatchObject({error:expect.stringContaining('archived')});}
  finally{await db.update(schema.projects).set({archivedAt:null}).where(eq(schema.projects.id,project));}
});

test('self-reported records are scoped, date filtered, and restricted to their authors',async()=>{
  setActor(editor);
  const selfReported={title:'Research notes',description:'Discussed navigation',category:'Research',day:'2030-02-01',minutes:45,task:null,file};
  const result=await updateContribution(project,{type:'save',fields:selfReported,author:owner});
  expect(result.data).toBeTruthy();
  const stored=(await loadContributions(project,{actor:editor,from:'2030-02-01',until:'2030-02-01'})).data;
  expect(stored?.manual[0]).toMatchObject({row:{author:editor,title:'Research notes',minutes:45}});
  expect((await loadContributions(project,{from:'2030-02-02'})).data?.manual).toEqual([]);
  expect((await loadContributions(other,{})).data?.manual).toEqual([]);
  setActor(owner);
  expect(await updateContribution(project,{type:'delete',record:result.data})).toHaveProperty('error');
  const history=(await loadContributions(project,{})).data;
  expect(history?.events.some(item=>item.row.kind==='contribution.create'&&item.row.actor===editor)).toBe(true);
  expect(history?.events.some(item=>item.row.subject===selfReported.description)).toBe(false);
  setActor(editor);
  expect((await updateContribution(project,{type:'delete',record:result.data})).data).toBe(result.data);
});

test('scoped editing signals deduplicate the same author, file, and UTC hour',async()=>{
  const signal={project,file,actor:editor,hour:new Date('2030-02-01T10:00:00Z'),path:'main.js'};
  await db.insert(schema.editingSignals).values(signal).onConflictDoNothing();
  await db.insert(schema.editingSignals).values(signal).onConflictDoNothing();
  await db.insert(schema.editingSignals).values({...signal,hour:new Date('2030-02-01T11:00:00Z')}).onConflictDoNothing();
  setActor(owner);
  expect((await loadContributions(project,{actor:editor,from:'2030-02-01',until:'2030-02-01'})).data?.editing).toHaveLength(2);
  expect((await loadContributions(project,{actor:owner})).data?.editing).toHaveLength(0);
});

test('text snapshots support consistent comparison, ZIP download, selective and full restoration with fresh document IDs',async()=>{
  setActor(owner);
  const initial=await updateHistory(project,{type:'create',name:'Original',description:'Saved source'});
  const snapshot=initial.data!;
  expect(snapshot).toBeTruthy();
  const selected=(await loadHistory(project,{snapshot})).data!;
  const entry=selected.entries.find(row=>row.path==='main.js')!;
  expect((await snapshotText(project,{snapshot,entry:entry.id})).data?.text).toBe('original content');
  await db.update(schema.files).set({state:state('edited content')}).where(eq(schema.files.id,file));
  expect((await snapshotText(project,{current:file})).data?.text).toBe('edited content');
  const edited=(await updateHistory(project,{type:'create',name:'Edited',description:''})).data!;
  const editedEntry=(await loadHistory(project,{snapshot:edited})).data!.entries.find(row=>row.path==='main.js')!;
  expect((await snapshotText(project,{snapshot:edited,entry:editedEntry.id})).data?.text).toBe('edited content');
  expect((await compareProjectVersions(project,snapshot,edited)).data).toEqual([{path:'main.js',change:'Changed'}]);
  expect((await compareProjectVersions(project,edited,'current')).data).toEqual([]);
  const response=await download(new Request('http://localhost/api?'+new URLSearchParams({snapshot})),{params:Promise.resolve({project})});
  expect(response.status).toBe(200);
  const zip=await JSZip.loadAsync(await response.arrayBuffer());
  expect(await zip.file('main.js')?.async('string')).toBe('original content');
  expect(await updateHistory(project,{type:'restore',snapshot,entry:entry.id,path:'main.js'})).toHaveProperty('error');
  expect((await updateHistory(project,{type:'restore',snapshot,entry:entry.id,path:'restored.js'})).data).toBe(snapshot);
  expect((await loadHistory(project)).data?.documents.some(item=>item.path==='restored.js')).toBe(true);
  expect(await updateHistory(project,{type:'restore',snapshot,entry:entry.id,replace:true})).toHaveProperty('error',expect.stringContaining('unsaved edits'));
  expect(await updateHistory(project,{type:'restore',snapshot})).toHaveProperty('error',expect.stringContaining('unsaved edits'));
  expect((await snapshotText(project,{current:file})).data?.text).toBe('edited content');
  await db.update(schema.members).set({role:'viewer'}).where(and(eq(schema.members.project,project),eq(schema.members.user,editor)));
  try{expect((await updateHistory(project,{type:'restore',snapshot})).data).toBe(snapshot);}
  finally{await db.update(schema.members).set({role:'editor'}).where(and(eq(schema.members.project,project),eq(schema.members.user,editor)));}
  const live=(await loadHistory(project)).data!.documents;
  expect(live).toEqual([{id:expect.any(String),path:'main.js',lineage:file}]);
  expect(live[0].id).not.toBe(file);
  expect((await snapshotText(project,{current:live[0].id})).data?.text).toBe('original content');
  expect(await snapshotText(project,{current:file})).toHaveProperty('error');
  expect((await loadHistory(project,{snapshot},live[0].id)).data?.entries.map(item=>item.id)).toContain(entry.id);
  expect((await loadHistory(project)).data?.snapshots.some(item=>item.automatic)).toBe(true);
  setActor(viewer);
  expect(await updateHistory(project,{type:'restore',snapshot})).toHaveProperty('error');
  setActor(editor);
  expect(await loadHistory(other,{snapshot})).toHaveProperty('error');
});

test('retained private binary references block metadata deletion and missing bytes roll back restoration',async()=>{
  setActor(owner);
  const [asset]=await db.insert(schema.assets).values({project,url:'https://example.invalid/private',mime:'image/png',size:12}).returning();
  const [doc]=await db.insert(schema.files).values({project,path:'image.png',asset:asset.id}).returning();
  const snapshot=(await updateHistory(project,{type:'create',name:'Includes binary',description:''})).data!;
  expect(snapshot).toBeTruthy();
  await db.delete(schema.files).where(eq(schema.files.id,doc.id));
  await expect(db.delete(schema.assets).where(eq(schema.assets.id,asset.id))).rejects.toThrow();
  const active=await db.select().from(schema.files).where(and(eq(schema.files.project,project),isNull(schema.files.deletedAt)));
  const binary=(await loadHistory(project,{snapshot})).data!.entries.find(row=>row.path==='image.png')!;
  expect(await updateHistory(project,{type:'restore',snapshot,entry:binary.id})).toMatchObject({error:expect.stringContaining('binary is unavailable')});
  expect(await db.select().from(schema.files).where(and(eq(schema.files.project,project),isNull(schema.files.deletedAt)))).toEqual(active);
  expect((await updateHistory(project,{type:'delete',snapshot})).data).toBe(snapshot);
  expect(await db.select().from(schema.assets).where(eq(schema.assets.id,asset.id))).toEqual([]);
});

test('snapshot retention reserves capacity for deduplicated automatic checkpoints during overlapping restores',async()=>{
  setActor(editor);
  vi.stubEnv('CODESYNC_SNAPSHOT_LIMIT','3');
  try{
    const first=(await updateHistory(other,{type:'create',name:'First',description:''})).data!;
    await db.insert(schema.files).values({project:other,path:'later.js',state:state('new source')});
    const second=(await updateHistory(other,{type:'create',name:'Second',description:''})).data!;
    expect(await updateHistory(other,{type:'create',name:'Over budget',description:''})).toMatchObject({error:expect.stringContaining('limit')});
    const restored=await Promise.all([updateHistory(other,{type:'restore',snapshot:first}),updateHistory(other,{type:'restore',snapshot:first})]);
    expect(restored.map(result=>result.data)).toEqual([first,first]);
    const list=(await loadHistory(other)).data!;
    expect(list.documents).toHaveLength(0);
    expect(list.snapshots.map(row=>row.id)).toEqual(expect.arrayContaining([first,second]));
    const backups=list.snapshots.filter(row=>row.automatic);
    expect(backups).toHaveLength(1);
    expect((await loadHistory(other,{snapshot:backups[0].id})).data?.entries.map(row=>row.path)).toEqual(['later.js']);
    expect((await updateHistory(other,{type:'restore',snapshot:first})).data).toBe(first);
    expect((await loadHistory(other)).data?.snapshots).toHaveLength(3);
  }finally{vi.unstubAllEnvs();}
});

test('private conversations and their bodies never enter contribution results',async()=>{
  setActor(owner);
  const [conversation]=await db.insert(schema.conversations).values({firstUser:editor,secondUser:owner,requester:owner}).returning();
  await db.insert(schema.messages).values({conversation:conversation.id,author:owner,nonce:crypto.randomUUID(),body:'Private discussion fixture'});
  const result=await loadContributions(project,{});
  expect(result.data).toBeDefined();
  expect(JSON.stringify(result.data)).not.toContain('Private discussion fixture');
  expect(JSON.stringify(result.data)).not.toContain(conversation.id);
});

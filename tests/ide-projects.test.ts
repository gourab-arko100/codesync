import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {and,eq,isNull} from 'drizzle-orm';
import {afterAll,beforeAll,expect,test,vi} from 'vitest';
import * as schema from '@codesync/db/schema';
import {editorPreferences} from '@codesync/shared';
import * as Y from 'yjs';

const fixture=vi.hoisted(()=>({actor:'owner-ide',db:()=>{throw new Error('Test fixture unavailable');}} as {actor:string;db:()=>unknown}));
vi.mock('@codesync/db',async original=>({...await original<typeof import('@codesync/db')>(),database:()=>fixture.db()}));
vi.mock('../apps/web/lib/session',()=>({session:async()=>({id:fixture.actor})}));
vi.mock('next/cache',()=>({revalidatePath:()=>{}}));
vi.mock('next/navigation',()=>({redirect:(path:string)=>{throw new Error('redirect:'+path);}}));
import {archiveProject,deleteProject,duplicateProject,favoriteProject,markOpened,saveEditorSettings,updateProject} from '../apps/web/lib/project-management';
import {createProject,mutateProject} from '../apps/web/lib/actions';
import {closeTabs,MAX_DOCUMENTS,moveTab,nextTab,openTab,type Tabs} from '../apps/web/app/workspace/[project]/tabs';
import {searchSnapshot,type SearchRequest} from '../apps/web/app/workspace/[project]/search-core';

const pg=new PGlite();
const db=drizzle(pg,{schema});
fixture.db=()=>db;
const project=crypto.randomUUID();
const documentId=crypto.randomUUID();
const update=(()=>{const doc=new Y.Doc();doc.getText('content').insert(0,'Existing saved text');const bytes=Buffer.from(Y.encodeStateAsUpdate(doc));doc.destroy();return bytes;})();
beforeAll(async()=>{
  const path=new URL('../packages/db/drizzle/',import.meta.url);
  for(const file of (await readdir(path)).filter(name=>name.endsWith('.sql')).sort()){
    if(file.startsWith('0004')){
      await pg.query("insert into users (id,name) values ('owner-ide','Owner'),('viewer-ide','Viewer')");
      await pg.query("insert into projects(id,name,description) values($1,'Existing project','Existing description')",[project]);
      await pg.query("insert into members values($1,'owner-ide','owner'),($1,'viewer-ide','viewer')",[project]);
      await pg.query("insert into files(id,project,path,state) values($1,$2,'main.js',$3)",[documentId,project,update]);
      await pg.query("insert into messages(project,author,nonce,body) values($1,'owner-ide',$2,'Preserved chat')",[project,crypto.randomUUID()]);
    }
    await pg.exec(await readFile(new URL(file,path),'utf8'));
  }
},20000);
afterAll(()=>pg.close());

test('tab reducer bounds active documents and preserves unsynced tabs when closing',()=>{
  let state:Tabs={tabs:[],active:null,recent:[]};
  for(let i=0;i<MAX_DOCUMENTS+1;i++)state=openTab(state,'tab-'+i);
  expect(state.tabs).toHaveLength(MAX_DOCUMENTS);
  state=openTab(state,'tab-0');
  expect(nextTab(state,-1)).toBe('tab-5');
  state=moveTab(state,'tab-0','tab-3');
  expect(state.tabs[3].id).toBe('tab-0');
  state=closeTabs(state,['tab-0','tab-1'],new Set(['tab-0']));
  expect(state.tabs.some(tab=>tab.id==='tab-0')).toBe(true);
  expect(state.recent).toEqual(['tab-1']);
  expect(openTab(state,state.recent[0]).active).toBe('tab-1');
});

test('search groups real lines, honors filters and bounds output',()=>{
  const input:SearchRequest={files:[{id:'one',path:'src/main.ts',text:'Hello\nHELLO\nhelloworld'},
    {id:'two',path:'vendor/lib.ts',text:'Hello'}],query:'hello',content:true,caseSensitive:false,wholeWord:true,regex:false,include:'.ts',exclude:'vendor/'};
  expect(searchSnapshot(input).hits.map(hit=>[hit.id,hit.line])).toEqual([['one',1],['one',2]]);
  expect(searchSnapshot({...input,query:'HELLO',caseSensitive:true}).hits.map(hit=>hit.line)).toEqual([2]);
  expect(searchSnapshot({...input,query:'h.llo',regex:true}).hits).toHaveLength(2);
  expect(searchSnapshot({...input,content:false,query:'main',wholeWord:false}).hits[0].path).toBe('src/main.ts');
  expect(()=>searchSnapshot({...input,query:'[',regex:true})).toThrow();
  expect(searchSnapshot({...input,files:[{id:'many',path:'src/large.ts',text:'hello\n'.repeat(350)}]})).toMatchObject({truncated:true});
});

test('migration preserves source IDs and chat and supports project metadata, favorites, and recents',async()=>{
  fixture.actor='owner-ide';
  const [row]=await db.select().from(schema.files).where(eq(schema.files.id,documentId));
  expect(Buffer.from(row.state??[])).toEqual(update);
  expect((await db.select().from(schema.messages).where(eq(schema.messages.project,project)))[0].body).toBe('Preserved chat');
  expect(await updateProject(project,{name:'Renamed',description:'New description',language:'JavaScript',status:'In progress',tags:'site, team, site',deadline:'2030-06-04'})).toEqual({ok:true});
  expect((await db.select().from(schema.projects).where(eq(schema.projects.id,project)))[0]).toMatchObject({name:'Renamed',deadline:'2030-06-04',tags:['site','team']});
  fixture.actor='viewer-ide';
  await favoriteProject(project,true);await markOpened(project);
  const prefs=await db.select().from(schema.projectPreferences).where(eq(schema.projectPreferences.project,project));
  expect(prefs).toHaveLength(1);expect(prefs[0]).toMatchObject({user:'viewer-ide',favorite:true,lastOpened:expect.any(Date)});
  expect(await archiveProject(project,true)).toHaveProperty('error');
  fixture.actor='owner-ide';
  expect(await archiveProject(project,true)).toEqual({ok:true});
  expect(await mutateProject(project,{type:'file.create',path:'denied.txt'})).toEqual({error:'Restore this archived project before editing.'});
  expect(await archiveProject(project,false)).toEqual({ok:true});
  expect(await mutateProject(project,{type:'file.create',path:'allowed.txt'})).toEqual({});
});

test('starter creates real files and folders and duplication keeps independent IDs',async()=>{
  fixture.actor='owner-ide';
  await expect(createProject({name:'Starter site',description:'',template:'Website'})).rejects.toThrow('redirect:/workspace/');
  const [starter]=await db.select().from(schema.projects).where(eq(schema.projects.name,'Starter site'));
  expect(starter.language).toBe('HTML');
  const starterDocs=await db.select().from(schema.files).where(and(eq(schema.files.project,starter.id),isNull(schema.files.deletedAt)));
  expect(starterDocs.map(row=>row.path)).toEqual(expect.arrayContaining(['index.html','script.js','style.css']));
  expect(starterDocs.every(row=>Boolean(row.state?.byteLength))).toBe(true);
  await expect(createProject({name:'Python starter',description:'',template:'Python'})).rejects.toThrow('redirect:/workspace/');
  const [python]=await db.select().from(schema.projects).where(eq(schema.projects.name,'Python starter'));
  expect((await db.select().from(schema.folders).where(eq(schema.folders.project,python.id)))[0]?.path).toBe('src');
  await expect(duplicateProject(project,'Independent copy')).rejects.toThrow('redirect:/projects/');
  const [copy]=await db.select().from(schema.projects).where(eq(schema.projects.name,'Independent copy'));
  const [copied]=await db.select().from(schema.files).where(and(eq(schema.files.project,copy.id),eq(schema.files.path,'main.js')));
  expect(copied.id).not.toBe(documentId);expect(Buffer.from(copied.state??[])).toEqual(update);
  expect((await db.select().from(schema.members).where(eq(schema.members.project,copy.id))).map(row=>row.user)).toEqual(['owner-ide']);
  expect(await db.select().from(schema.messages).where(eq(schema.messages.project,copy.id))).toHaveLength(0);
  expect(await deleteProject(project,'wrong')).toHaveProperty('error');
  fixture.actor='viewer-ide';
  expect(await deleteProject(project,'Renamed')).toHaveProperty('error');
  fixture.actor='owner-ide';
  await expect(deleteProject(copy.id,'Independent copy')).rejects.toThrow('redirect:/dashboard');
  expect(await db.select().from(schema.files).where(eq(schema.files.id,documentId))).toHaveLength(1);
});

test('validated editor preferences are private and persisted for the signed-in account',async()=>{
  fixture.actor='viewer-ide';
  expect(await saveEditorSettings({...editorPreferences.parse({}),fontSize:50})).toHaveProperty('error');
  expect(await saveEditorSettings({...editorPreferences.parse({}),theme:'system',fontSize:19})).toEqual({ok:true});
  const [viewer]=await db.select().from(schema.users).where(eq(schema.users.id,'viewer-ide'));
  const [owner]=await db.select().from(schema.users).where(eq(schema.users.id,'owner-ide'));
  expect(viewer.editorSettings).toMatchObject({theme:'system',fontSize:19});
  expect(owner.editorSettings).toBeNull();
});

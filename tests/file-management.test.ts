import {createHash} from 'node:crypto';
import * as Y from 'yjs';
import {workspaceExecutionSettings} from '../apps/web/lib/execution/settings-actions';
import {GET,POST} from '../apps/web/app/api/projects/[project]/export/route';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {eq,isNull} from 'drizzle-orm';
import {afterAll,beforeAll,expect,test,vi} from 'vitest';
import JSZip from 'jszip';
import * as schema from '@codesync/db/schema';
import {folders,files,type Transaction} from '@codesync/db';
import {bulkFiles,mutateFolder,restoreFiles} from '../apps/web/lib/project-tree';
import {importProjectArchive} from '../apps/web/lib/archive-import';
import {mutateProject} from '../apps/web/lib/actions';
import {parseArchive} from '../apps/web/lib/archive';
import {assetType,readBounded,storeAsset} from '../apps/web/lib/blob-assets';
import {bindAwareness} from '../apps/realtime/src/presence';

vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
const provider=vi.hoisted(()=>({actor:'export-owner',db:()=>{throw new Error('Fixture unavailable');}} as {actor:string;db:()=>unknown}));
vi.mock('@codesync/db',async load=>{
  const actual=await load<typeof import('@codesync/db')>();
  return {...actual,database:()=>provider.db(),
    membership:(project:string,user:string,tx=provider.db() as Transaction)=>actual.membership(project,user,tx)};
});
vi.mock('../apps/web/lib/session',()=>({session:async()=>({id:provider.actor})}));
const pg=new PGlite();
const db=drizzle(pg,{schema});
provider.db=()=>db;
const project=crypto.randomUUID();
const document=crypto.randomUUID();
beforeAll(async()=>{
  const dir=new URL('../packages/db/drizzle/',import.meta.url);
  for(const filename of (await readdir(dir)).filter(name=>name.endsWith('.sql')).sort()) {
    if (filename.startsWith('0002')) {
      await pg.query("INSERT INTO projects (id,name,description) VALUES ($1,'Migration','')",[project]);
      await pg.query("INSERT INTO files (id,project,path,state) VALUES ($1,$2,'old/nested/main.js',decode('0102','hex'))",[document,project]);
    }
    await pg.exec(await readFile(new URL(filename,dir),'utf8'));
  }
},20000);
afterAll(async()=>pg.close());
const mutate=(op:Parameters<typeof mutateFolder>[2])=>db.transaction(tx=>mutateFolder(tx as unknown as Transaction,project,op));

test('migration backfills folders, and subtree actions retain active IDs and renew restored IDs',async()=>{
  const [top]=await db.select().from(folders).where(eq(folders.path,'old'));
  expect((await db.select().from(folders)).map(row=>row.path)).toContain('old/nested');
  expect((await mutate({type:'folder.create',path:'old/nested/empty'})).subject).toBe('old/nested/empty');
  expect((await mutate({type:'folder.move',id:top.id,path:'old/loop'})).error).toBeTruthy();
  expect((await mutate({type:'folder.move',id:top.id,path:'new'})).subject).toBe('new');
  const [moved]=await db.select().from(files).where(eq(files.id,document));
  expect(moved.path).toBe('new/nested/main.js');
  expect((await mutate({type:'folder.duplicate',id:top.id,path:'copy'})).subject).toBe('copy');
  expect((await mutate({type:'folder.move',id:top.id,path:'copy'})).error).toBeTruthy();
  expect((await mutate({type:'folder.delete',id:top.id})).subject).toBe('new');
  expect((await db.select().from(files).where(eq(files.id,document)))[0].deletedAt).toBeTruthy();
  expect((await mutate({type:'folder.restore',id:top.id,path:'restored'})).subject).toBe('restored');
  const active=(await db.select().from(files).where(isNull(files.deletedAt))).find(row=>row.path==='restored/nested/main.js');
  expect(active?.id).not.toBe(document);
  expect(active?.state).toEqual(moved.state);
  expect((await db.select().from(folders)).map(row=>row.path)).toContain('restored/nested/empty');
  if(!active)throw new Error('Restored file missing');
  await db.transaction(async tx=>{
    const write=tx as unknown as Transaction;
    expect((await bulkFiles(write,project,[active.id],'copy','duplicate')).subject).toBe('1 files');
    expect((await bulkFiles(write,project,[active.id],'copy','move')).error).toBeTruthy();
  });
});

test('bounded ZIP reader preserves explicit directories, binary signatures, and text bytes',async()=>{
  const zip=new JSZip();
  zip.folder('empty');
  zip.file('src/main.js','console.log(15)');
  zip.file('paper.pdf',Buffer.from('%PDF-1.7'));
  const entries=await parseArchive(await zip.generateAsync({type:'nodebuffer'}));
  expect(entries).toContainEqual({path:'empty',kind:'folder'});
  expect(entries).toContainEqual({path:'src/main.js',kind:'text',text:'console.log(15)'});
  expect(entries.find(row=>row.path==='paper.pdf')).toMatchObject({kind:'asset',mime:'application/pdf'});
});

test('ZIP reader rejects traversal, symlinks and excessive expansion',async()=>{
  const traversal=new JSZip();traversal.file('../escape.js','bad',{createFolders:false});
  await expect(parseArchive(await traversal.generateAsync({type:'nodebuffer'}))).rejects.toThrow();
  const special=new JSZip();special.file('link','target',{unixPermissions:0o120777});
  await expect(parseArchive(await special.generateAsync({type:'nodebuffer',platform:'UNIX'}))).rejects.toThrow();
  const heavy=new JSZip();heavy.file('bomb.txt','x'.repeat(125000));
  await expect(parseArchive(await heavy.generateAsync({type:'nodebuffer',compression:'DEFLATE'}))).rejects.toThrow('expansion');
});

test('binary validation ignores client MIME hints and limits bytes',async()=>{
  expect(()=>assetType('fake.png',Buffer.from('not PNG'))).toThrow();
  expect(assetType('file.exe',Buffer.from('MZ'))).toBeNull();
  const body=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(5));controller.close();}});
  await expect(readBounded(body,4)).rejects.toThrow('size limit');
});

test('Blob token and project quota fail before an external upload',async()=>{
  vi.stubEnv('BLOB_READ_WRITE_TOKEN','');
  const pending:string[]=[];
  try{
    await expect(storeAsset({} as Transaction,project,Buffer.from('x'),'application/pdf',pending,new AbortController().signal)).rejects.toMatchObject({status:503});
    vi.stubEnv('BLOB_READ_WRITE_TOKEN','mock-configured');
    const tx={select:()=>({from:()=>({where:async()=>[{used:256*1024*1024}]})})} as unknown as Transaction;
    await expect(storeAsset(tx,project,Buffer.from('x'),'application/pdf',pending,new AbortController().signal)).rejects.toMatchObject({status:413});
    expect(pending).toEqual([]);
  }finally{vi.unstubAllEnvs();}
});

test('awareness cannot forge a role or overwrite another connection’s client ID',()=>{
  const owners=new Map<number,string>();
  const identity={id:'user-1',name:'Trusted',file:'file-id'};
  const allowed=new Map<number,Record<string,unknown>>([[8,{user:{name:'Forged',role:'owner'}}]]);
  expect(bindAwareness(allowed,new Set(),owners,'one',undefined,identity)).toBe(8);
  expect(allowed.get(8)).toEqual({user:{...identity,verified:true}});
  const attack=new Map<number,Record<string,unknown>>([[8,{user:{name:'Forged'}}]]);
  bindAwareness(attack,new Set(),owners,'two',undefined,identity);
  expect(attack.size).toBe(0);
  const removed=new Set([8]);bindAwareness(new Map(),removed,owners,'two',undefined,identity);
  expect(removed.size).toBe(0);
});

test('export verifies all selected open revisions after independent client edits',async()=>{
  const project=crypto.randomUUID();
  await db.insert(schema.projects).values({id:project,name:'Export',description:''});
  const left=new Y.Doc(),right=new Y.Doc();
  left.getText('content').insert(0,'first client');
  right.getText('content').insert(0,'second client');
  const first=crypto.randomUUID(),second=crypto.randomUUID();
  await db.insert(schema.users).values([{id:'export-owner',name:'Owner'},{id:'export-editor',name:'Editor'}]);
  await db.insert(schema.members).values([{project,user:'export-owner',role:'owner'},{project,user:'export-editor',role:'editor'}]);
  await db.insert(schema.files).values([{id:first,project,path:'qa/main.ts',state:Buffer.from(Y.encodeStateAsUpdate(left))},
    {id:second,project,path:'qa/helper.py',state:Buffer.from(Y.encodeStateAsUpdate(right))}]);
  const base='https://codesync.example';
  const url=base+'/api/projects/'+project+'/export';
  const params={params:Promise.resolve({project})};
  const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
  const request=(expected:{id:string;sha256:string}[],origin=base)=>POST(new Request(url,{method:'POST',
    headers:{origin},body:JSON.stringify({files:[first,second],expected})}),params);
  const expected=[{id:first,sha256:hash('first client')},{id:second,sha256:hash('second client')}];
  expect((await request(expected,'https://other.example')).status).toBe(403);
  const old=Y.encodeStateVector(right);
  right.getText('content').insert(13,' updated');
  expect((await request([expected[0],{id:second,sha256:hash(right.getText('content').toString())}])).status).toBe(409);
  const saved=new Y.Doc();
  const [row]=await db.select().from(files).where(eq(files.id,second));
  Y.applyUpdate(saved,row.state!);
  Y.applyUpdate(saved,Y.encodeStateAsUpdate(right,old));
  await db.update(files).set({state:Buffer.from(Y.encodeStateAsUpdate(saved))}).where(eq(files.id,second));
  expect((await request(expected)).status).toBe(409);
  const okay=await request([expected[0],{id:second,sha256:hash(right.getText('content').toString())}]);
  expect(okay.status).toBe(200);
  const bundle=await JSZip.loadAsync(await okay.arrayBuffer(),{checkCRC32:true});
  expect(Object.keys(bundle.files).sort()).toEqual(['qa/helper.py','qa/main.ts']);
  expect(await bundle.file('qa/helper.py')?.async('string')).toBe('second client updated');
  const source=await GET(new Request(url+'?text=1'),params);
  const modules=await JSZip.loadAsync(await source.arrayBuffer());
  expect(modules.file('qa/main.ts')).toBeTruthy();
  expect(modules.file('qa/helper.py')).toBeTruthy();
  await db.delete(schema.members).where(eq(schema.members.user,'export-owner'));
  expect((await request(expected)).status).toBe(404);
  left.destroy();right.destroy();saved.destroy();
});

test('bulk restoration rolls back path collisions and retires all previous generations',async()=>{
  const ids=[crypto.randomUUID(),crypto.randomUUID()];
  await db.insert(files).values([{id:ids[0],project,path:'collision.txt',deletedAt:new Date()},{id:ids[1],project,path:'restore/child.txt',deletedAt:new Date()},
    {project,path:'collision.txt'}]);
  const restore=()=>db.transaction(t=>restoreFiles(t as unknown as Transaction,project,ids));
  expect((await restore()).error).toContain('occupied');
  expect((await db.select().from(files)).find(row=>row.id===ids[1])?.deletedAt).not.toBeNull();
  const blocker=(await db.select().from(files)).find(row=>row.path==='collision.txt'&&!row.deletedAt)!;
  await db.delete(files).where(eq(files.id,blocker.id));
  expect((await restore()).subject).toBe('2 files');
  const replacement=(await db.select().from(files)).find(row=>row.path==='restore/child.txt');
  expect(replacement?.lineage).toBe(ids[1]);
  expect(replacement?.id).not.toBe(ids[1]);
});

test('private execution settings are isolated and shared suites use revision checks',async()=>{
  const project=crypto.randomUUID();
  await db.insert(schema.projects).values({id:project,name:'Execution settings',description:''});
  await db.insert(schema.members).values([{project,user:'export-owner',role:'owner'},{project,user:'export-editor',role:'viewer'}]);
  const configuration={tests:[{name:'Answer',input:'private marker',expected:'42',mode:'exact'}],presets:[]};
  provider.actor='export-owner';
  expect((await workspaceExecutionSettings(project,'private',{revision:0,configuration})).data?.revision).toBe(1);
  provider.actor='export-editor';
  expect((await workspaceExecutionSettings(project,'private')).data?.configuration.tests).toEqual([]);
  expect(await workspaceExecutionSettings(project,'shared',{revision:0,configuration})).toHaveProperty('error');
  provider.actor='export-owner';
  const copies=await Promise.all([workspaceExecutionSettings(project,'shared',{revision:0,configuration}),
    workspaceExecutionSettings(project,'shared',{revision:0,configuration})]);
  expect(copies.filter(result=>result.data?.revision===1)).toHaveLength(1);
  expect(copies.filter(result=>result.error?.includes('changed'))).toHaveLength(1);
  provider.actor='export-editor';
  expect((await workspaceExecutionSettings(project,'shared')).data?.configuration.tests[0]?.expected).toBe('42');
  await db.delete(schema.members).where(eq(schema.members.user,'export-editor'));
  expect(await workspaceExecutionSettings(project,'shared')).toHaveProperty('error');
  provider.actor='export-owner';
});

test('shared ZIP replacement leaves live IDs intact and permits rename imports',async()=>{
  const key=crypto.randomUUID(),live=crypto.randomUUID();
  const previous=provider.actor;
  const owner='zip-fixture-owner',editor='zip-fixture-editor';
  await db.insert(schema.users).values([{id:owner,name:'Owner'},{id:editor,name:'Editor'}]);
  await db.insert(schema.projects).values({id:key,name:'Shared fixture',description:''});
  await db.insert(schema.members).values([{project:key,user:owner,role:'owner'},{project:key,user:editor,role:'editor'}]);
  await db.insert(schema.files).values({id:live,project:key,path:'program.ts'});
  const zip=new JSZip();
  zip.file('program.ts','export const fixture = true;');
  const bytes=await zip.generateAsync({type:'uint8array'});
  const request=(conflict:string)=>new Request('http://localhost/api?conflict='+conflict,{
    method:'POST',headers:{origin:'http://localhost'},body:new Uint8Array(bytes),
  });
  provider.actor=owner;
  try{
    expect(await mutateProject(key,{type:'file.delete',file:live})).toMatchObject({error:expect.stringContaining('unsaved edits')});
    expect(await mutateProject(key,{type:'file.bulkDelete',ids:[live]})).toMatchObject({error:expect.stringContaining('unsaved edits')});
    const blocked=await importProjectArchive(request('replace'),key);
    expect(blocked.status).toBe(409);
    expect((await blocked.json()).error).toContain('unsaved edits');
    expect(await db.query.files.findFirst({where:eq(files.id,live)})).toMatchObject({path:'program.ts',deletedAt:null});
    const safe=await importProjectArchive(request('rename'),key);
    expect(safe.status).toBe(201);
    expect((await db.select({path:files.path}).from(files).where(eq(files.project,key))).map(row=>row.path).sort())
      .toEqual(['program-import-1.ts','program.ts']);
  }finally{provider.actor=previous;}
});

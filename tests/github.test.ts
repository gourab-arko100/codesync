import {createHmac,randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {eq} from 'drizzle-orm';
import {afterAll,afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import * as schema from '@codesync/db/schema';
import type {Transaction} from '@codesync/db';
import {beginAuthorization,consumeAuthorization,protect,reveal} from '../apps/web/lib/github/auth';
import {diff,repository,safePath,sensitive,sha,threeWay} from '../apps/web/lib/github/provider';
import {prepareCommit,push} from '../apps/web/lib/github/sync';
import {linkRepository} from '../apps/web/lib/github/repositories';
import {textState} from '../apps/web/lib/github/source';
import {updateGithubPolicy,githubBrowse,githubDisconnect,githubSettings,githubCompare,githubImport,githubPreview,githubPull,githubPullPreview,githubPush,githubStage,githubStatus} from '../apps/web/lib/github/actions';
import {POST as webhook} from '../apps/web/app/api/github/webhook/route';

const fixture=vi.hoisted(()=>({actor:'git-owner',db:()=>{throw new Error('Fixture unavailable');}} as {actor:string;db:()=>unknown}));
vi.mock('@codesync/db',async load=>({...await load<typeof import('@codesync/db')>(),database:()=>fixture.db()}));
vi.mock('../apps/web/lib/session',()=>({session:async()=>({id:fixture.actor})}));
const pg=new PGlite(),db=drizzle(pg,{schema});
fixture.db=()=>db;
const owner='git-owner',viewer='git-viewer',project=crypto.randomUUID();
const key=randomBytes(32);
const base='1'.repeat(40),treeBase='2'.repeat(40),commit='3'.repeat(40),treeModified='4'.repeat(40),revised='5'.repeat(40),treeRevised='6'.repeat(40);
const original=Buffer.from('export const value = 1;\n'),updated=Buffer.from('export const value = 2;\n'),added=Buffer.from('# Documentation\n');
const content=new Map([[sha(original),original],[sha(updated),updated],[sha(added),added]]);
const meta={id:44,name:'fixture',full_name:'account/fixture',private:false,default_branch:'main',permissions:{push:true},archived:false,license:{spdx_id:'MIT'}};
const ref={slug:'account/fixture',reference:'main',installation:10};
let head=base,deny=false,updates=0,expire=false;
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const tx=<T,>(fn:(db:Transaction)=>Promise<T>)=>db.transaction(t=>fn(t as unknown as Transaction));
const serve=async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(input instanceof Request?input.url:String(input));
  const path=url.pathname;
  const method=init?.method??'GET';
  const token=new Headers(init?.headers).get('authorization');
  const info={...meta,private:expire};
  if(path==='/login/oauth/access_token'){
    const form=new URLSearchParams(String(init?.body));
    return form.get('refresh_token')==='old-fixture-refresh'?json({access_token:'new-fixture-access',refresh_token:'new-fixture-refresh',expires_in:28800}):json({error:'invalid_grant'},401);
  }
  if(path==='/user/installations')return json({installations:[{id:10,account:{login:'account'},permissions:{contents:'write'}}]});
  if(path==='/user/installations/10/repositories')return json({repositories:token?[info]:[]});
  if(path==='/repos/account/fixture')return json(info);
  if(path.endsWith('/branches/main'))return json({commit:{sha:head}});
  if(path.includes('/commits/')){
    const requested=path.split('/').at(-1);
    const revision=requested==='main'?head:requested;
    return json({sha:revision,commit:{tree:{sha:revision===base?treeBase:revision===commit?treeModified:treeRevised}}});
  }
  if(path.includes('/git/trees/')&&method==='GET'){
    const selected=path.split('/').at(-1);
    const values=selected===treeModified?[['src/main.ts',updated]]:selected===treeRevised?[['src/main.ts',updated],['docs/readme.md',added]]:[['src/main.ts',original]];
    return json({truncated:false,tree:values.map(([path,data])=>({path,type:'blob',mode:'100644',size:(data as Buffer).length,sha:sha(data as Buffer)}))});
  }
  if(path.includes('/git/blobs/')&&method==='GET'){
    const bytes=content.get(path.split('/').at(-1)!);
    return bytes?json({size:bytes.length,encoding:'base64',content:bytes.toString('base64')}):json({},404);
  }
  if(path.endsWith('/git/blobs')&&method==='POST'){
    const bytes=Buffer.from(JSON.parse(String(init?.body)).content,'base64');content.set(sha(bytes),bytes);return json({sha:sha(bytes)},201);
  }
  if(path.endsWith('/git/trees')&&method==='POST')return json({sha:treeModified},201);
  if(path.endsWith('/git/commits')&&method==='POST')return json({sha:commit},201);
  if(path.includes('/git/ref/')&&method==='GET')return json({object:{sha:head}});
  if(path.includes('/git/refs/')&&method==='PATCH'){
    updates++;
    const body=JSON.parse(String(init?.body));expect(body.force).toBe(false);
    if(deny)return json({message:'Protected branch'},422);
    head=body.sha;return json({object:{sha:head}});
  }
  return json({message:'Unknown fixture route '+path},404);
};

beforeAll(async()=>{
  const folder=new URL('../packages/db/drizzle/',import.meta.url);
  for(const name of (await readdir(folder)).filter(name=>name.endsWith('.sql')).sort())await pg.exec(await readFile(new URL(name,folder),'utf8'));
  await db.insert(schema.users).values([{id:owner,name:'Git owner'},{id:viewer,name:'Other'}]);
  await db.insert(schema.projects).values({id:project,name:'Fixture',description:''});
  await db.insert(schema.members).values([{project,user:owner,role:'owner'},{project,user:viewer,role:'viewer'}]);
  await db.insert(schema.githubAccounts).values({user:owner,providerId:'77',login:'account',access:protect('github-fixture-access',key,'access:'+owner),
    refresh:protect('github-fixture-refresh',key,'refresh:'+owner),expires:new Date(Date.now()+3600000)});
},20000);
beforeEach(()=>{
  fixture.actor=owner;
  for(const [name,value] of Object.entries({GITHUB_ENABLED:'true',GITHUB_CLIENT_ID:'fixture-app',GITHUB_CLIENT_SECRET:'fixture-secret',GITHUB_APP_SLUG:'codesync-fixture',
    GITHUB_CALLBACK_URL:'https://codesync.example/api/github/callback',GITHUB_TOKEN_ENCRYPTION_KEY:key.toString('base64'),GITHUB_WEBHOOK_SECRET:'fixture-webhook'}))vi.stubEnv(name,value);
  vi.stubGlobal('fetch',vi.fn(serve));
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
afterAll(()=>pg.close());

test('GitHub OAuth state is account-bound, expiring and consumed once',async()=>{
  const authorization=await tx(t=>beginAuthorization(t,owner));
  expect(authorization.origin).toBe('https://github.com');
  expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
  const value=authorization.searchParams.get('state')!;
  await expect(tx(t=>consumeAuthorization(t,viewer,value))).rejects.toThrow('expired');
  expect(await tx(t=>consumeAuthorization(t,owner,value))).toHaveLength(43);
  await expect(tx(t=>consumeAuthorization(t,owner,value))).rejects.toThrow('expired');
  const encrypted=protect('fixture',key,'access:'+owner);
  expect(encrypted).not.toContain('fixture');
  expect(()=>reveal(encrypted,key,'access:'+viewer)).toThrow();
  vi.stubEnv('GITHUB_ENABLED','false');
  await expect(tx(t=>beginAuthorization(t,owner))).rejects.toThrow('disabled');
});

test('repository previews and imports preserve nested content and scope private access',async()=>{
  head=base;expire=false;
  const preview=(await githubPreview({slug:ref.slug})).data!;
  expect(preview).toMatchObject({head:base,paths:['src/main.ts'],license:'MIT'});
  const imported=(await githubImport({slug:ref.slug},preview.head)).data!;
  expect((await db.select().from(schema.files).where(eq(schema.files.project,imported)))[0].path).toBe('src/main.ts');
  expire=true;
  expect(await githubPreview({slug:ref.slug})).toHaveProperty('error');
  fixture.actor=viewer;
  expect(await githubPreview(ref)).toHaveProperty('error');
  fixture.actor=owner;
  expect((await githubPreview(ref)).data?.private).toBe(true);
  expire=false;
});

test('staged bytes remain stable and branch updates are confirmed and non-force',async()=>{
  head=base;
  await db.insert(schema.files).values({project,path:'src/main.ts',state:textState(updated.toString())});
  await tx(t=>linkRepository(t,owner,project,ref,base));
  fixture.actor=viewer;expect(await githubStatus(project)).toHaveProperty('error');fixture.actor=owner;
  expect((await githubStage(project,['src/main.ts'])).data).toBe(true);
  await db.update(schema.files).set({state:textState('Newer saved content')}).where(eq(schema.files.project,project));
  expect((await githubCompare(project,'src/main.ts')).data).toMatchObject({staged:updated.toString(),local:'Newer saved content'});
  const prepared=await tx(t=>prepareCommit(t,owner,project,'Fixture change'));
  expect(head).toBe(base);
  deny=true;expect((await tx(t=>push(t,owner,project,prepared))).state).toBe('rejected');
  deny=false;head=revised;
  expect(await githubPush(project,prepared)).toHaveProperty('error',expect.stringContaining('remote head'));
  head=base;
  expect((await githubPush(project,prepared)).data?.state).toBe('pushed');
  expect(head).toBe(commit);
  const count=updates;
  expect((await githubPush(project,prepared)).data?.state).toBe('pushed');
  expect(updates).toBe(count);
});

test('pull applies reviewed additions, saves a checkpoint and preserves local edits',async()=>{
  head=revised;
  const preview=(await githubPullPreview(project)).data!;
  expect(preview.changes).toMatchObject([{path:'docs/readme.md',conflict:false}]);
  expect(await githubPull(project,{identity:'0'.repeat(64),choices:{}})).toHaveProperty('error',expect.stringContaining('changed'));
  expect((await githubPull(project,{identity:preview.identity,choices:{}})).data).toBe(revised);
  const rows=await db.select().from(schema.files).where(eq(schema.files.project,project));
  expect(rows.map(row=>row.path)).toContain('docs/readme.md');
  expect((await githubCompare(project,'src/main.ts')).data?.local).toBe('Newer saved content');
  expect((await db.select().from(schema.projectSnapshots).where(eq(schema.projectSnapshots.project,project)))[0]?.name).toBe('Before GitHub pull');
});


test('manual conflicts require fresh source, reject shared replacements and retire replaced document IDs',async()=>{
  head=base;
  const preview=(await githubPullPreview(project)).data!;
  expect(preview.changes.find(item=>item.path==='src/main.ts')?.conflict).toBe(true);
  expect(await githubPull(project,{identity:preview.identity,choices:{}})).toHaveProperty('error',expect.stringContaining('Resolve'));
  const [originalFile]=await db.select().from(schema.files).where(eq(schema.files.project,project)).then(rows=>rows.filter(row=>row.path==='src/main.ts'));
  await db.update(schema.members).set({role:'editor'}).where(eq(schema.members.user,viewer));
  const input={identity:preview.identity,choices:{'src/main.ts':{choice:'manual',text:'export const combined = true;\n'},'docs/readme.md':{choice:'local'}}};
  expect(await githubPull(project,input)).toHaveProperty('error',expect.stringContaining('shared project'));
  await db.update(schema.members).set({role:'viewer'}).where(eq(schema.members.user,viewer));
  expect((await githubPull(project,input)).data).toBe(base);
  expect((await db.select().from(schema.files).where(eq(schema.files.id,originalFile.id)))).toHaveLength(0);
  expect((await githubCompare(project,'src/main.ts')).data?.local).toBe('export const combined = true;\n');
});

test('signed webhook delivery matches linked repository and is deduplicated',async()=>{
  const valid={installation:{id:10},repository:{id:44},ref:'refs/heads/main',after:commit};
  const request=(payload:unknown,id:string,good=true,event='push')=>{
    const body=JSON.stringify(payload);
    return webhook(new Request('https://codesync.example/api/github/webhook',{method:'POST',body,headers:{'x-github-delivery':id,'x-github-event':event,
      'x-hub-signature-256':'sha256='+(good?createHmac('sha256','fixture-webhook').update(body).digest('hex'):'0'.repeat(64))}}));
  };
  expect((await request(valid,'invalid-delivery',false)).status).toBe(401);
  expect((await request({...valid,repository:{id:999}},'unrelated-delivery')).status).toBe(204);
  expect((await request(valid,'verified-delivery')).status).toBe(204);
  expect((await request({...valid,after:revised},'verified-delivery')).status).toBe(204);
  expect((await db.select().from(schema.githubLinks).where(eq(schema.githubLinks.project,project)))[0].remote).toBe(commit);
  expect((await request({action:'revoked',sender:{id:77}},'revoked-delivery',true,'github_app_authorization')).status).toBe(204);
  expect(await githubStatus(project)).toHaveProperty('error');
});

test('path, secrets and three-way comparisons are deterministic',()=>{
  expect(()=>repository('https://github.com.evil.example/account/repo')).toThrow();
  expect(safePath('../secret')).toBe(false);
  expect(safePath('src/CON.txt')).toBe(false);
  expect(sensitive('.env.production',Buffer.from('fake'))).toBe(true);
  expect(sensitive('.env.example',Buffer.from('TOKEN=placeholder'))).toBe(false);
  const tree=(value:Buffer)=>({'a.ts':{sha:sha(value),mode:'100644'}});
  expect(diff(tree(original),tree(updated))[0].change).toBe('modified');
  expect(threeWay(tree(original),tree(updated),{})[0]).toMatchObject({change:'deleted',conflict:true});
  const entry=tree(original)['a.ts'];
  expect(threeWay({}, {'Sources':entry,'README.md':entry}, {'sources/a.ts':entry,'readme.md':entry})).toMatchObject([
    {path:'readme.md',conflict:true,collisionPaths:['README.md']},
    {path:'sources/a.ts',conflict:true,collisionPaths:['Sources']},
  ]);
  expect(threeWay({'Sources':entry},{'Sources':entry},{'sources/a.ts':entry})[1]).toMatchObject({conflict:false,collisionPaths:[]});
});

test('expired user authorization rotates encrypted tokens and disconnect preserves linked projects',async()=>{
  await db.insert(schema.githubAccounts).values({user:owner,providerId:'77',login:'account',
    access:protect('old-fixture-access',key,'access:'+owner),refresh:protect('old-fixture-refresh',key,'refresh:'+owner),expires:new Date(0)});
  const hidden=await githubSettings();
  expect(JSON.stringify(hidden)).not.toContain('old-fixture');
  expect((await githubBrowse(10)).data?.repositories[0]?.slug).toBe('account/fixture');
  const [credential]=await db.select().from(schema.githubAccounts).where(eq(schema.githubAccounts.user,owner));
  expect(reveal(credential.access,key,'access:'+owner)).toBe('new-fixture-access');
  expect(reveal(credential.refresh,key,'refresh:'+owner)).toBe('new-fixture-refresh');
  expect((await githubDisconnect()).data).toBe(true);
  expect((await db.select().from(schema.projects).where(eq(schema.projects.id,project)))).toHaveLength(1);
  expect(await githubStatus(project)).toHaveProperty('error');
});

test('operator GitHub pause blocks provider calls and preserves account disconnection',async()=>{
  expect(await updateGithubPolicy({enabled:false,reason:'Testing the pause'})).toHaveProperty('error');
  await db.update(schema.users).set({platformRole:'administrator'}).where(eq(schema.users.id,owner));
  expect((await updateGithubPolicy({enabled:false,reason:'Testing the pause'})).data).toBe(true);
  const calls=vi.mocked(fetch).mock.calls.length;
  expect(await githubPreview({slug:ref.slug})).toHaveProperty('error',expect.stringContaining('paused'));
  expect(vi.mocked(fetch).mock.calls.length).toBe(calls);
  expect((await githubSettings()).data?.enabled).toBe(false);
  expect((await githubDisconnect()).data).toBe(true);
  expect((await updateGithubPolicy({enabled:true,reason:'Restore tests'})).data).toBe(true);
});

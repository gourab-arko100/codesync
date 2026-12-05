import {readFile,readdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {and,eq} from 'drizzle-orm';
import {afterAll,beforeAll,expect,test,vi} from 'vitest';
import WebSocket from 'ws';
import * as schema from '@codesync/db/schema';
import type {Transaction} from '@codesync/db';

const fixture=vi.hoisted(()=>({actor:'editor-g',db:()=>{throw new Error('Fixture unavailable');}} as {actor:string;db:()=>unknown}));
vi.mock('@codesync/db',async load=>({...await load<typeof import('@codesync/db')>(),database:()=>fixture.db()}));
vi.mock('../apps/web/lib/session',()=>({session:async()=>({id:fixture.actor})}));
import {changePlatform,changeNotice,loadNotices,loadPlatform} from '../apps/web/lib/platform-actions';
import {submitReport} from '../apps/web/lib/platform-report';
import {finalizeAccountDeletion,maintainPlatform,noticeDestination,platformActor,prepareAccountDeletion,retryStorageCleanup,stageStorageCleanup} from '@codesync/db';
import {notificationServer} from '../apps/realtime/src/notifications';

const pg=new PGlite();
const db=drizzle(pg,{schema});
fixture.db=()=>db;
const admin='admin-g',moderator='mod-g',editor='editor-g',outsider='outside-g',superUser='user_Trusted1';
const project=crypto.randomUUID();
const tx=<T,>(run:(transaction:Transaction)=>Promise<T>)=>db.transaction(transaction=>run(transaction as unknown as Transaction));
beforeAll(async()=>{
  const dir=new URL('../packages/db/drizzle/',import.meta.url);
  for(const file of (await readdir(dir)).filter(item=>item.endsWith('.sql')).sort())await pg.exec(await readFile(new URL(file,dir),'utf8'));
  await db.insert(schema.users).values([
    {id:admin,name:'Administrator',platformRole:'administrator'},{id:moderator,name:'Moderator',platformRole:'moderator'},
    {id:editor,name:'Editor',username:'editor'},{id:outsider,name:'Outside'},{id:superUser,name:'Bootstrap'},
  ]);
  await db.insert(schema.projects).values({id:project,name:'Private workspace',description:''});
  await db.insert(schema.members).values([{project,user:admin,role:'owner'},{project,user:editor,role:'editor'}]);
},20000);
afterAll(()=>pg.close());

test('server-only bootstrap grants super privileges and rejects escalation or bootstrap demotion',async()=>{
  vi.stubEnv('CODESYNC_SUPER_ADMIN_IDS',superUser);
  try {
    expect((await tx(transaction=>platformActor(transaction,superUser,'super'))).role).toBe('super');
    fixture.actor=editor;
    expect(await changePlatform({type:'role',target:editor,role:'administrator',reason:'Invalid promotion'})).toHaveProperty('error');
    fixture.actor=superUser;
    expect(await changePlatform({type:'role',target:superUser,role:'user',reason:'Unsafe demotion'})).toHaveProperty('error');
    expect((await changePlatform({type:'role',target:outsider,role:'moderator',reason:'Assign scoped review'})).data).toBe('ok');
    expect((await tx(transaction=>platformActor(transaction,outsider,'moderator'))).role).toBe('moderator');
  }finally{vi.unstubAllEnvs();}
});

test('durable notices deduplicate committed events and scope reads, mutations, and stale resource navigation',async()=>{
  const [chat]=await db.select().from(schema.conversations).where(eq(schema.conversations.project,project));
  const nonce=crypto.randomUUID();
  await db.insert(schema.messages).values({author:admin,project,conversation:chat.id,nonce,body:'@editor private text'});
  await db.insert(schema.messages).values({author:admin,project,conversation:chat.id,nonce,body:'@editor private text'}).onConflictDoNothing();
  fixture.actor=editor;
  const feed=(await loadNotices(1,'mention',false)).data!;
  expect(feed.rows).toHaveLength(1);
  expect(JSON.stringify(feed)).not.toContain('private text');
  const target=feed.rows[0].id;
  expect((await changeNotice({type:'state',ids:[target],action:'read'})).data).toBe('ok');
  expect((await loadNotices(1,'mention',true)).data?.rows).toHaveLength(0);
  expect((await changeNotice({type:'state',ids:[target],action:'unread'})).data).toBe('ok');
  fixture.actor=outsider;
  expect(await changeNotice({type:'open',notice:target})).toHaveProperty('error');
  await changeNotice({type:'state',ids:[target],action:'dismiss'});
  fixture.actor=admin;
  expect((await changePlatform({type:'project',project,quarantine:true,reason:'Investigation requested'})).data).toBe('ok');
  await expect(tx(transaction=>noticeDestination(transaction,editor,target))).rejects.toThrow('no longer available');
  expect((await changePlatform({type:'project',project,quarantine:false,reason:'Investigation complete'})).data).toBe('ok');
  fixture.actor=editor;
  expect((await changeNotice({type:'open',notice:target})).data).toBe('/messages?conversation='+chat.id);
});

test('project muting and deadline preferences govern reminder jobs and repeated runs',async()=>{
  fixture.actor=editor;
  await changeNotice({type:'preferences',disabled:[],reminderDays:3,desktop:false,quietStart:20,quietEnd:7});
  await changeNotice({type:'mute',project,enabled:true});
  const [task]=await db.insert(schema.tasks).values({project,title:'Upcoming task',deadline:'2030-03-02'}).returning();
  await db.insert(schema.taskAssignments).values({task:task.id,user:editor});
  const now=new Date('2030-03-01T12:00:00Z');
  expect(await tx(t=>maintainPlatform(t,'reminders',true,now))).toMatchObject({reminders:0});
  await changeNotice({type:'mute',project,enabled:false});
  expect(await tx(t=>maintainPlatform(t,'reminders',true,now))).toMatchObject({reminders:1});
  expect((await loadNotices(1,'deadline',false)).data?.rows).toHaveLength(0);
  expect(await tx(t=>maintainPlatform(t,'reminders',false,now))).toMatchObject({reminders:1});
  expect(await tx(t=>maintainPlatform(t,'reminders',false,now))).toMatchObject({reminders:0});
});

test('moderation queues do not return evidence or reporter identity before an audited review',async()=>{
  fixture.actor=editor;
  expect(await submitReport({kind:'project',target:project,category:'spam',description:'Review this project'})).toHaveProperty('ok');
  const [chat]=await db.insert(schema.conversations).values({firstUser:admin,secondUser:editor,requester:admin}).returning();
  const [message]=await db.insert(schema.messages).values({author:admin,conversation:chat.id,nonce:crypto.randomUUID(),body:'Selected evidence only'}).returning();
  await db.insert(schema.messageReports).values({message:message.id,user:editor,reason:'Harassment incident'});
  const [report]=await db.select().from(schema.abuseReports).where(eq(schema.abuseReports.target,message.id));
  expect(await loadPlatform('reports',1,'')).toHaveProperty('error');
  fixture.actor=moderator;
  const queue=await loadPlatform('reports',1,'');
  expect(JSON.stringify(queue)).not.toContain('Selected evidence only');
  expect(JSON.stringify(queue)).not.toContain('"reporter"');
  expect((await changePlatform({type:'evidence',report:report.id,reason:'Review selected incident'})).data).toBe('Selected evidence only');
  expect((await changePlatform({type:'report',report:report.id,status:'resolved',priority:'high',assign:true,reason:'Review resolved'})).data).toBe('ok');
  const audits=await db.select().from(schema.platformAudit).where(eq(schema.platformAudit.target,report.id));
  expect(audits.map(item=>item.action)).toEqual(expect.arrayContaining(['report.evidence','report.resolved']));
  expect(JSON.stringify(audits)).not.toContain('Selected evidence only');
});

test('suspension and restoration change platform access without deleting account data',async()=>{
  fixture.actor=admin;
  const overview=(await loadPlatform('overview',1,'')).data;
  expect(overview?.metrics?.registered).toBeGreaterThanOrEqual(5);
  expect(JSON.stringify(overview)).not.toContain('Selected evidence only');
  expect((await changePlatform({type:'account',target:editor,operation:'suspend',reason:'Test access suspension'})).data).toBe('ok');
  await expect(tx(t=>platformActor(t,editor))).rejects.toThrow('Access unavailable');
  expect((await changePlatform({type:'account',target:editor,operation:'restore',reason:'Test access restoration'})).data).toBe('ok');
  expect((await tx(t=>platformActor(t,editor))).account.name).toBe('Editor');
});

test('retention dry-run preserves rows and cleanup is safe to repeat',async()=>{
  const now=new Date('2034-01-01T00:00:00Z');
  await db.insert(schema.invites).values({project,hash:'test-expired-invitation',role:'viewer',expiresAt:new Date('2030-01-01T00:00:00Z')});
  expect((await tx(t=>maintainPlatform(t,'retention',true,now))).expiredInvitations).toBe(1);
  expect(await db.select().from(schema.invites).where(eq(schema.invites.hash,'test-expired-invitation'))).toHaveLength(1);
  expect((await tx(t=>maintainPlatform(t,'retention',false,now))).expiredInvitations).toBe(1);
  expect((await tx(t=>maintainPlatform(t,'retention',false,now))).expiredInvitations).toBe(0);
});

test('storage reconciliation preserves Trash references and retries failed object deletes',async()=>{
  const past=new Date('2020-01-01T00:00:00Z');
  const [kept,orphan]=await db.insert(schema.assets).values([
    {project,url:'https://example.invalid/retained',mime:'image/png',size:20,createdAt:past},
    {project,url:'https://example.invalid/orphan',mime:'image/png',size:20,createdAt:past},
  ]).returning();
  await db.insert(schema.files).values({project,path:'trash.png',asset:kept.id,deletedAt:past});
  expect((await tx(t=>stageStorageCleanup(t,true))).assets).toBe(1);
  expect(await db.select().from(schema.assets)).toHaveLength(2);
  expect((await tx(t=>stageStorageCleanup(t,false))).queued).toBe(1);
  expect(await db.select().from(schema.assets).where(eq(schema.assets.id,kept.id))).toHaveLength(1);
  const remove=vi.fn(async()=>{throw new Error('provider unavailable');});
  expect(await tx(t=>retryStorageCleanup(t,remove))).toBe('failed');
  expect(remove).toHaveBeenCalledWith(orphan.url);
  expect(await tx(t=>retryStorageCleanup(t,remove))).toBe('empty');
});

test('account deletion protects project ownership and anonymizes eligible members idempotently',async()=>{
  await expect(tx(t=>prepareAccountDeletion(t,admin))).rejects.toThrow('Transfer ownership');
  const id='delete-g';
  await db.insert(schema.users).values({id,name:'Private name',username:'deleteme',biography:'Private bio'});
  await db.insert(schema.members).values({project,user:id,role:'viewer'});
  await tx(t=>prepareAccountDeletion(t,id));
  await expect(tx(t=>platformActor(t,id))).rejects.toThrow('Access unavailable');
  await tx(t=>finalizeAccountDeletion(t,id,new Date()));
  await tx(t=>finalizeAccountDeletion(t,id,new Date()));
  const [account]=await db.select().from(schema.users).where(eq(schema.users.id,id));
  expect(account).toMatchObject({name:'Deleted account',username:null,biography:''});
  expect(await db.select().from(schema.members).where(and(eq(schema.members.project,project),eq(schema.members.user,id)))).toHaveLength(0);
  expect(await db.select().from(schema.platformAudit).where(and(eq(schema.platformAudit.target,id),eq(schema.platformAudit.action,'account.deletion-completed')))).toHaveLength(1);
});

test('loopback notification subscriptions recover state and reject expired tokens without cross-account payloads',async()=>{
  const server=createServer();
  const sockets=notificationServer('fixture-key',['http://localhost'],
    (()=>db) as unknown as Parameters<typeof notificationServer>[2],
    (async(token:string)=>({sub:editor,exp:Math.floor(Date.now()/1000)+(token==='expired'?-1:30)})));
  server.on('upgrade',(request,socket,head)=>sockets.handleUpgrade(request,socket,head,ws=>sockets.emit('connection',ws,request)));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const address=server.address();
  if(!address||typeof address==='string')throw new Error('No loopback address');
  const url='ws://127.0.0.1:'+address.port;
  try{
    const get=()=>new Promise<Record<string,unknown>>((resolve,reject)=>{
      const client=new WebSocket(url);
      client.on('open',()=>client.send(JSON.stringify({token:'fixture'})));
      client.once('error',reject);
      client.once('message',payload=>{client.close();resolve(JSON.parse(payload.toString()));});
    });
    const initial=await get(),recovered=await get();
    expect(recovered).toEqual(initial);
    expect(Object.keys(initial).sort()).toEqual(['revision','type','unread']);
    const code=await new Promise<number>((resolve,reject)=>{
      const client=new WebSocket(url);
      client.on('open',()=>client.send(JSON.stringify({token:'expired'})));
      client.once('error',reject);
      client.once('close',resolve);
    });
    expect(code).toBe(1008);
    vi.stubEnv('CODESYNC_STAGING_MODE','true');
    vi.stubEnv('CODESYNC_STAGING_USER_IDS',admin);
    try{
      const unlisted=await new Promise<number>((resolve,reject)=>{
        const client=new WebSocket(url);
        client.on('open',()=>client.send(JSON.stringify({token:'fixture'})));
        client.once('error',reject);
        client.once('message',()=>{client.terminate();reject(new Error('Unlisted account received a notification'));});
        client.once('close',resolve);
      });
      expect(unlisted).toBe(1008);
    }finally{vi.unstubAllEnvs();}
    const revoked=await new Promise<number>((resolve,reject)=>{
      const client=new WebSocket(url);
      client.on('open',()=>client.send(JSON.stringify({token:'fixture'})));
      client.once('error',reject);
      client.once('close',resolve);
      client.once('message',()=>{void db.update(schema.users).set({disabledAt:new Date()}).where(eq(schema.users.id,editor)).catch(reject);});
    });
    expect(revoked).toBe(1008);
    await db.update(schema.users).set({disabledAt:null}).where(eq(schema.users.id,editor));
  }finally{
    for(const socket of sockets.clients)socket.terminate();
    sockets.close();
    await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
},10000);

test('out-of-band owner deletion keeps the project quarantined until audited ownership recovery',async()=>{
  const former='former-owner-g',projectId=crypto.randomUUID();
  await db.insert(schema.users).values({id:former,name:'Former owner'});
  await db.insert(schema.projects).values({id:projectId,name:'Recovery fixture',description:''});
  await db.insert(schema.members).values([{project:projectId,user:former,role:'owner'},{project:projectId,user:editor,role:'editor'}]);
  await tx(t=>finalizeAccountDeletion(t,former,new Date()));
  fixture.actor=admin;
  expect(await changePlatform({type:'project',project:projectId,quarantine:false,reason:'Unsafe early restore'})).toMatchObject({error:expect.stringContaining('eligible owner')});
  vi.stubEnv('CODESYNC_SUPER_ADMIN_IDS',superUser);
  try{
    fixture.actor=superUser;
    expect((await changePlatform({type:'recover-owner',project:projectId,target:editor,reason:'Existing member accepted ownership'})).data).toBe('ok');
    expect((await changePlatform({type:'project',project:projectId,quarantine:false,reason:'Verified restored ownership'})).data).toBe('ok');
  }finally{vi.unstubAllEnvs();}
  const [newOwner]=await db.select().from(schema.members).where(and(eq(schema.members.project,projectId),eq(schema.members.role,'owner')));
  expect(newOwner.user).toBe(editor);
});

test('maintenance prunes old AI usage and expired GitHub states without touching active quota records',async()=>{
  const now=new Date();
  const cutoff=new Date(now.getTime()-400*86400000);
  await db.insert(schema.aiUsage).values([{owner:editor,nonce:crypto.randomUUID(),feature:'assistant',status:'success',createdAt:cutoff},
    {owner:editor,nonce:crypto.randomUUID(),feature:'assistant',status:'success',createdAt:now}]);
  await db.insert(schema.githubOAuthStates).values([{user:editor,hash:'expired-fixture',verifier:'fixture',expires:cutoff},
    {user:editor,hash:'valid-fixture',verifier:'fixture',expires:new Date(now.getTime()+60000)}]);
  expect(await tx(t=>maintainPlatform(t,'retention',true,now))).toMatchObject({oldAiUsage:1,expiredGithubStates:1});
  expect(await tx(t=>maintainPlatform(t,'retention',false,now))).toMatchObject({oldAiUsage:1,expiredGithubStates:1});
  expect(await tx(t=>maintainPlatform(t,'retention',false,now))).toMatchObject({oldAiUsage:0,expiredGithubStates:0});
  expect((await db.select().from(schema.aiUsage)).some(row=>row.createdAt.getTime()===now.getTime())).toBe(true);
  expect((await db.select().from(schema.githubOAuthStates)).map(row=>row.hash)).toContain('valid-fixture');
});

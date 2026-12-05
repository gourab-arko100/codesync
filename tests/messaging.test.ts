import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {eq} from 'drizzle-orm';
import {createServer} from 'node:http';
import {WebSocket} from 'ws';
import {afterAll,beforeAll,expect,test,vi} from 'vitest';

const injected=vi.hoisted(()=>({database:()=>{throw new Error('Fixture not installed');}} as {database:()=>unknown}));
vi.mock('@codesync/db',async importOriginal=>{
  const actual=await importOriginal<typeof import('@codesync/db')>();
  return {...actual,database:()=>injected.database()};
});
vi.mock('@clerk/backend',()=>({
  verifyToken:async(token:string)=>{
    if(token.startsWith('stale-'))return {sub:token.slice(6),exp:Math.floor(Date.now()/1000)-1};
    if(!token.startsWith('fixture-'))throw new Error('Rejected test token');
    return {sub:token.slice(8),exp:Math.floor(Date.now()/1000)+30};
  },
}));

import * as schema from '@codesync/db/schema';
import {allowDiscovery,applyChatCommand,chatHistory,listChats,ChatError,type Transaction,type ChatCommand} from '@codesync/db';
import {messagingFrame,sendChatInput} from '@codesync/shared';
import {messagingServer} from '../apps/realtime/src/messaging';

const pg=new PGlite();
const db=drizzle(pg,{schema});
injected.database=()=>db;
const project=crypto.randomUUID();
const secondProject=crypto.randomUUID();
const file=crypto.randomUUID();
const foreignFile=crypto.randomUUID();
const users={owner:'owner-fixture',viewer:'viewer-fixture',peer:'direct-fixture',outsider:'outside-fixture'};
const tx=<T>(callback:(value:Transaction)=>Promise<T>)=>db.transaction(value=>callback(value as unknown as Transaction));
const command=(user:string,command:ChatCommand)=>tx(value=>applyChatCommand(value,user,command));
const history=(user:string,key:string,search?:string)=>tx(value=>chatHistory(value,user,key,{search}));
const send=(user:string,key:string,body:string,nonce=crypto.randomUUID())=>command(user,{type:'send',data:{conversation:key,nonce,body,attachments:[]}});
const http=createServer();
const fixtureOrigin='http://localhost:3000';
const service=messagingServer('fixture-key',[fixtureOrigin]);
let endpoint='';
beforeAll(async()=>{
  const folder=new URL('../packages/db/drizzle/',import.meta.url);
  for(const name of (await readdir(folder)).filter(name=>name.endsWith('.sql')).sort()){
    if(name.startsWith('0003')){
      for(const [id,key] of Object.entries(users))await pg.query('insert into users (id,name) values ($1,$2)',[key,id]);
      await pg.query("insert into projects (id,name,description) values ($1,'Team',''),($2,'Separate','')",[project,secondProject]);
      await pg.query("insert into members values ($1,$2,'owner'),($1,$3,'viewer')",[project,users.owner,users.viewer]);
      await pg.query("insert into messages (project,author,nonce,body,created_at) values ($1,$2,$3,'Second legacy message','2024-02-03'),($1,$2,$4,'First legacy message','2024-02-02')",
        [project,users.owner,crypto.randomUUID(),crypto.randomUUID()]);
      await pg.query("insert into files(id,project,path) values ($1,$2,'main.ts'),($3,$4,'secret.ts')",[file,project,foreignFile,secondProject]);
    }
    await pg.exec(await readFile(new URL(name,folder),'utf8'));
  }
  http.on('upgrade',(request,socket,head)=>{
    if(request.headers.origin!==fixtureOrigin){socket.destroy();return;}
    service.handleUpgrade(request,socket,head,client=>service.emit('connection',client,request));
  });
  await new Promise<void>((resolve,reject)=>{http.once('error',reject);http.listen(0,'127.0.0.1',resolve);});
  const address=http.address();
  if(!address||typeof address==='string')throw new Error('Fixture listener unavailable');
  endpoint='ws://127.0.0.1:'+address.port;
},25000);
afterAll(async()=>{
  for(const socket of service.clients)socket.terminate();
  await new Promise<void>(resolve=>service.close(()=>resolve()));
  if(http.listening)await new Promise<void>(resolve=>http.close(()=>resolve()));
  await pg.close();
});

test('migration preserves legacy chat order and new project conversations',async()=>{
  expect((await history(users.owner,project)).messages.map(row=>row.body)).toEqual(['First legacy message','Second legacy message']);
  const id=crypto.randomUUID();
  await pg.query("insert into projects(id,name,description) values($1,'New','')",[id]);
  expect((await db.query.conversations.findFirst({where:eq(schema.conversations.id,id)}))?.project).toBe(id);
  await expect(history(users.outsider,project)).rejects.toMatchObject({status:404});
});

test('persisted project commands deduplicate, verify ownership, link file references and expose receipts',async()=>{
  const nonce=crypto.randomUUID();
  const a=await send(users.viewer,project,'<img src=x onerror=alert(1)> @owner',nonce);
  const retry=await send(users.viewer,project,'retry',nonce);
  expect(retry.ack).toEqual(a.ack);
  const message=a.ack!.id;
  await expect(command(users.owner,{type:'edit',conversation:project,message,body:'forged edit'})).rejects.toMatchObject({status:403});
  await expect(command(users.owner,{type:'delete',conversation:project,message})).rejects.toMatchObject({status:403});
  await expect(command(users.viewer,{type:'pin',conversation:project,message,enabled:true})).rejects.toMatchObject({status:403});
  await command(users.owner,{type:'pin',conversation:project,message,enabled:true});
  await command(users.owner,{type:'react',conversation:project,message,emoji:'👍',enabled:true});
  await command(users.owner,{type:'react',conversation:project,message,emoji:'👍',enabled:true});
  const literal=(await history(users.owner,project,'onerror')).messages[0];
  expect(literal.body).toContain('<img ');
  expect(literal.reactions).toHaveLength(1);
  expect(literal.pinnedAt).toBeTruthy();
  const draft={conversation:project,nonce:crypto.randomUUID(),body:'reply',reply:message,snippet:'print(15)',language:'python' as const,reference:file,attachments:[]};
  const result=await command(users.owner,{type:'send',data:draft});
  await expect(command(users.owner,{type:'send',data:{...draft,nonce:crypto.randomUUID(),reference:foreignFile}})).rejects.toMatchObject({status:404});
  const hit=(await history(users.viewer,project,'print(15)')).messages[0];
  expect(hit.referencePath).toBe('main.ts');expect(hit.replyId).toBe(message);
  await command(users.viewer,{type:'read',conversation:project,sequence:result.ack!.sequence});
  await command(users.viewer,{type:'read',conversation:project,sequence:0});
  expect((await history(users.owner,project)).receipts).toContainEqual({user:users.viewer,sequence:result.ack!.sequence});
  await command(users.viewer,{type:'edit',conversation:project,message,body:'edited'});
  expect((await history(users.owner,project,'edited')).messages[0].editedAt).toBeTruthy();
  await command(users.viewer,{type:'delete',conversation:project,message});
  expect((await history(users.owner,project)).messages.find(item=>item.id===message)?.body).toBe('');
});

test('direct requests enforce their participants, canonical pairs, blocking and settings',async()=>{
  const a=await command(users.owner,{type:'request',target:users.peer});
  const key=a.conversation!;
  expect((await command(users.peer,{type:'request',target:users.owner})).conversation).toBe(key);
  await expect(send(users.owner,key,'Before consent')).rejects.toMatchObject({status:404});
  await expect(command(users.owner,{type:'respond',conversation:key,decision:'accepted'})).rejects.toMatchObject({status:409});
  await command(users.peer,{type:'respond',conversation:key,decision:'accepted'});
  await expect(history(users.outsider,key)).rejects.toBeInstanceOf(ChatError);
  await command(users.owner,{type:'settings',conversation:key,muted:true,archived:true});
  expect((await listChats(users.owner,db as never)).find(row=>row.id===key)).toMatchObject({muted:true,archived:true});
  const message=await send(users.peer,key,'Private reply');
  expect((await history(users.owner,key)).messages[0].id).toBe(message.ack!.id);
  expect((await history(users.owner,project,'Private reply')).messages).toHaveLength(0);
  await command(users.owner,{type:'block',target:users.peer,enabled:true});
  await expect(send(users.peer,key,'Blocked')).rejects.toMatchObject({status:404});
  await expect(history(users.owner,key)).rejects.toMatchObject({status:404});
  await command(users.owner,{type:'block',target:users.peer,enabled:false});
  expect((await history(users.owner,key)).messages[0].body).toBe('Private reply');
  const cancelled=(await command(users.peer,{type:'request',target:users.viewer})).conversation!;
  await command(users.peer,{type:'respond',conversation:cancelled,decision:'cancelled'});
  const declined=(await command(users.outsider,{type:'request',target:users.viewer})).conversation!;
  await command(users.viewer,{type:'respond',conversation:declined,decision:'declined'});
  await expect(send(users.outsider,declined,'Denied')).rejects.toMatchObject({status:404});
});

test('staged attachments belong to one author and scope, and deleted messages withhold them',async()=>{
  const id=crypto.randomUUID();
  await pg.query("insert into message_attachments(id,conversation,\"user\",name,url,mime,size) values($1,$2,$3,'test.txt','https://fixture.private.blob.vercel-storage.com/test','text/plain',4)",
    [id,project,users.owner]);
  const data={conversation:project,nonce:crypto.randomUUID(),body:'',attachments:[id]};
  await expect(command(users.viewer,{type:'send',data})).rejects.toMatchObject({status:404});
  const attached=await command(users.owner,{type:'send',data});
  expect((await history(users.viewer,project)).messages.find(message=>message.id===attached.ack!.id)?.attachments).toContainEqual(
    expect.objectContaining({id,name:'test.txt',size:4}));
  await command(users.owner,{type:'delete',conversation:project,message:attached.ack!.id});
  expect((await history(users.viewer,project)).messages.find(message=>message.id===attached.ack!.id)?.attachments).toEqual([]);
});

test('bounded pages and monotonic cursors expose unread state without leaking other conversations',async()=>{
  const group=crypto.randomUUID();
  await pg.query("insert into projects(id,name,description) values($1,'History','')",[group]);
  await pg.query("insert into members values($1,$2,'owner'),($1,$3,'viewer')",[group,users.owner,users.viewer]);
  for(let i=0;i<33;i++)await pg.query(
    "insert into messages(project,author,nonce,body) values($1,$2,$3,$4)",[group,users.owner,crypto.randomUUID(),'row '+i]);
  const first=await history(users.viewer,group);
  expect(first.more).toBe(true);expect(first.messages.map(row=>row.body).at(-1)).toBe('row 32');
  const old=await tx(value=>chatHistory(value,users.viewer,group,{before:first.messages[0].sequence}));
  expect(old.messages.map(row=>row.body)).toEqual(['row 0','row 1','row 2']);
  await command(users.owner,{type:'edit',conversation:group,message:old.messages[0].id,body:'updated older row'});
  const window=await tx(value=>chatHistory(value,users.viewer,group,{windowSize:60}));
  expect(window.messages[0].body).toBe('updated older row');
  expect(window.more).toBe(false);
  expect((await listChats(users.viewer,db as never)).find(row=>row.id===group)?.unread).toBe(33);
  await command(users.viewer,{type:'read',conversation:group,sequence:first.messages.at(-1)!.sequence});
  expect((await listChats(users.viewer,db as never)).find(row=>row.id===group)?.unread).toBe(0);
});

type Frame={type:string;conversation?:string;id?:string;nonce?:string;active?:string[];messages?:{body:string;id:string}[]};
async function connect(user:string) {
  const ws=new WebSocket(endpoint,{origin:fixtureOrigin});
  const seen:Frame[]=[];
  ws.on('message',raw=>seen.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  const emit=(value:unknown)=>ws.send(JSON.stringify(value));
  const wait=(type:string)=>vi.waitFor(()=>{
    const i=seen.findIndex(item=>item.type===type);
    if(i<0)throw new Error(type+' missing: '+seen.map(item=>item.type).join(','));
    return seen.splice(i,1)[0];
  },{timeout:6000,interval:40});
  emit({type:'auth',token:'fixture-'+user});await wait('authenticated');
  return {ws,emit,wait};
}

test('loopback WebSocket authorizes subscriptions, acknowledges committed sends and synchronizes a reconnect',async()=>{
  const lead=await connect(users.owner);
  const peer=await connect(users.viewer);
  const outsider=await connect(users.outsider);
  try {
    outsider.emit({type:'subscribe',conversation:project});
    await outsider.wait('revoked');
    for(const client of [lead,peer]){client.emit({type:'subscribe',conversation:project});await client.wait('subscribed');}
    lead.emit({type:'send',data:{conversation:project,nonce:crypto.randomUUID(),body:'Socket round trip'}});
    const ack=await lead.wait('ack');
    expect((await history(users.owner,project)).messages.some(row=>row.id===ack.id)).toBe(true);
    await peer.wait('changed');
    peer.emit({type:'sync',conversation:project});
    expect((await peer.wait('history')).messages?.some(row=>row.id===ack.id)).toBe(true);
    peer.ws.close();
    const rejoined=await connect(users.viewer);
    try{
      rejoined.emit({type:'subscribe',conversation:project});await rejoined.wait('subscribed');
      rejoined.emit({type:'sync',conversation:project});
      expect((await rejoined.wait('history')).messages?.some(row=>row.id===ack.id)).toBe(true);
      await pg.query('delete from members where project=$1 and "user"=$2',[project,users.viewer]);
      rejoined.emit({type:'sync',conversation:project});await rejoined.wait('revoked');
    } finally{rejoined.ws.close();}
  }finally{lead.ws.close();peer.ws.close();outsider.ws.close();}
},20000);

test('loopback transport rejects expired credentials and oversized frame rate',async()=>{
  const old=new WebSocket(endpoint,{origin:fixtureOrigin});
  const closed=new Promise<number>(resolve=>old.once('close',resolve));
  await new Promise<void>((resolve,reject)=>{old.once('open',resolve);old.once('error',reject);});
  old.send(JSON.stringify({type:'auth',token:'stale-'+users.owner}));
  expect(await closed).toBe(1008);
  const flood=await connect(users.owner);
  const stopped=new Promise<number>(resolve=>flood.ws.once('close',resolve));
  for(let i=0;i<20;i++)flood.emit({type:'typing',conversation:project,active:true});
  expect(await stopped).toBe(1008);
});

test('WebSocket schema rejects malformed client identities and oversized content',()=>{
  expect(messagingFrame.safeParse({type:'subscribe',conversation:'not-a-uuid'}).success).toBe(false);
  expect(sendChatInput.safeParse({conversation:project,nonce:crypto.randomUUID(),body:'x'.repeat(4001)}).success).toBe(false);
  const parsed=sendChatInput.parse({conversation:project,nonce:crypto.randomUUID(),body:'hello',author:users.owner});
  expect(parsed).not.toHaveProperty('author');
});

test('database discovery window enforces a single shared allowance and resets next minute',async()=>{
  const when=new Date('2026-11-22T12:00:12Z');
  const results=await Promise.all(Array.from({length:30},()=>tx(t=>allowDiscovery(t,users.owner,when))));
  expect(results.filter(Boolean)).toHaveLength(24);
  expect(await tx(t=>allowDiscovery(t,users.viewer,when))).toBe(true);
  expect(await tx(t=>allowDiscovery(t,users.owner,new Date('2026-11-22T12:01:00Z')))).toBe(true);
});

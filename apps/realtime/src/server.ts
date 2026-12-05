import { Server, isTransactionOrigin } from '@hocuspocus/server';
import { verifyToken } from '@clerk/backend';
import { and, eq, isNull, inArray, sql } from 'drizzle-orm';
import { database, editingSignals, files, recordReplay, members, membership, projects, users } from '@codesync/db';
import { allowedWebOrigins, stagingAllows, canWrite, documentKey, decodeSaveMessage, encodeSaveMessage } from '@codesync/shared';
import * as Y from 'yjs';
import {persistedDocumentRevision} from './saved-document-state.ts';
import {assertDocumentAccess} from './document-access.ts';
import {bindAwareness} from './presence.ts';
import {messagingServer} from './messaging.ts';
import {notificationServer} from './notifications.ts';
import { eventsServer } from './events.ts';
import {loadLocalEnvironment} from '../../../scripts/local-env.cjs';

loadLocalEnvironment('realtime');

const origins = allowedWebOrigins(process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000');
const port = Number(process.env.PORT ?? 1234);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535.');
const secretKey = process.env.CLERK_SECRET_KEY;
if (!secretKey || !process.env.DATABASE_URL) throw new Error('CLERK_SECRET_KEY and DATABASE_URL are required');
const db = database();
type Context = {name:string;awarenessId?:number;frameCount?:number;frameWindow?:number;lastSaveProbe?:number;user: string; exp: number; project: string; file: string; writable: boolean; archived:boolean; role: NonNullable<Awaited<ReturnType<typeof membership>>>};

const check = (context: Context) => {
  if(!stagingAllows(context.user,process.env))throw new Error('Staging access denied');
  return assertDocumentAccess(db,context);
};

const activeSockets = new Set<object>();
const pendingSignals=new WeakMap<Y.Doc,Map<string,{actor:string;hour:Date}>>();
const awarenessOwners = new WeakMap<Y.Doc,Map<number,string>>();
const collaborators = new Map<string,{project:string;file:string;name:string}>();
const messaging=messagingServer(secretKey,origins);
const notificationWs=notificationServer(secretKey,origins);
const events = eventsServer(secretKey, origins, project=>[...collaborators.values()].filter(peer=>peer.project===project));
let health: {expires:number; result:Promise<boolean>}|undefined;
const server = new Server<Context>({
  port,
  address: '0.0.0.0',
  async onDestroy(){
    for(const service of [events,messaging,notificationWs]){
      for(const client of service.clients)client.terminate();
      service.close();
    }
  },
  authenticationTimeout: 8000,
  maxUnauthenticatedQueueSize: 512 * 1024,
  maxUnauthenticatedQueueMessages: 48,
  maxPendingDocuments: 10,
  debounce: 800,
  maxDebounce: 3000,
  websocketOptions: {maxPayload: 262144, perMessageDeflate:false},
  async onRequest({request,response}){
    if(request.method!=='GET'||request.url!=='/health')return;
    if(!health || health.expires<=Date.now()){
      health={expires:Date.now()+3000,result:db.execute(sql`select 1`).then(()=>true,()=>false)};
    }
    const healthy=await health.result;
    response.writeHead(healthy?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
    response.end(JSON.stringify({status:healthy?'ok':'unavailable'}));
    throw null;
  },
  async onUpgrade({request, socket, head}) {
    if (!origins.includes(request.headers.origin ?? '') || !['/documents', '/events', '/messaging', '/notifications'].includes(request.url ?? '')) {
      socket.destroy();
      return Promise.reject();
    }
    if(request.url==='/notifications'){
      if(notificationWs.clients.size>=100)socket.destroy();
      else notificationWs.handleUpgrade(request,socket,head,client=>notificationWs.emit('connection',client,request));
      return Promise.reject();
    }
    if(request.url==='/messaging'){
      if(messaging.clients.size>=100)socket.destroy();
      else messaging.handleUpgrade(request,socket,head,client=>messaging.emit('connection',client,request));
      return Promise.reject();
    }
    if (request.url === '/events') {
      if (events.clients.size >= 100) socket.destroy();
      else events.handleUpgrade(request, socket, head, client => events.emit('connection', client, request));
      return Promise.reject();
    }
    if (activeSockets.size>=100) {socket.destroy();return Promise.reject();}
    activeSockets.add(socket);
    socket.once('close',()=>activeSockets.delete(socket));
  },
  async onTokenSync({token, context}) {
    const claims = await verifyToken(token, {secretKey, authorizedParties: origins});
    if (context.user !== claims.sub) throw new Error('Identity changed');
    context.exp = claims.exp;
    await check(context);
  },
  async onAuthenticate({token, documentName, connectionConfig}) {
    const [project, file] = documentKey.parse(documentName.split(':'));
    const claims = await verifyToken(token, {secretKey, authorizedParties: origins});
    if(!stagingAllows(claims.sub,process.env))throw new Error('Staging access denied');
    const role = await membership(project, claims.sub);
    if (!role) throw new Error('Membership required');
    const user=await db.query.users.findFirst({columns:{name:true},where:eq(users.id,claims.sub)});
    if (!user) throw new Error('User unavailable');
    const state=await db.query.projects.findFirst({columns:{archivedAt:true,quarantinedAt:true},where:eq(projects.id,project)});
    const archived=Boolean(state?.archivedAt);
    const context:Context = {name:user.name,user:claims.sub,exp:claims.exp,project,file,role,archived,writable:canWrite(role)&&!archived};
    await check(context);
    connectionConfig.readOnly = !context.writable;
    return context;
  },
  async connected({context, connection,socketId}) {
    const key=socketId+':'+context.file;
    collaborators.set(key,{project:context.project,file:context.file,name:context.name});
    connection.onClose(()=>{
      collaborators.delete(key);
      if(context.awarenessId!==undefined&&awarenessOwners.get(connection.document)?.get(context.awarenessId)===socketId)
        awarenessOwners.get(connection.document)?.delete(context.awarenessId);
    });
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try { await check(context); if (context.exp * 1000 - Date.now() < 25000) connection.requestToken(); }
      catch { connection.close(); }
      finally { busy = false; }
    }, 5000);
    connection.onClose(() => clearInterval(timer));
  },
  async beforeHandleMessage({context,connection}) {
    const now=Date.now();
    if (now>=context.exp*1000) {connection.close();throw new Error('Session expired');}
    if (now-(context.frameWindow??0)>=1000) {context.frameWindow=now;context.frameCount=0;}
    context.frameCount=(context.frameCount??0)+1;
    if (context.frameCount>100) {connection.close();throw new Error('Message rate limit exceeded');}
  },
  async beforeSync({context,connection}) {
    try { await check(context); }
    catch { connection.close(); throw new Error('Document access changed'); }
  },
  async beforeHandleAwareness({context,document,states,removedClients,socketId,connection}) {
    if(!context||!connection){states.clear();removedClients.clear();return;}
    let owners=awarenessOwners.get(document);
    if(!owners){owners=new Map();awarenessOwners.set(document,owners);}
    context.awarenessId=bindAwareness(states,removedClients,owners,socketId,context.awarenessId,
      {id:context.user,name:context.name,file:context.file});
  },
  async onStateless({connection,documentName,payload}) {
    const request=decodeSaveMessage(payload);
    const context=connection.context as Context;
    if(request?.type!=='verify'||!context?.writable||documentName!==context.project+':'+context.file)return;
    const now=Date.now();
    if(now-(context.lastSaveProbe??0)<700)return;
    context.lastSaveProbe=now;
    try {
      await check(context);
      const [row]=await db.select({state:files.state}).from(files).where(and(
        eq(files.id,context.file),eq(files.project,context.project),isNull(files.deletedAt),isNull(files.asset),
      )).limit(1);
      if(!row)return;
      const revision=persistedDocumentRevision(row.state);
      if(revision===request.revision)connection.sendStateless(encodeSaveMessage({type:'saved',revision}));
    } catch {
      connection.close();
    }
  },
  async onLoadDocument({document, documentName}) {
    const [project, file] = documentKey.parse(documentName.split(':'));
    const row = await db.query.files.findFirst({where: and(eq(files.id, file), eq(files.project, project), isNull(files.deletedAt), isNull(files.asset))});
    if (!row) throw new Error('File unavailable');
    if (row.state) Y.applyUpdate(document, row.state);
  },
  async onChange({document,documentName,transactionOrigin}){
    if(!isTransactionOrigin(transactionOrigin)||transactionOrigin.source!=='connection')return;
    const context=transactionOrigin.connection.context as Context;
    if(!context?.writable||Date.now()>=context.exp*1000||documentName!==context.project+':'+context.file)return;
    let pending=pendingSignals.get(document);
    if(!pending){pending=new Map();pendingSignals.set(document,pending);}
    const hour=new Date(Math.floor(Date.now()/3600000)*3600000);
    const key=context.user+':'+hour.getTime();
    if(pending.size<100&&!pending.has(key))pending.set(key,{actor:context.user,hour});
  },
  async onStoreDocument({document, documentName}) {
    const [project, file] = documentKey.parse(documentName.split(':'));
    const state = Buffer.from(Y.encodeStateAsUpdate(document));
    if (state.byteLength > 1024 * 1024) throw new Error('Document state quota exceeded');
    const observed=[...(pendingSignals.get(document)??new Map())] as [string,{actor:string;hour:Date}][];
    const saved=await db.transaction(async tx => {
      const [scope]=await tx.select({archivedAt:projects.archivedAt,quarantinedAt:projects.quarantinedAt}).from(projects).where(eq(projects.id,project)).for('share');
      if(!scope||scope.archivedAt||scope.quarantinedAt)return;
      const filter = and(eq(files.id, file), eq(files.project, project), isNull(files.deletedAt), isNull(files.asset));
      const [row] = await tx.select({state: files.state,path:files.path,lineage:files.lineage}).from(files).where(filter).for('update');
      if (!row) return;
      const merged = row.state ? Buffer.from(Y.mergeUpdates([row.state, state])) : state;
      if (merged.byteLength > 1024 * 1024) throw new Error('Document state quota exceeded');
      await tx.update(files).set({state: merged, updatedAt:new Date()}).where(filter);
      await tx.transaction(savepoint=>recordReplay(savepoint,{project,id:file,lineage:row.lineage,path:row.path,state:merged})).catch(()=>{
        console.error('Replay checkpoint could not be recorded');
      });
      return row.path;
    });
    if(!observed.length)return;
    for(const [key] of observed)pendingSignals.get(document)?.delete(key);
    if(!saved)return;
    try{
      const writers=await db.select({id:members.user}).from(members).where(and(eq(members.project,project),inArray(members.user,observed.map(([,signal])=>signal.actor)),inArray(members.role,['owner','editor'])));
      const allowed=new Set(writers.map(row=>row.id));
      const signals=observed.map(([,signal])=>({...signal,project,file,path:saved})).filter(signal=>allowed.has(signal.actor));
      if(signals.length)await db.insert(editingSignals).values(signals).onConflictDoNothing();
    }catch{console.error('Editing signals could not be recorded');}
  },
});

await server.listen();


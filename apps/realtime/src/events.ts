import { verifyToken } from '@clerk/backend';
import { activity, database, membership, messages } from '@codesync/db';
import { id,stagingAllows } from '@codesync/shared';
import { desc, eq } from 'drizzle-orm';
import { WebSocketServer } from 'ws';
import { z } from 'zod';

const hello = z.object({project: id, token: z.string().min(1).max(4096)});

type EventDependencies={
  database?:typeof database;
  verify?:(token:string,options:Parameters<typeof verifyToken>[1])=>Promise<{sub:string;exp:number}>;
  pollMs?:number;
};
export function eventsServer(secretKey: string, origins: string[], presence:(project:string)=>readonly {project:string;file:string;name:string}[], options:EventDependencies={}) {
  const openDatabase=options.database??database;
  const verify=options.verify??verifyToken;
  const pollMs=options.pollMs??5000;
  const server = new WebSocketServer({noServer:true, maxPayload:8192, perMessageDeflate:false});
  const revisions=new Map<string,{until:number;value:Promise<string>}>();
  const revisionFor=(project:string,db:ReturnType<typeof database>)=>{
    const existing=revisions.get(project);
    if(existing&&existing.until>Date.now())return existing.value;
    if(revisions.size>=200)revisions.clear();
    const value=Promise.all([
      db.select({id:activity.id}).from(activity).where(eq(activity.project,project)).orderBy(desc(activity.createdAt),desc(activity.id)).limit(1),
      db.select({id:messages.id}).from(messages).where(eq(messages.project,project)).orderBy(desc(messages.createdAt),desc(messages.id)).limit(1),
    ]).then(rows=>JSON.stringify(rows));
    revisions.set(project,{until:Date.now()+Math.max(1,pollMs-500),value});return value;
  };
  server.on('connection', socket => {
    const authentication = setTimeout(() => socket.close(1008, 'Authentication required'), 5000);
    let stop: ReturnType<typeof setInterval> | undefined;
    socket.on('error', () => socket.terminate());
    socket.on('close', () => { clearTimeout(authentication); clearInterval(stop); });
    socket.once('message', async (raw, binary) => {
      try {
        if (binary) { socket.close(1008); return; }
        const {project, token} = hello.parse(JSON.parse(raw.toString()));
        const claims = await verify(token, {secretKey, authorizedParties:origins});
        if(!stagingAllows(claims.sub,process.env)){socket.close(1008);return;}
        const db=openDatabase();
        const role = await membership(project, claims.sub,db);
        if (!role || socket.readyState !== socket.OPEN) { socket.close(1008); return; }
        clearTimeout(authentication);
        let prior = '';
        let previousPresence='';
        let busy = false;
        const tick = async () => {
          if (busy || socket.readyState !== socket.OPEN) return;
          busy = true;
          try {
            if (!stagingAllows(claims.sub,process.env) || Date.now() >= claims.exp * 1000 || await membership(project, claims.sub,db) !== role) {
              socket.close(1008); return;
            }
            const revision=await revisionFor(project,db);
            if (prior !== revision && socket.readyState === socket.OPEN) socket.send('refresh');
            prior = revision;
            const active=JSON.stringify({type:'presence',peers:presence(project).map(({file,name})=>({file,name}))});
            if(previousPresence!==active&&socket.readyState===socket.OPEN)socket.send(active);
            previousPresence=active;
          } catch { socket.close(1011); }
          finally { busy = false; }
        };
        stop = setInterval(() => void tick(), pollMs);
        void tick();
      } catch { socket.close(1008); }
    });
  });
  return server;
}

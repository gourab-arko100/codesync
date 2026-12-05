import {verifyToken} from '@clerk/backend';
import {stagingAllows} from '@codesync/shared';
import {database} from '@codesync/db';
import {sql} from 'drizzle-orm';
import {WebSocketServer} from 'ws';
import {z} from 'zod';

export function notificationServer(secretKey:string,origins:string[],openDb=database,verify:(token:string,options:Parameters<typeof verifyToken>[1])=>Promise<{sub:string;exp:number}>=verifyToken){
  const server=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
  const shared=new Map<string,{until:number;result:Promise<string>}>();
  function revision(user:string){
    const cached=shared.get(user);
    if(cached&&cached.until>Date.now())return cached.result;
    if(shared.size>=150)shared.clear();
    const result=openDb().execute<{unread:number;revision:string;changes:string}>(sql`
      select
        (select count(*)::int from notifications where recipient=u.id and dismissed_at is null and read_at is null) unread,
        coalesce((select id::text from notifications where recipient=u.id and dismissed_at is null
          order by created_at desc,id desc limit 1),'') revision,
        coalesce((select md5(string_agg(n.id::text||':'||coalesce(n.read_at::text,''),',' order by n.created_at desc,n.id desc))
          from (select id,read_at,created_at from notifications where recipient=u.id and dismissed_at is null
            order by created_at desc,id desc limit 25) n),'') changes
      from users u where u.id=${user} and u.disabled_at is null
    `).then(query=>{
      const [state]=query.rows;
      if(!state)throw new Error('Account unavailable');
      return JSON.stringify(state);
    });
    shared.set(user,{until:Date.now()+3000,result});
    return result;
  }
  server.on('connection',socket=>{
    const handshake=setTimeout(()=>socket.close(1008,'Authentication required'),5000);
    let timer:ReturnType<typeof setInterval>|undefined;
    socket.on('error',()=>socket.terminate());
    socket.on('close',()=>{clearTimeout(handshake);clearInterval(timer);});
    socket.once('message',async (raw,binary)=>{
      try{
        if(binary)throw new Error('Invalid handshake');
        const {token}=z.object({token:z.string().min(1).max(4096)}).parse(JSON.parse(raw.toString()));
        const claims=await verify(token,{secretKey,authorizedParties:origins});
        if(!stagingAllows(claims.sub,process.env)){socket.close(1008);return;}
        if(socket.readyState!==socket.OPEN)return;
        clearTimeout(handshake);
        let prior='',busy=false;
        const tick=async()=>{
          if(busy||socket.readyState!==socket.OPEN)return;
          if(!stagingAllows(claims.sub,process.env)||Date.now()>=claims.exp*1000){socket.close(1008);return;}
          busy=true;
          try{
            const next=await revision(claims.sub);
            if(next!==prior&&socket.readyState===socket.OPEN){
              const {unread,revision}=JSON.parse(next);
              socket.send(JSON.stringify({type:'notifications',unread,revision}));
              prior=next;
            }
          }catch{socket.close(1008);}
          finally{busy=false;}
        };
        timer=setInterval(()=>void tick(),5000);
        void tick();
      }catch{socket.close(1008);}
    });
  });
  return server;
}

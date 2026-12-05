import { verifyToken } from '@clerk/backend';
import { and,eq,inArray,isNull,sql } from 'drizzle-orm';
import { ChatError,chatHistory,conversations,database,lockChat,sendChat,users } from '@codesync/db';
import { messagingFrame,stagingAllows } from '@codesync/shared';
import { WebSocket,WebSocketServer } from 'ws';

type Live={user:string;exp:number;conversation?:string;revision:number;typing:number;showPresence:boolean};
export function messagingServer(secretKey:string,origins:string[]) {
  const ws=new WebSocketServer({noServer:true,maxPayload:49152,perMessageDeflate:false});
  const connections=new Map<WebSocket,Live>();
  const send=(socket:WebSocket,value:unknown)=>{
    if(socket.readyState!==WebSocket.OPEN)return;
    if(socket.bufferedAmount>1024*1024){socket.terminate();return;}
    socket.send(JSON.stringify(value));
  };
  function broadcastSignals(conversation:string) {
    const now=Date.now();
    const peers=[...connections.values()].filter(live=>live.conversation===conversation&&live.exp>now);
    const active=[...new Set(peers.filter(peer=>peer.showPresence).map(peer=>peer.user))];
    const typing=[...new Set(peers.filter(peer=>peer.typing>now).map(peer=>peer.user))];
    for(const [socket,live] of connections)if(live.conversation===conversation&&live.exp>now)send(socket,{type:'signals',conversation,active,typing});
  }
  let polling=false;
  let lastAuth=0;
  const timer=setInterval(async()=>{
    if(polling||!connections.size)return;
    polling=true;
    try{
      const now=Date.now();
      const active=[...connections].filter(([,live])=>Boolean(live.conversation));
      for(const [socket,live] of connections)if(!stagingAllows(live.user,process.env)||live.exp<=now)socket.close(1008,'Session expired');
      const scopes=[...new Set(active.map(([,live])=>live.conversation!))];
      if(!scopes.length)return;
      const db=database();
      if(now-lastAuth>=5000){
        const unique=[...new Map(active.map(([,live])=>[live.conversation+':'+live.user,live])).values()];
        const tuples=sql.join(unique.map(live=>sql`(${live.conversation}::uuid,${live.user}::text)`),sql`, `);
        const allowed=await db.execute<{conversation:string;user_id:string}>(sql`
          select wanted.conversation,wanted.user_id
          from (values ${tuples}) wanted(conversation,user_id)
          join users u on u.id=wanted.user_id and u.disabled_at is null
          join conversations c on c.id=wanted.conversation and c.request='accepted'
          where (c.project is not null and exists(select 1 from members m where m.project=c.project and m."user"=wanted.user_id))
          or (c.project is null and wanted.user_id in (c.first_user,c.second_user)
            and exists(select 1 from users p where p.id=(case when c.first_user=wanted.user_id then c.second_user else c.first_user end) and p.disabled_at is null)
            and not exists(select 1 from blocked_users b where (b."user"=c.first_user and b.target=c.second_user) or (b."user"=c.second_user and b.target=c.first_user)))
        `);
        const keys=new Set(allowed.rows.map(row=>row.conversation+':'+row.user_id));
        const revoked=new Set<string>();
        for(const [socket,live] of active)if(live.conversation&&!keys.has(live.conversation+':'+live.user)){
          const scope=live.conversation;live.conversation=undefined;live.typing=0;revoked.add(scope);
          send(socket,{type:'revoked',conversation:scope});
        }
        for(const scope of revoked)broadcastSignals(scope);
        lastAuth=now;
      }
      const revisions=await db.select({id:conversations.id,revision:conversations.revision}).from(conversations).where(inArray(conversations.id,scopes));
      const lookup=new Map(revisions.map(row=>[row.id,row.revision]));
      const expired=new Set<string>();
      for(const [socket,live] of active){
        if(!live.conversation||live.exp<=now)continue;
        const revision=lookup.get(live.conversation);
        if(revision!==undefined&&revision!==live.revision){
          live.revision=revision;send(socket,{type:'changed',conversation:live.conversation,revision});
        }
        if(live.typing&&live.typing<=now){live.typing=0;expired.add(live.conversation);}
      }
      for(const scope of expired)broadcastSignals(scope);
    }catch { /* A later poll or an explicit sync retries a transient database error. */ }
    finally{polling=false;}
  },1500);
  timer.unref();
  ws.on('close',()=>clearInterval(timer));
  ws.on('connection',socket=>{
    const authTimer=setTimeout(()=>socket.close(1008,'Authentication required'),5000);
    let busy=false;
    let frames=0;
    let windowStart=Date.now();
    socket.on('error',()=>socket.terminate());
    socket.on('close',()=>{
      clearTimeout(authTimer);
      const live=connections.get(socket);
      connections.delete(socket);
      if(live?.conversation)broadcastSignals(live.conversation);
    });
    socket.on('message',async(raw,binary)=>{
      if(Date.now()-windowStart>=1000){frames=0;windowStart=Date.now();}
      if(++frames>16||binary){socket.close(1008,'Invalid message rate or frame');return;}
      let frame;
      try{frame=messagingFrame.parse(JSON.parse(raw.toString()));}
      catch{socket.close(1008,'Invalid messaging frame');return;}
      if(busy){
        send(socket,{type:'error',message:'Connection busy. Try again.',nonce:frame.type==='send'?frame.data.nonce:undefined});return;
      }
      busy=true;
      try{
        const current=connections.get(socket);
        if(frame.type==='auth'){
          const claims=await verifyToken(frame.token,{secretKey,authorizedParties:origins});
          if(!stagingAllows(claims.sub,process.env))throw new ChatError('Staging access denied.',403);
          if(claims.exp*1000<=Date.now()){socket.close(1008,'Session expired');return;}
          if(current&&claims.sub!==current.user){socket.close(1008,'Identity changed');return;}
          const [profile]=await database().select({id:users.id,showPresence:users.showPresence}).from(users).where(and(eq(users.id,claims.sub),isNull(users.disabledAt)));
          if(!profile||socket.readyState!==WebSocket.OPEN){socket.close(1008,'Account unavailable');return;}
          clearTimeout(authTimer);
          connections.set(socket,{...current,user:claims.sub,exp:claims.exp*1000,revision:current?.revision??-1,typing:current?.typing??0,showPresence:profile.showPresence});
          send(socket,{type:'authenticated'});
          if(current?.conversation&&current.showPresence!==profile.showPresence)broadcastSignals(current.conversation);
          return;
        }
        if(!current||current.exp<=Date.now()){socket.close(1008,'Session expired');return;}
        if(frame.type==='subscribe'){
          const scope=frame.conversation;
          const {row}=await database().transaction(tx=>lockChat(tx,scope,current.user));
          if(socket.readyState!==WebSocket.OPEN)return;
          const prior=current.conversation;current.conversation=scope;current.typing=0;current.revision=row.revision;
          send(socket,{type:'subscribed',conversation:scope,revision:row.revision});
          if(prior&&prior!==scope)broadcastSignals(prior);
          broadcastSignals(scope);return;
        }
        const scope=frame.type==='send'?frame.data.conversation:frame.conversation;
        if(current.conversation!==scope){send(socket,{type:'error',message:'Subscribe to this conversation first.',nonce:frame.type==='send'?frame.data.nonce:undefined});return;}
        if(frame.type==='unsubscribe'){current.conversation=undefined;current.typing=0;broadcastSignals(scope);return;}
        if(frame.type==='typing'){
          current.typing=frame.active?Date.now()+3500:0;broadcastSignals(scope);return;
        }
        if(frame.type==='sync'){
          const page=await database().transaction(tx=>chatHistory(tx,current.user,scope,{after:frame.after}));
          if(current.exp>Date.now())send(socket,{type:'history',conversation:scope,...page});
          return;
        }
        const payload=frame.data;
        const ack=await database().transaction(tx=>sendChat(tx,current.user,payload));
        if(current.exp>Date.now())send(socket,{type:'ack',conversation:scope,...ack});
      }catch(error){
        const conversation=frame.type==='auth'?undefined:frame.type==='send'?frame.data.conversation:frame.conversation;
        if(frame.type==='auth'){socket.close(1008,'Authentication failed');return;}
        send(socket,{type:error instanceof ChatError&&error.status===404?'revoked':'error',conversation,
          message:error instanceof ChatError?error.message:'Messaging request failed.',nonce:frame.type==='send'?frame.data.nonce:undefined});
      }finally{busy=false;}
    });
  });
  return ws;
}

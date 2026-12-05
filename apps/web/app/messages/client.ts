'use client';
import { useAuth } from '@clerk/nextjs';
import { useCallback,useEffect,useRef,useState } from 'react';
import type {chatHistory,chatInfo,listChats,ChatCommand} from '@codesync/db';

export type ChatPage=Awaited<ReturnType<typeof chatHistory>>;
export type ChatMessage=ChatPage['messages'][number];
export type ChatInfo=Awaited<ReturnType<typeof chatInfo>>;
export type ChatList=Awaited<ReturnType<typeof listChats>>;
export type SendDraft=Extract<ChatCommand,{type:'send'}>['data'];
export type SharedDraft={body?:string;snippet?:string;language?:SendDraft['language'];reference?:string;referenceLine?:number;tag?:string};
export type Pending={draft:SendDraft;failed:boolean;at:Date};

export class MessagingHttpError extends Error {
  constructor(message:string,readonly status:number){super(message);}
}

export async function messagingFetch<T>(params:Record<string,string>={},command?:ChatCommand,signal?:AbortSignal):Promise<T> {
  const response=await fetch('/api/messaging?'+new URLSearchParams(params),{signal,cache:'no-store',
    ...(command?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)}:{})});
  if(!response.ok){const value=await response.json().catch(()=>null);throw new MessagingHttpError(value?.error??'Messaging request failed.',response.status);}
  return response.json();
}

export function useConversation(conversation:string,enabled:boolean) {
  const {getToken}=useAuth();
  const [page,setPage]=useState<ChatPage>();
  const [pending,setPending]=useState<Pending[]>([]);
  const [status,setStatus]=useState('Connecting');
  const [error,setError]=useState('');
  const [signals,setSignals]=useState<{active:string[];typing:string[]}>({active:[],typing:[]});
  const [hasOlder,setHasOlder]=useState(false);
  const socket=useRef<WebSocket|null>(null);
  const ready=useRef(false);
  const queued=useRef(new Map<string,ReturnType<typeof setTimeout>>());
  const refresh=useRef<AbortController|null>(null);
  const revision=useRef(-1);
  const lastTyping=useRef(0);
  const visibleWindow=useRef(30);
  const merge=useCallback((data:ChatPage,older=false)=>{
    if(!older&&data.revision<revision.current)return;
    revision.current=Math.max(revision.current,data.revision);
    setPage(previous=>{
      const latestSeen=previous?.messages.at(-1)?.sequence??0;
      const hasGap=!older&&data.more&&data.messages.length>0&&latestSeen>0&&data.messages[0].sequence>latestSeen;
      const list=new Map((hasGap?[]:previous?.messages??[]).map(message=>[message.id,message]));
      for(const item of data.messages)if(!older||!list.has(item.id))list.set(item.id,item);
      const sorted=[...list.values()].sort((a,b)=>a.sequence-b.sequence);
      return {...data,revision:Math.max(previous?.revision??-1,data.revision),receipts:older?previous?.receipts??data.receipts:data.receipts,
        messages:older?sorted.slice(0,200):sorted.slice(-200)};
    });
    if(older||data.more)setHasOlder(data.more);
    const seen=new Set(data.messages.map(message=>message.nonce));
    if(seen.size)setPending(previous=>previous.filter(item=>!seen.has(item.draft.nonce)));
  },[]);
  const reload=useCallback(async()=>{
    if(!enabled)return;
    refresh.current?.abort();
    const controller=new AbortController();
    refresh.current=controller;
    try{
      const data=await messagingFetch<ChatPage>({conversation,windowSize:String(visibleWindow.current)},undefined,controller.signal);
      if(!controller.signal.aborted){merge(data);setError('');}
    }catch(error){
      if(controller.signal.aborted)return;
      if(error instanceof MessagingHttpError&&[401,403,404].includes(error.status)){
        setPage(undefined);setPending([]);setSignals({active:[],typing:[]});
      }
      setError(error instanceof Error?error.message:'Could not load messages.');
    }
  },[conversation,enabled,merge]);
  const fail=useCallback((nonce:string)=>{
    clearTimeout(queued.current.get(nonce));queued.current.delete(nonce);
    setPending(items=>items.map(item=>item.draft.nonce===nonce?{...item,failed:true}:item));
  },[]);
  const submit=useCallback(async(draft:SendDraft)=>{
    setError('');
    setPending(items=>[...items.filter(item=>item.draft.nonce!==draft.nonce),{draft,failed:false,at:new Date()}]);
    const ws=socket.current;
    if(ws?.readyState===WebSocket.OPEN&&ready.current&&!queued.current.size){
      ws.send(JSON.stringify({type:'send',data:draft}));
      queued.current.set(draft.nonce,setTimeout(()=>{fail(draft.nonce);void reload();},9000));
      return;
    }
    try{await messagingFetch({}, {type:'send',data:draft});await reload();}
    catch(error){fail(draft.nonce);setError(error instanceof Error?error.message:'Could not send message.');}
  },[fail,reload]);
  const typing=useCallback(()=>{
    const ws=socket.current;
    if(!ready.current||ws?.readyState!==WebSocket.OPEN||queued.current.size||Date.now()-lastTyping.current<1200)return;
    lastTyping.current=Date.now();
    ws.send(JSON.stringify({type:'typing',conversation,active:true}));
  },[conversation]);
  const older=useCallback(async()=>{
    const first=page?.messages[0]?.sequence;
    if(!first)return;
    try{
      const data=await messagingFetch<ChatPage>({conversation,before:String(first)});
      visibleWindow.current=Math.min(200,Math.max(visibleWindow.current,page?.messages.length??0)+data.messages.length);
      merge(data,true);
    }catch(error){setError(error instanceof Error?error.message:'Could not load older messages.');}
  },[conversation,merge,page]);
  useEffect(()=>{
    if(!enabled)return;
    let stopped=false;
    let delay=1000;
    let retry:ReturnType<typeof setTimeout>|undefined;
    let refreshToken:ReturnType<typeof setInterval>|undefined;
    let fallback:ReturnType<typeof setInterval>|undefined;
    const endpoint=process.env.NEXT_PUBLIC_WS_URL;
    const connectionQueue=queued.current;
    function connect(){
      if(stopped||!endpoint)return;
      const ws=new WebSocket(new URL('/messaging',endpoint));
      socket.current=ws;
      ready.current=false;
      let subscribed=false;
      async function authenticate(){
        try{
          const token=await getToken({skipCache:true});
          if(token&&ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'auth',token}));
        }catch{ws.close();}
      }
      ws.onopen=()=>{void authenticate();refreshToken=setInterval(()=>{if(!connectionQueue.size)void authenticate();},25000);};
      ws.onmessage=event=>{
        if(stopped||socket.current!==ws)return;
        try{
          const data=JSON.parse(event.data);
          if(data.type==='authenticated'&&!subscribed){ws.send(JSON.stringify({type:'subscribe',conversation}));return;}
          if(data.conversation&&data.conversation!==conversation)return;
          if(data.type==='subscribed'){
            subscribed=true;ready.current=true;delay=1000;setStatus('Live');
            ws.send(JSON.stringify({type:'sync',conversation}));return;
          }
          if(data.type==='history'){merge(data as ChatPage);setError('');}
          if(data.type==='changed'){
            if(visibleWindow.current<=30&&!connectionQueue.size&&ready.current)ws.send(JSON.stringify({type:'sync',conversation}));
            else void reload();
          }
          if(data.type==='signals')setSignals({active:data.active,typing:data.typing});
          if(data.type==='ack'&&typeof data.nonce==='string'){
            clearTimeout(connectionQueue.get(data.nonce));connectionQueue.delete(data.nonce);void reload();
          }
          if(data.type==='revoked'){
            ready.current=false;subscribed=false;setPage(undefined);setPending([]);setSignals({active:[],typing:[]});setStatus('Access removed');
            void reload();
          }
          if(data.type==='error'){
            if(typeof data.nonce==='string'){fail(data.nonce);setError(data.message);}
            else if(subscribed)void reload();
          }
        }catch{}
      };
      ws.onclose=()=>{
        clearInterval(refreshToken);
        if(stopped||socket.current!==ws)return;
        ready.current=false;setSignals({active:[],typing:[]});
        for(const nonce of connectionQueue.keys())fail(nonce);
        setStatus('Reconnecting · HTTPS available');retry=setTimeout(connect,delay);delay=Math.min(15000,delay*2);
      };
    }
    const initial=setTimeout(()=>{
      void reload();
      if(endpoint)connect();else setStatus('HTTPS mode');
      fallback=setInterval(()=>{if(!ready.current&&!document.hidden)void reload();},12000);
    },0);
    return()=>{
      stopped=true;clearTimeout(initial);clearTimeout(retry);clearInterval(refreshToken);clearInterval(fallback);
      for(const timeout of connectionQueue.values())clearTimeout(timeout);
      connectionQueue.clear();refresh.current?.abort();socket.current?.close();socket.current=null;ready.current=false;
    };
  },[conversation,enabled,fail,getToken,merge,reload]);
  return {page,pending,status,error,signals,hasOlder,older,reload,submit,typing};
}

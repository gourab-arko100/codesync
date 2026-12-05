'use client';
import {HocuspocusProviderWebsocket} from '@hocuspocus/provider';

const transports=new Map<string,{socket:HocuspocusProviderWebsocket;users:number}>();

export function acquireTransport(key:string,url:string){
  let entry=transports.get(key);
  if(!entry){entry={socket:new HocuspocusProviderWebsocket({url,autoConnect:false}),users:0};transports.set(key,entry);}
  const acquired=entry;
  acquired.users++;
  let open=true;
  return {socket:acquired.socket,release:()=>{
    if(!open)return;open=false;
    if(--acquired.users===0){transports.delete(key);acquired.socket.destroy();}
  }};
}

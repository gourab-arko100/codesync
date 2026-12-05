import {performance} from 'node:perf_hooks';
import {loadLocalEnvironment} from './local-env.cjs';
import WebSocket from 'ws';
import * as Y from 'yjs';
import {HocuspocusProvider,HocuspocusProviderWebsocket} from '@hocuspocus/provider';
loadLocalEnvironment('websocketSmoke');

const endpoint=new URL(process.env.CODESYNC_TEST_WS??'ws://localhost:1234');
if (!['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)||endpoint.protocol!=='ws:')throw new Error('Use a local collaboration service.');
const name=process.env.CODESYNC_TEST_DOCUMENT;
const token=process.env.CODESYNC_TEST_TOKEN;
const uuid='[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
if (!token||!name||!new RegExp('^'+uuid+':'+uuid+'$','i').test(name))throw new Error('Set a short-lived test token and project UUID:file UUID.');
const origin=process.env.CODESYNC_TEST_ORIGIN??'http://localhost:3000';
const amount=Number(process.env.CODESYNC_TEST_CONNECTIONS??4);
if(!Number.isInteger(amount)||amount<1||amount>10)throw new Error('Choose 1–10 local sockets.');
class LocalSocket extends WebSocket {
  constructor(url){super(url,{origin,handshakeTimeout:3000});}
}
const results=await Promise.all(Array.from({length:amount},()=>new Promise(resolve=>{
  const start=performance.now();
  const doc=new Y.Doc();
  const websocketProvider=new HocuspocusProviderWebsocket({url:new URL('/documents',endpoint).href,autoConnect:false,WebSocketPolyfill:LocalSocket});
  let done=false;
  const complete=(result)=>{
    if(done)return;
    done=true;
    clearTimeout(timer);
    provider.destroy();
    websocketProvider.destroy();
    doc.destroy();
    resolve({result,ms:Math.round(performance.now()-start)});
  };
  const provider=new HocuspocusProvider({websocketProvider,document:doc,name,token,awareness:null,
    onSynced:({state})=>{if(state)complete('synced');},
    onAuthenticationFailed:()=>complete('authentication rejected'),
  });
  const timer=setTimeout(()=>complete('timeout'),8000);
  provider.attach();
  void websocketProvider.connect().catch(()=>complete('connection failed'));
})));
console.log(JSON.stringify({connections:amount,writes:0,clientRssBytes:process.memoryUsage().rss,results},null,2));
if (results.some(row=>row.result!=='synced'))process.exitCode=1;

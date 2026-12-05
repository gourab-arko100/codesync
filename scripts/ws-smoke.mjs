import {performance} from 'node:perf_hooks';
import {loadLocalEnvironment} from './local-env.cjs';
import WebSocket from 'ws';
loadLocalEnvironment('websocketSmoke');

const target=new URL(process.env.CODESYNC_TEST_WS??'ws://localhost:1234');
if (!['localhost','127.0.0.1','[::1]'].includes(target.hostname) || target.protocol!=='ws:') {
  throw new Error('The smoke load harness only accepts a local ws endpoint.');
}
const count=Number(process.env.CODESYNC_TEST_CONNECTIONS??8);
if(!Number.isInteger(count)||count<1||count>20)throw new Error('Choose 1–20 local connections.');
const origin=process.env.CODESYNC_TEST_ORIGIN??'http://localhost:3000';
const result=await Promise.all(Array.from({length:count},()=>new Promise(resolve=>{
  const started=performance.now();
  const socket=new WebSocket(new URL('/events',target),{origin,handshakeTimeout:3000});
  let opened=0;
  const timer=setTimeout(()=>socket.terminate(),4000);
  socket.on('open',()=>{opened=performance.now();socket.send('{}');});
  socket.on('error',()=>{});
  socket.on('close',code=>{clearTimeout(timer);resolve({code,connectMs:opened?Math.round(opened-started):null,
    closeMs:Math.round(performance.now()-started)});});
})));
console.log(JSON.stringify({connections:count,authenticated:false,clientRssBytes:process.memoryUsage().rss,result},null,2));
if(result.some(row=>row.code!==1008))process.exitCode=1;

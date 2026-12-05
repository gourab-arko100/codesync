import {HocuspocusProvider} from '@hocuspocus/provider';
import {Server} from '@hocuspocus/server';
import * as Y from 'yjs';
import {expect,test,vi} from 'vitest';
import {acquireTransport} from '../apps/web/app/workspace/[project]/editor-transport';

test('two distinct Yjs document providers synchronize over one local socket and release it', async()=>{
  let connections=0;
  const server=new Server({port:0,address:'127.0.0.1',quiet:true,
    async onUpgrade(){connections++;},
    async onAuthenticate({token}){if(token!=='local-fixture')throw new Error('Denied');},
  });
  await server.listen();
  const address=server.httpServer.address();
  if(!address||typeof address==='string')throw new Error('Fixture did not open a local port');
  const url='ws://127.0.0.1:'+address.port;
  const first=acquireTransport('fixture-workspace',url);
  const second=acquireTransport('fixture-workspace',url);
  const a=new Y.Doc(),b=new Y.Doc();
  const left=new HocuspocusProvider({websocketProvider:first.socket,name:'left',document:a,token:'local-fixture'});
  const right=new HocuspocusProvider({websocketProvider:second.socket,name:'right',document:b,token:'local-fixture'});
  const readerDoc=new Y.Doc();
  const reader=new HocuspocusProvider({url,name:'left',document:readerDoc,token:'local-fixture'});
  try{
    expect(first.socket).toBe(second.socket);
    left.attach();right.attach();
    await first.socket.connect();
    await vi.waitFor(()=>{expect(left.isSynced).toBe(true);expect(right.isSynced).toBe(true);expect(reader.isSynced).toBe(true);},{timeout:5000});
    expect(connections).toBe(2);
    a.getText('content').insert(0,'shared model');
    await vi.waitFor(()=>expect(readerDoc.getText('content').toString()).toBe('shared model'),{timeout:5000});
    expect(b.getText('content').toString()).toBe('');
  }finally{
    left.destroy();right.destroy();reader.destroy();
    first.release();second.release();
    a.destroy();b.destroy();readerDoc.destroy();
    await server.destroy();
  }
},15000);

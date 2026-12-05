import {createHash} from 'node:crypto';
import {expect,test,vi} from 'vitest';
import {Server} from '@hocuspocus/server';
import {HocuspocusProvider} from '@hocuspocus/provider';
import * as Y from 'yjs';
import {decodeSaveMessage,encodeSaveMessage} from '@codesync/shared';
import {DocumentSaveState} from '../apps/web/app/workspace/[project]/document-save-state';
import {persistedDocumentRevision} from '../apps/realtime/src/saved-document-state';

const digest=(value:Uint8Array)=>createHash('sha256').update(value).digest('hex');

test('only a matching committed revision clears a local pending save',()=>{
  const state=new DocumentSaveState();
  const a='a'.repeat(64),b='b'.repeat(64);
  state.changed(true);
  const first=state.version;
  expect(state.request(first,a)).toBe(true);
  // The connection can go offline here. Merely sending a request changes nothing.
  expect(state.dirty).toBe(true);
  state.changed(false);
  expect(state.request(first,a)).toBe(false);
  expect(state.acknowledge(a)).toBe(false);
  expect(state.request(state.version,b)).toBe(true);
  expect(state.acknowledge(a)).toBe(false);
  expect(state.acknowledge(b)).toBe(true);
  expect(state.dirty).toBe(false);
});

test('concurrent Yjs text and deletions require a new proof of persistence',()=>{
  const a=new Y.Doc(),b=new Y.Doc();
  try{
    a.getText('content').insert(0,'abcdef');
    const original=Y.encodeStateAsUpdate(a);
    Y.applyUpdate(b,original);
    a.getText('content').delete(1,2);
    b.getText('content').insert(3,'local');
    const stored=Y.mergeUpdates([original,Y.encodeStateAsUpdate(a),Y.encodeStateAsUpdate(b)]);
    const revision=persistedDocumentRevision(stored);
    expect(revision).not.toBe(digest(Y.encodeStateAsUpdate(a)));
    expect(revision).not.toBe(digest(Y.encodeStateAsUpdate(b)));
    Y.applyUpdate(a,stored);
    Y.applyUpdate(b,stored);
    expect(digest(Y.encodeStateAsUpdate(a))).toBe(revision);
    expect(digest(Y.encodeStateAsUpdate(b))).toBe(revision);
    expect(decodeSaveMessage(encodeSaveMessage({type:'saved',revision}))).toEqual({type:'saved',revision});
    for(const invalid of ['null','{"type":"saved"}','x'.repeat(121)])expect(decodeSaveMessage(invalid)).toBeNull();
  }finally{a.destroy();b.destroy();}
});

test('two realtime clients receive application acknowledgments only after the merged revision is committed',async()=>{
  let committed:Uint8Array|null=null,checked=0;
  const server=new Server({port:0,address:'127.0.0.1',quiet:true,
    async onAuthenticate({token}){if(!['fixture-a','fixture-b'].includes(token))throw new Error('Denied');},
    async onStateless({connection,payload}){
      const request=decodeSaveMessage(payload);
      if(request?.type==='verify'){
        if(request.revision===persistedDocumentRevision(committed))connection.sendStateless(encodeSaveMessage({type:'saved',revision:request.revision}));
        checked++;
      }
    },
  });
  await server.listen();
  const address=server.httpServer.address();
  if(!address||typeof address==='string')throw new Error('No fixture port');
  const url='ws://127.0.0.1:'+address.port;
  const a=new Y.Doc(),b=new Y.Doc();
  const receipts:string[]=[];
  const options={url,name:'save-fixture',onStateless:({payload}:{payload:string})=>{
    const reply=decodeSaveMessage(payload);
    if(reply?.type==='saved')receipts.push(reply.revision);
  }};
  const first=new HocuspocusProvider({...options,token:'fixture-a',document:a});
  const second=new HocuspocusProvider({...options,token:'fixture-b',document:b});
  try{
    await vi.waitFor(()=>{expect(first.isSynced).toBe(true);expect(second.isSynced).toBe(true);});
    a.getText('content').insert(0,'left');
    b.getText('content').insert(0,'right');
    await vi.waitFor(()=>{const merged=a.getText('content').toString();expect(merged).toHaveLength(9);expect(merged).toBe(b.getText('content').toString());});
    const request=encodeSaveMessage({type:'verify',revision:digest(Y.encodeStateAsUpdate(a))});
    first.sendStateless(request);second.sendStateless(request);
    await vi.waitFor(()=>expect(checked).toBe(2));
    expect(receipts).toEqual([]);
    committed=Y.encodeStateAsUpdate(b);
    first.sendStateless(request);second.sendStateless(request);
    await vi.waitFor(()=>expect(receipts).toEqual([persistedDocumentRevision(committed),persistedDocumentRevision(committed)]));
  }finally{first.destroy();second.destroy();a.destroy();b.destroy();await server.destroy();}
},10000);

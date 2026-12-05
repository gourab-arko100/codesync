import {createHash} from 'node:crypto';
import * as Y from 'yjs';

export function savedDocumentState(bytes:Uint8Array|null):Uint8Array {
  const document=new Y.Doc();
  try{
    if(bytes)Y.applyUpdate(document,bytes);
    return Y.encodeStateAsUpdate(document);
  }finally{document.destroy();}
}

export const persistedDocumentRevision=(bytes:Uint8Array|null)=>createHash('sha256').update(savedDocumentState(bytes)).digest('hex');

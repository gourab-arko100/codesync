import {fromBufferPromise} from 'yauzl';
import {crc32} from 'node:zlib';
import {textLimit,validTreePath} from '@codesync/shared';
import {assetType,blobLimit,FileRequestError} from './blob-assets';

export type ArchiveEntry={path:string;kind:'folder'}|{path:string;kind:'text';text:string}|{path:string;kind:'asset';mime:string;data:Buffer}|{path:string;kind:'unsupported'};

export async function parseArchive(bytes:Buffer,signal?:AbortSignal) {
  if (bytes.length>blobLimit) throw new FileRequestError('ZIP files are limited to 3 MiB compressed.',413);
  const zip=await fromBufferPromise(bytes,{lazyEntries:true,strictFileNames:true,validateEntrySizes:true,autoClose:false});
  const entries:ArchiveEntry[]=[];
  const seen=new Set<string>();
  let total=0;
  try {
    if (zip.entryCount>200) throw new FileRequestError('An archive can contain up to 200 entries.',413);
    for await (const item of zip.eachEntry()) {
      signal?.throwIfAborted();
      const directory=item.fileName.endsWith('/');
      const path=directory?item.fileName.slice(0,-1):item.fileName;
      const unixMode=(item.externalFileAttributes>>>16)&0o170000;
      if (!validTreePath(path) || seen.has(path) || (unixMode!==0&&unixMode!==0o100000&&unixMode!==0o040000) ||
        (unixMode===0o040000&&!directory) || (unixMode===0o100000&&directory) || (item.generalPurposeBitFlag&1))
        throw new FileRequestError('Archive contains an invalid, duplicate, encrypted, or special entry.');
      seen.add(path);
      if (directory) {
        if (item.uncompressedSize!==0) throw new FileRequestError('Directory entry has unexpected data.');
        entries.push({path,kind:'folder'});continue;
      }
      total+=item.uncompressedSize;
      if (total>12*1024*1024 || item.uncompressedSize>blobLimit ||
        item.uncompressedSize>Math.max(65536,item.compressedSize*150))
        throw new FileRequestError('Archive expansion exceeds the import limits.',413);
      const stream=await zip.openReadStreamPromise(item);
      const chunks:Buffer[]=[];
      let size=0;
      for await (const chunk of stream) {
        signal?.throwIfAborted();
        const data=Buffer.from(chunk);
        size+=data.length;
        if (size>item.uncompressedSize || size>blobLimit) throw new FileRequestError('Archive entry exceeds the declared size.',413);
        chunks.push(data);
      }
      const data=Buffer.concat(chunks,size);
      if (size!==item.uncompressedSize || crc32(data)!==item.crc32) throw new FileRequestError('Archive entry checksum is invalid.');
      const mime=assetType(path,data);
      if (mime) {entries.push({path,kind:'asset',mime,data});continue;}
      let text:string|undefined;
      if (size<=textLimit) try {
        const decoded=new TextDecoder('utf-8',{fatal:true}).decode(data);
        if (!decoded.includes(String.fromCharCode(0))) text=decoded;
      } catch {}
      entries.push(text===undefined?{path,kind:'unsupported'}:{path,kind:'text',text});
    }
    return entries;
  } finally {zip.close();}
}

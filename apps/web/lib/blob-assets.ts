import {del,get,put} from '@vercel/blob';
import {eq,sql} from 'drizzle-orm';
import {assets,database,storageCleanup,type Transaction} from '@codesync/db';

function byteSetting(name:string,fallback:number,max:number) {
  const value=Number(process.env[name]);
  return Number.isSafeInteger(value)&&value>0&&value<=max?value:fallback;
}
export const blobLimit=3*1024*1024;
export const uploadLimit=byteSetting('CODESYNC_BINARY_MAX_BYTES',blobLimit,blobLimit);
export const projectStorageLimit=byteSetting('CODESYNC_PROJECT_STORAGE_BYTES',25*1024*1024,256*1024*1024);
export class FileRequestError extends Error {
  constructor(message:string,readonly status=400){super(message);}
}
const signatures:Record<string,[string,(data:Buffer)=>boolean]>={
  png:['image/png',data=>data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))],
  jpg:['image/jpeg',data=>data[0]===255&&data[1]===216&&data[2]===255],
  jpeg:['image/jpeg',data=>data[0]===255&&data[1]===216&&data[2]===255],
  gif:['image/gif',data=>['GIF87a','GIF89a'].includes(data.toString('ascii',0,6))],
  webp:['image/webp',data=>data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'],
  pdf:['application/pdf',data=>data.toString('ascii',0,5)==='%PDF-'],
};

export function assetType(path:string,data:Buffer) {
  const signature=signatures[path.split('.').at(-1)?.toLowerCase()??''];
  if (!signature) return null;
  if (!signature[1](data)) throw new FileRequestError('The contents do not match the permitted file extension.',415);
  return signature[0];
}
export function hasAssetExtension(path:string) {
  return Object.hasOwn(signatures,path.split('.').at(-1)?.toLowerCase()??'');
}

export async function readBounded(body:ReadableStream<Uint8Array>|null,limit:number) {
  if (!body) throw new FileRequestError('Request body is missing.');
  const reader=body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>limit) {await reader.cancel();throw new FileRequestError('File exceeds the request size limit.',413);}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  return Buffer.concat(chunks,size);
}

export async function storeAsset(tx:Transaction,project:string,data:Buffer,mime:string,pending:string[],signal:AbortSignal) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new FileRequestError('Configure a private Vercel Blob store with BLOB_READ_WRITE_TOKEN to upload binary files.',503);
  if (!data.length || data.length>uploadLimit) throw new FileRequestError('Binary file exceeds the configured per-file limit.',413);
  const [usage]=await tx.select({used:sql<number>`coalesce(sum(${assets.size}),0)::integer`}).from(assets).where(eq(assets.project,project));
  if (usage.used+data.length>projectStorageLimit) throw new FileRequestError('The configured project binary storage limit has been reached.',413);
  const blob=await put('codesync/'+project+'/'+crypto.randomUUID(),data,{
    access:'private',contentType:mime,addRandomSuffix:false,abortSignal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),
  });
  pending.push(blob.url);
  const [row]=await tx.insert(assets).values({project,url:blob.url,mime,size:data.length}).returning({id:assets.id});
  return row.id;
}

export async function cleanupUncommitted(pending:string[]) {
  for (const url of pending) {
    try {
      const present=await database().query.assets.findFirst({columns:{id:true},where:eq(assets.url,url)});
      if (!present) await del(url);
    } catch {
      try{await database().insert(storageCleanup).values({url}).onConflictDoNothing();}
      catch{console.error('Blob cleanup could not be queued');}
    }
  }
}

export async function openAsset(url:string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new FileRequestError('Private Blob is not configured.',503);
  const result=await get(url,{access:'private',abortSignal:AbortSignal.timeout(12000)});
  if (!result || result.statusCode!==200) throw new FileRequestError('Stored asset is unavailable.',502);
  return result.stream;
}

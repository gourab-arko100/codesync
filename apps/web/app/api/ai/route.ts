import {PlatformError} from '@codesync/db';
import {generation} from '../../../lib/ai/contracts';
import {runAi} from '../../../lib/ai/service';
import {FileRequestError,readBounded} from '../../../lib/blob-assets';
import {session} from '../../../lib/session';

export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){
  if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Invalid origin.'},{status:403});
  const user=await session();
  if(!user)return Response.json({error:'Account unavailable.'},{status:403});
  let parsed;
  try{parsed=generation.safeParse(JSON.parse((await readBounded(request.body,64000)).toString('utf8')));}
  catch(error){return Response.json({error:'Invalid request body.'},{status:error instanceof FileRequestError?error.status:400});}
  if(!parsed.success)return Response.json({error:'Invalid AI request.'},{status:400});
  const abort=new AbortController();
  const task=runAi(user.id,parsed.data,AbortSignal.any([request.signal,abort.signal]));
  const encoder=new TextEncoder();
  const body=new ReadableStream<Uint8Array>({
    async pull(controller){
      try{
        const value=await task.next();
        if(value.done){controller.close();return;}
        controller.enqueue(encoder.encode(JSON.stringify(value.value)+'\n'));
      }catch(error){
        if(abort.signal.aborted)return;
        const message=error instanceof PlatformError?error.message:'The AI request could not be completed.';
        controller.enqueue(encoder.encode(JSON.stringify({type:'error',message,status:error instanceof PlatformError?error.status:500})+'\n'));
        controller.close();
      }
    },
    async cancel(){
      abort.abort();
      await task.return(undefined).catch(()=>{});
    },
  });
  return new Response(body,{headers:{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'private, no-store, no-transform','X-Content-Type-Options':'nosniff'}});
}

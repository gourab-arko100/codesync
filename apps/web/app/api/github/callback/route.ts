import {session} from '../../../../lib/session';
import {config,finishAuthorization} from '../../../../lib/github/auth';

export async function GET(request:Request){
  const app=config(),actor=await session();
  if(!app||!actor)return new Response(null,{status:404});
  const params=new URL(request.url).searchParams;
  const state=params.get('state')??'',code=params.get('code')??'';
  let result='error';
  if(code&&code.length<=512)try{await finishAuthorization(actor.id,state,code);result='connected';}catch{}
  return new Response(null,{status:303,headers:{Location:new URL('/settings/github?result='+result,app.callback).href,
    'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
}

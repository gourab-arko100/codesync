import {database} from '@codesync/db';
import {session} from '../../../../lib/session';
import {beginAuthorization,config} from '../../../../lib/github/auth';

export async function POST(request:Request){
  const app=config(),actor=await session();
  if(!app||!actor||request.headers.get('origin')!==new URL(app.callback).origin)return new Response(null,{status:403});
  try{const url=await database().transaction(tx=>beginAuthorization(tx,actor.id));return Response.redirect(url,303);}
  catch{return Response.redirect(new URL('/settings/github?result=error',app.callback),303);}
}

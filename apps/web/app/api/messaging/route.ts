import { auth } from '@clerk/nextjs/server';
import { allowDiscovery,applyChatCommand,chatHistory,chatInfo,ChatError,database,discoverChatUsers,listChats } from '@codesync/db';
import { chatCommand,id,userKey } from '@codesync/shared';
import { z } from 'zod';
import { readBounded } from '../../../lib/blob-assets';
import { session } from '../../../lib/session';

const filter=z.object({
  windowSize:z.coerce.number().int().min(30).max(200).optional(),
  before:z.coerce.number().int().min(1).max(2147483647).optional(),
  after:z.coerce.number().int().min(0).max(2147483647).optional(),
  search:z.string().trim().min(2).max(80).optional(),
  view:z.enum(['pins','attachments']).optional(),
});
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function actor() {
  if(!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)throw new ChatError('Messaging authentication is not configured.',503);
  if(!(await auth()).userId)throw new ChatError('Sign in to use messaging.',401);
  const account=await session();
  if(!account)throw new ChatError('Account unavailable.',403);
  return account;
}
function errorResponse(error:unknown) {
  if(error instanceof ChatError)return json({error:error.message},error.status);
  if(error instanceof z.ZodError||error instanceof SyntaxError)return json({error:'Invalid messaging request.'},400);
  if(typeof error==='object'&&error!==null&&'cause' in error&&typeof error.cause==='object'&&error.cause!==null&&'code' in error.cause&&error.cause.code==='23505')
    return json({error:'This username is unavailable.'},409);
  return json({error:'Messaging request failed.'},500);
}
export async function GET(request:Request) {
  try {
    const user=await actor();
    const params=new URL(request.url).searchParams;
    if(params.has('discover')){
      const search=z.string().trim().min(2).max(60).parse(params.get('discover'));
      const after=params.has('cursor')?userKey.parse(params.get('cursor')):undefined;
      if(!await database().transaction(tx=>allowDiscovery(tx,user.id)))throw new ChatError('Search limit reached. Try again shortly.',429);
      const matches=await discoverChatUsers(user.id,search,after);
      return json({users:matches.slice(0,20),cursor:matches.length>20?matches[19].id:null});
    }
    if(params.has('profile')){
      const {id,username,name,allowRequests,showPresence}=user;
      const blocked=await database().query.blockedUsers.findMany({where:(table,{eq})=>eq(table.user,id),limit:150});
      const targets=blocked.map(row=>row.target);
      const names=targets.length?await database().query.users.findMany({columns:{id:true,name:true,username:true},where:(table,{inArray})=>inArray(table.id,targets)}):[];
      return json({id,username,name,allowRequests,showPresence,blocked:names});
    }
    if(!params.has('conversation'))return json({conversations:await listChats(user.id)});
    const conversation=id.parse(params.get('conversation'));
    if(params.get('info')==='1')return json(await database().transaction(tx=>chatInfo(tx,user.id,conversation)));
    const options=filter.parse(Object.fromEntries(params));
    return json(await database().transaction(tx=>chatHistory(tx,user.id,conversation,options)));
  }catch(error){return errorResponse(error);}
}
export async function POST(request:Request) {
  try {
    if(request.headers.get('origin')!==new URL(request.url).origin)throw new ChatError('Request origin rejected.',403);
    const user=await actor();
    const input=chatCommand.parse(JSON.parse((await readBounded(request.body,49152)).toString('utf8')));
    return json(await database().transaction(tx=>applyChatCommand(tx,user.id,input)));
  }catch(error){return errorResponse(error);}
}

import {requireGithubEnabled} from './policy';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {and,eq,gt} from 'drizzle-orm';
import {Octokit} from '@octokit/rest';
import {githubAccounts,githubOAuthStates,database,PlatformError,platformActor,type Transaction} from '@codesync/db';

export const digest=(text:string|Buffer)=>createHash('sha256').update(text).digest('hex');
export function config(){
  const {GITHUB_ENABLED,GITHUB_CLIENT_ID,GITHUB_CLIENT_SECRET,GITHUB_CALLBACK_URL,GITHUB_TOKEN_ENCRYPTION_KEY,GITHUB_APP_SLUG}=process.env;
  const key=Buffer.from(GITHUB_TOKEN_ENCRYPTION_KEY??'','base64');
  let callback:URL;
  try{callback=new URL(GITHUB_CALLBACK_URL??'');}catch{return null;}
  if(GITHUB_ENABLED!=='true'||!GITHUB_CLIENT_ID||!GITHUB_CLIENT_SECRET||!GITHUB_APP_SLUG||!/^[a-z0-9-]+$/.test(GITHUB_APP_SLUG)||key.length!==32||
    callback.protocol!=='https:'&&!(callback.protocol==='http:'&&callback.hostname==='localhost')||callback.username||callback.password||callback.search||callback.hash||
    callback.pathname!=='/api/github/callback')return null;
  return {client:GITHUB_CLIENT_ID,secret:GITHUB_CLIENT_SECRET,callback:callback.href,key,slug:GITHUB_APP_SLUG};
}
export function protect(value:string,key:Buffer,context:string){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(context));
  return [iv,cipher.update(value,'utf8'),cipher.final(),cipher.getAuthTag()].map(part=>part.toString('base64url')).join('.');
}
export function reveal(value:string,key:Buffer,context:string){
  const [iv,body,end,tag]=value.split('.').map(part=>Buffer.from(part,'base64url'));
  const cipher=createDecipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(context));cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(body),cipher.update(end),cipher.final()]).toString('utf8');
}
export function needsConfig(){
  const result=config();
  if(!result)throw new PlatformError('GitHub integration is disabled or incompletely configured.',503);
  return result;
}
export async function beginAuthorization(tx:Transaction,user:string){
  const app=needsConfig();
  await platformActor(tx,user);
  await requireGithubEnabled(tx);
  const state=randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url');
  await tx.delete(githubOAuthStates).where(eq(githubOAuthStates.user,user));
  await tx.insert(githubOAuthStates).values({hash:digest(state),user,verifier:protect(verifier,app.key,'oauth:'+user),expires:new Date(Date.now()+600000)});
  const url=new URL('https://github.com/login/oauth/authorize');
  url.search=new URLSearchParams({client_id:app.client,redirect_uri:app.callback,state,
    code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',scope:'offline_access'}).toString();
  return url;
}
export async function consumeAuthorization(tx:Transaction,user:string,state:string,now=new Date()){
  await platformActor(tx,user);
  await requireGithubEnabled(tx);
  if(!/^[\w-]{43}$/.test(state))throw new PlatformError('Invalid GitHub authorization state.',400);
  const [row]=await tx.delete(githubOAuthStates).where(and(eq(githubOAuthStates.hash,digest(state)),eq(githubOAuthStates.user,user),gt(githubOAuthStates.expires,now))).returning();
  if(!row)throw new PlatformError('GitHub authorization expired or was already used.',400);
  return reveal(row.verifier,needsConfig().key,'oauth:'+user);
}
type Token={access_token?:string;refresh_token?:string;expires_in?:number};
async function exchange(data:Record<string,string>){
  const app=needsConfig();
  const response=await fetch('https://github.com/login/oauth/access_token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
    headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:app.client,client_secret:app.secret,...data})});
  const token=await response.json() as Token;
  if(!response.ok||!token.access_token||!token.refresh_token||!Number.isSafeInteger(token.expires_in)||token.expires_in!<=0)
    throw new PlatformError('GitHub did not return an expiring authorization. Reauthorize the GitHub App.',401);
  return {access:token.access_token,refresh:token.refresh_token,expires:new Date(Date.now()+token.expires_in!*1000)};
}
export function client(token?:string){
  return new Octokit({auth:token,userAgent:'CodeSync-GitHub',log:{debug:()=>{},info:()=>{},warn:()=>{},error:()=>{}},request:{fetch:(url:RequestInfo|URL,init?:RequestInit)=>fetch(url,{...init,redirect:'error',
    signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)})},});
}
function sealed(user:string,token:Awaited<ReturnType<typeof exchange>>){
  const {key}=needsConfig();
  return {access:protect(token.access,key,'access:'+user),refresh:protect(token.refresh,key,'refresh:'+user),expires:token.expires};
}
export async function finishAuthorization(user:string,state:string,code:string){
  const verifier=await database().transaction(tx=>consumeAuthorization(tx,user,state));
  const token=await exchange({code,code_verifier:verifier,redirect_uri:needsConfig().callback});
  const {data}=await client(token.access).rest.users.getAuthenticated();
  await database().transaction(async tx=>{
    await platformActor(tx,user);
    await requireGithubEnabled(tx);
    const applied={providerId:String(data.id),login:data.login,avatar:data.avatar_url,...sealed(user,token)};
    const [previous]=await tx.select({providerId:githubAccounts.providerId}).from(githubAccounts).where(eq(githubAccounts.user,user)).for('update');
    if(previous&&previous.providerId!==applied.providerId)throw new PlatformError('Disconnect the existing GitHub identity before changing accounts.',409);
    await tx.insert(githubAccounts).values({user,...applied}).onConflictDoUpdate({target:githubAccounts.user,set:applied});
  });
}
export async function authorized(tx:Transaction,user:string){
  await platformActor(tx,user);
  await requireGithubEnabled(tx);
  const {key}=needsConfig();
  const [account]=await tx.select().from(githubAccounts).where(eq(githubAccounts.user,user)).for('update');
  if(!account)throw new PlatformError('Connect your GitHub account first.',401);
  if(account.expires.getTime()>Date.now()+60000)return client(reveal(account.access,key,'access:'+user));
  const token=await exchange({grant_type:'refresh_token',refresh_token:reveal(account.refresh,key,'refresh:'+user)});
  await tx.update(githubAccounts).set(sealed(user,token)).where(eq(githubAccounts.user,user));
  return client(token.access);
}
export type GitHub=ReturnType<typeof client>;

export async function renewAuthorization(user:string){
  if(!config())return;
  const [account]=await database().select({expires:githubAccounts.expires}).from(githubAccounts).where(eq(githubAccounts.user,user));
  if(account&&account.expires.getTime()<=Date.now()+60000)await database().transaction(tx=>authorized(tx,user));
}

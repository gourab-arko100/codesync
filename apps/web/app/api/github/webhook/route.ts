import {createHmac,timingSafeEqual} from 'node:crypto';
import {and,eq} from 'drizzle-orm';
import {database,githubAccounts,githubLinks,githubWebhookDeliveries} from '@codesync/db';
import {readBounded} from '../../../../lib/blob-assets';
import {githubPolicyEnabled} from '../../../../lib/github/policy';
import {config} from '../../../../lib/github/auth';
import {githubNotice} from '../../../../lib/github/notices';
import {safeHash} from '../../../../lib/github/provider';

function validSignature(body:Buffer,signature:string,secret:string){
  if(!/^sha256=[0-9a-f]{64}$/.test(signature))return false;
  return timingSafeEqual(Buffer.from(signature.slice(7),'hex'),createHmac('sha256',secret).update(body).digest());
}
const accepted=['push','pull_request','installation','installation_repositories','github_app_authorization','ping'];
export async function POST(request:Request){
  const secret=process.env.GITHUB_WEBHOOK_SECRET;
  if(!config()||!secret)return new Response(null,{status:404});
  const event=request.headers.get('x-github-event')??'',id=request.headers.get('x-github-delivery')??'';
  if(!accepted.includes(event)||!/^[a-zA-Z0-9-]{8,80}$/.test(id))return new Response(null,{status:400});
  try{
    const body=await readBounded(request.body,512*1024);
    if(!validSignature(body,request.headers.get('x-hub-signature-256')??'',secret))return new Response(null,{status:401});
    const json=JSON.parse(body.toString()) as {action?:string;installation?:{id?:number};repository?:{id?:number};sender?:{id?:number};ref?:string;after?:string};
    await database().transaction(async tx=>{
      if(event!=='github_app_authorization'&&!await githubPolicyEnabled(tx,true))return;
      const [delivery]=await tx.insert(githubWebhookDeliveries).values({id,event}).onConflictDoNothing().returning();
      if(!delivery)return;
      if(event==='github_app_authorization'&&json.action==='revoked'&&Number.isSafeInteger(json.sender?.id)){
        await tx.delete(githubAccounts).where(eq(githubAccounts.providerId,String(json.sender!.id)));
      }
      if(event==='push'&&Number.isSafeInteger(json.installation?.id)&&Number.isSafeInteger(json.repository?.id)&&typeof json.ref==='string'&&
        json.ref.startsWith('refs/heads/')&&json.after&&safeHash(json.after)){
        const changed=await tx.update(githubLinks).set({remote:json.after}).where(and(eq(githubLinks.installation,String(json.installation!.id)),
          eq(githubLinks.repository,String(json.repository!.id)),eq(githubLinks.branch,json.ref.slice(11)))).returning({project:githubLinks.project,user:githubLinks.owner,base:githubLinks.base});
        for(const row of changed)if(row.base!==json.after)await githubNotice(tx,row.project,row.user,'remote-updated',id+':'+row.project);
      }else if((event==='installation_repositories'||event==='installation'&&['deleted','suspend'].includes(json.action??''))&&Number.isSafeInteger(json.installation?.id)){
        await tx.update(githubLinks).set({remote:null}).where(eq(githubLinks.installation,String(json.installation!.id)));
      }
    });
    return new Response(null,{status:204});
  }catch{return new Response(null,{status:400});}
}

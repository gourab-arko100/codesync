'use server';

import {and,count,eq,gte,isNull,sql} from 'drizzle-orm';
import {abuseReports,canAccessChat,conversations,database,membership,messageAttachments,messages,users} from '@codesync/db';
import {id,userKey} from '@codesync/shared';
import {z} from 'zod';
import {session} from './session';

const input=z.object({kind:z.enum(['profile','project','attachment']),target:z.string().max(128),
  category:z.enum(['harassment','spam','impersonation','abusive-content','malicious-file','other']),
  description:z.string().trim().max(1000)});
export async function submitReport(value:unknown){
  const user=await session();
  if(!user)return {error:'Account unavailable.'};
  const parsed=input.safeParse(value);
  if(!parsed.success)return {error:'Check the report fields.'};
  const {kind,target,category,description}=parsed.data;
  if(!(kind==='profile'?userKey:id).safeParse(target).success)return {error:'Resource unavailable.'};
  return database().transaction(async tx=>{
    const [reporter]=await tx.select({id:users.id}).from(users).where(and(eq(users.id,user.id),isNull(users.disabledAt))).for('update');
    if(!reporter)return {error:'Account unavailable.'};
    const [recent]=await tx.select({total:count()}).from(abuseReports).where(and(eq(abuseReports.reporter,user.id),gte(abuseReports.createdAt,new Date(Date.now()-3600000))));
    if(recent.total>=10)return {error:'Report rate limit reached. Try again later.'};
    let evidence:string|null=null;
    if(kind==='project'&&!await membership(target,user.id,tx))return {error:'Resource unavailable.'};
    if(kind==='profile'){
      const [profile]=await tx.select({name:users.name,biography:users.biography}).from(users).where(and(eq(users.id,target),isNull(users.disabledAt)));
      if(!profile||target===user.id)return {error:'Resource unavailable.'};
      const [eligible]=(await tx.execute<{allowed:boolean}>(sql`select exists(
        select 1 from members a join members b on b.project=a.project join projects p on p.id=a.project
        where a."user"=${user.id} and b."user"=${target} and p.quarantined_at is null
      ) or exists(
        select 1 from conversations c where c.project is null and c.request in ('accepted','pending') and
        ((c.first_user=${user.id} and c.second_user=${target}) or (c.second_user=${user.id} and c.first_user=${target}))
      ) allowed`)).rows;
      if(!eligible?.allowed)return {error:'Resource unavailable.'};
      evidence=(profile.name+'\n'+profile.biography).slice(0,450);
    }
    if(kind==='attachment'){
      const [source]=await tx.select({chat:conversations,filename:messageAttachments.name}).from(messageAttachments)
        .innerJoin(messages,eq(messages.id,messageAttachments.message)).innerJoin(conversations,eq(conversations.id,messageAttachments.conversation))
        .where(and(eq(messageAttachments.id,target),isNull(messages.deletedAt)));
      if(!source||!await canAccessChat(tx,source.chat,user.id))return {error:'Resource unavailable.'};
      evidence=source.filename;
    }
    await tx.insert(abuseReports).values({reporter:user.id,kind,target,category,description,evidence}).onConflictDoNothing();
    return {ok:true};
  });
}

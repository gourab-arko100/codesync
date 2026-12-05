import {and,count,desc,eq,gt,inArray,isNull,sql} from 'drizzle-orm';
import type {z} from 'zod';
import type {chatCommand} from '@codesync/shared';
import {type Transaction} from './index.ts';
import {blockedUsers,conversations,conversationSettings,files,messageAttachments,messageReactions,messageReports,messages,users} from './schema.ts';
import {requireMessagingAccess} from './platform.ts';
import {blocked,ChatError,chatRevision,lockChat,lockPair,pair} from './chat-access.ts';

export type ChatCommand=z.infer<typeof chatCommand>;
type Send=Extract<ChatCommand,{type:'send'}>['data'];
const pairFilter=(a:string,b:string)=>{const [first,second]=pair(a,b);return and(eq(conversations.firstUser,first),eq(conversations.secondUser,second));};

export async function sendChat(tx:Transaction,user:string,input:Send) {
  const {row}=await lockChat(tx,input.conversation,user,{write:true});
  await requireMessagingAccess(tx,user);
  const [existing]=await tx.select({id:messages.id,sequence:messages.sequence,nonce:messages.nonce}).from(messages)
    .where(and(eq(messages.conversation,row.id),eq(messages.author,user),eq(messages.nonce,input.nonce)));
  if(existing)return existing;
  const configured=Number(process.env.CODESYNC_CHAT_MESSAGES_PER_MINUTE);
  const limit=Number.isInteger(configured)&&configured>=1&&configured<=60?configured:20;
  const [recent]=await tx.select({count:count()}).from(messages).where(and(eq(messages.conversation,row.id),eq(messages.author,user),gt(messages.createdAt,new Date(Date.now()-60000))));
  if(recent.count>=limit)throw new ChatError('Too many messages. Try again shortly.',429);
  if(input.reply)await findChatMessage(tx,row.id,input.reply);
  if(input.reference) {
    if(!row.project)throw new ChatError('Project file references belong in their project chat.');
    const [target]=await tx.select({id:files.id}).from(files)
      .where(and(eq(files.project,row.project),eq(files.id,input.reference),isNull(files.deletedAt)));
    if(!target)throw new ChatError('Referenced project file is unavailable.',404);
  }
  const attachments=[...new Set(input.attachments)];
  if(attachments.length) {
    const available=await tx.select({id:messageAttachments.id}).from(messageAttachments).where(and(
      eq(messageAttachments.conversation,row.id),eq(messageAttachments.user,user),isNull(messageAttachments.message),inArray(messageAttachments.id,attachments),
    )).for('update');
    if(available.length!==attachments.length)throw new ChatError('One or more attachments are unavailable.',404);
  }
  const [created]=await tx.insert(messages).values({
    conversation:row.id,project:row.project,author:user,nonce:input.nonce,body:input.body,reply:input.reply,
    snippet:input.snippet,language:input.snippet?input.language??'plain':null,reference:input.reference,
    referenceLine:input.reference?input.referenceLine:null,
  }).returning({id:messages.id,sequence:messages.sequence,nonce:messages.nonce});
  if(attachments.length)await tx.update(messageAttachments).set({message:created.id}).where(inArray(messageAttachments.id,attachments));
  return created;
}
export async function findChatMessage(tx:Transaction,conversation:string,id:string) {
  const [row]=await tx.select().from(messages).where(and(eq(messages.conversation,conversation),eq(messages.id,id),isNull(messages.deletedAt)));
  if(!row)throw new ChatError('Message unavailable.',404);
  return row;
}

export async function applyChatCommand(tx:Transaction,user:string,command:ChatCommand):Promise<{conversation?:string;ack?:Awaited<ReturnType<typeof sendChat>>}> {
  if(command.type==='profile') {
    const [changed]=await tx.update(users).set({username:command.username,allowRequests:command.allowRequests,showPresence:command.showPresence})
      .where(and(eq(users.id,user),isNull(users.disabledAt))).returning({id:users.id});
    if(!changed)throw new ChatError('Account unavailable.',403);
    return {};
  }
  if(command.type==='request'||command.type==='block') {
    const participants=await lockPair(tx,user,command.target);
    const actor=participants.find(row=>row.id===user&&!row.disabledAt);
    const peer=participants.find(row=>row.id===command.target);
    if(!actor||!peer)throw new ChatError('User unavailable.',404);
    const filter=pairFilter(user,command.target);
    const [existing]=await tx.select().from(conversations).where(filter).for('update');
    if(command.type==='block') {
      if(command.enabled) {
        const entries=await tx.select({target:blockedUsers.target}).from(blockedUsers).where(eq(blockedUsers.user,user)).limit(150);
        if(entries.length>=150&&!entries.some(row=>row.target===command.target))throw new ChatError('Blocked accounts limit reached.',429);
        await tx.insert(blockedUsers).values({user,target:command.target}).onConflictDoNothing();
        if(existing?.request==='pending')await tx.update(conversations).set({request:'cancelled'}).where(eq(conversations.id,existing.id));
      } else await tx.delete(blockedUsers).where(and(eq(blockedUsers.user,user),eq(blockedUsers.target,command.target)));
      if(existing)await chatRevision(tx,existing.id,true);
      return {conversation:existing?.id};
    }
    if(peer.disabledAt||await blocked(tx,user,peer.id))throw new ChatError('User unavailable.',404);
    await requireMessagingAccess(tx,user);
    if(existing && ['accepted','pending'].includes(existing.request))return {conversation:existing.id};
    if(!peer.allowRequests)throw new ChatError('This account is not accepting message requests.',403);
    const [recent]=await tx.select({count:count()}).from(conversations).where(and(eq(conversations.requester,user),
      eq(conversations.request,'pending'),gt(conversations.createdAt,new Date(Date.now()-3600000))));
    if(recent.count>=10)throw new ChatError('Too many pending requests.',429);
    if(existing) {
      if(Date.now()-existing.updatedAt.getTime()<60000)throw new ChatError('Wait before sending another request.',429);
      await tx.update(conversations).set({request:'pending',requester:user}).where(eq(conversations.id,existing.id));
      await chatRevision(tx,existing.id,true);
      return {conversation:existing.id};
    }
    const [firstUser,secondUser]=pair(user,peer.id);
    const [row]=await tx.insert(conversations).values({firstUser,secondUser,requester:user,request:'pending'}).returning({id:conversations.id});
    return {conversation:row.id};
  }
  if(command.type==='send')return {conversation:command.data.conversation,ack:await sendChat(tx,user,command.data)};
  const {row,role}=await lockChat(tx,command.conversation,user,{write:true,pending:command.type==='respond'||command.type==='settings'});
  if(command.type==='respond') {
    if(row.project||row.request!=='pending'||(command.decision==='cancelled'?row.requester!==user:row.requester===user))
      throw new ChatError('Request is no longer available.',409);
    await tx.update(conversations).set({request:command.decision}).where(eq(conversations.id,row.id));
    await chatRevision(tx,row.id,true);
  } else if(command.type==='settings') {
    const values={muted:command.muted,archived:command.archived};
    if(values.muted!==undefined||values.archived!==undefined) {
      await tx.insert(conversationSettings).values({conversation:row.id,user,...values})
        .onConflictDoUpdate({target:[conversationSettings.conversation,conversationSettings.user],set:values});
    }
  } else if(command.type==='read') {
    const [last]=await tx.select({sequence:messages.sequence}).from(messages)
      .where(eq(messages.conversation,row.id)).orderBy(desc(messages.sequence)).limit(1);
    const sequence=Math.min(command.sequence,last?.sequence??0);
    const [prior]=await tx.select().from(conversationSettings).where(and(eq(conversationSettings.conversation,row.id),eq(conversationSettings.user,user)));
    if(sequence>(prior?.readThrough??0)){
      await tx.insert(conversationSettings).values({conversation:row.id,user,readThrough:sequence})
        .onConflictDoUpdate({target:[conversationSettings.conversation,conversationSettings.user],set:{readThrough:sql`greatest(${conversationSettings.readThrough},${sequence})`}});
      await chatRevision(tx,row.id);
    }
  } else {
    const item=await findChatMessage(tx,row.id,command.message);
    if(command.type==='edit'||command.type==='delete') {
      if(item.author!==user)throw new ChatError('Only the sender may change this message.',403);
      await tx.update(messages).set(command.type==='edit'?{body:command.body,editedAt:new Date()}:{
        body:'',snippet:null,language:null,reference:null,referenceLine:null,deletedAt:new Date(),pinnedAt:null,
      }).where(eq(messages.id,item.id));
    } else if(command.type==='react') {
      if(command.enabled)await tx.insert(messageReactions).values({message:item.id,user,emoji:command.emoji}).onConflictDoNothing();
      else await tx.delete(messageReactions).where(and(eq(messageReactions.message,item.id),eq(messageReactions.user,user),eq(messageReactions.emoji,command.emoji)));
      await chatRevision(tx,row.id);
    } else if(command.type==='pin') {
      if(role==='viewer')throw new ChatError('Project viewers cannot pin messages.',403);
      await tx.update(messages).set({pinnedAt:command.enabled?new Date():null}).where(eq(messages.id,item.id));
    } else {
      const [reporter]=await tx.select({id:users.id}).from(users).where(eq(users.id,user)).for('update');
      if(!reporter)throw new ChatError('Account unavailable.',403);
      const [recent]=await tx.select({total:count()}).from(messageReports).where(and(eq(messageReports.user,user),gt(messageReports.createdAt,new Date(Date.now()-3600000))));
      if(recent.total>=10)throw new ChatError('Too many reports. Try again later.',429);
      await tx.insert(messageReports).values({message:item.id,user,reason:command.reason}).onConflictDoNothing();
    }
  }
  return {conversation:row.id};
}

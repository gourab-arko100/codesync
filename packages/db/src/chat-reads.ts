import {and,asc,desc,eq,gt,inArray,isNotNull,isNull,lt,ne,or,sql} from 'drizzle-orm';
import {alias} from 'drizzle-orm/pg-core';
import {database,type Transaction} from './index.ts';
import {conversations,conversationSettings,files,members,messageAttachments,messageReactions,messages,projects,users} from './schema.ts';
import {lockChat} from './chat-access.ts';

export async function listChats(user:string,db=database()) {
  const peer=alias(users,'chat_peer');
  const viewer=alias(conversationSettings,'chat_viewer');
  return db.select({
    id:conversations.id,project:conversations.project,name:sql<string>`coalesce(${projects.name},${peer.name})`,
    peer:peer.id,image:peer.image,request:conversations.request,requester:conversations.requester,
    muted:sql<boolean>`coalesce(${viewer.muted},false)`,archived:sql<boolean>`coalesce(${viewer.archived},false)`,
    unread:sql<number>`case when ${conversations.request}='accepted' then
      (select count(*)::int from (select 1 from messages m where m.conversation=${conversations.id}
       and m.sequence>coalesce(${viewer.readThrough},0) and m.author<>${user} and m.deleted_at is null limit 100) unread_rows)
      else 0 end`,
  }).from(conversations)
    .leftJoin(projects,eq(projects.id,conversations.project))
    .leftJoin(peer,eq(peer.id,sql<string>`case when ${conversations.firstUser}=${user} then ${conversations.secondUser} else ${conversations.firstUser} end`))
    .leftJoin(viewer,and(eq(viewer.conversation,conversations.id),eq(viewer.user,user)))
    .where(or(
      sql`exists(select 1 from members where members.project=${conversations.project} and members."user"=${user})`,
      and(isNull(conversations.project),or(eq(conversations.firstUser,user),eq(conversations.secondUser,user)),isNotNull(peer.id),isNull(peer.disabledAt),
        sql`not exists(select 1 from blocked_users b where (b."user"=${user} and b.target=${peer.id}) or (b.target=${user} and b."user"=${peer.id}))`),
    )).orderBy(desc(conversations.updatedAt),desc(conversations.id)).limit(150);
}

export async function chatInfo(tx:Transaction,user:string,conversation:string) {
  const {row,role}=await lockChat(tx,conversation,user,{pending:true});
  const [settings]=await tx.select().from(conversationSettings)
    .where(and(eq(conversationSettings.conversation,row.id),eq(conversationSettings.user,user)));
  const fields={id:users.id,name:users.name,username:users.username,image:users.image,presence:users.showPresence};
  const participants=row.project?
    await tx.select(fields).from(users).innerJoin(members,eq(members.user,users.id))
      .where(and(eq(members.project,row.project),isNull(users.disabledAt))).orderBy(asc(users.name)).limit(50):
    await tx.select(fields).from(users).where(inArray(users.id,[row.firstUser!,row.secondUser!]));
  const project=row.project?(await tx.select({name:projects.name}).from(projects).where(eq(projects.id,row.project)))[0]:null;
  return {id:row.id,project:row.project,request:row.request,requester:row.requester,role,name:project?.name??participants.find(p=>p.id!==user)?.name??'Conversation',
    muted:settings?.muted??false,archived:settings?.archived??false,readThrough:settings?.readThrough??0,participants};
}

export type MessagePage={windowSize?:number;before?:number;after?:number;search?:string;view?:'pins'|'attachments'};
export async function chatHistory(tx:Transaction,user:string,conversation:string,query:MessagePage={}) {
  const {row}=await lockChat(tx,conversation,user);
  const size=query.windowSize&&Number.isInteger(query.windowSize)?Math.min(200,Math.max(30,query.windowSize)):30;
  const reply=alias(messages,'replied_message');
  const target=alias(files,'referenced_file');
  const rows=await tx.select({
    id:messages.id,nonce:messages.nonce,sequence:messages.sequence,author:messages.author,displayName:users.name,username:users.username,avatar:users.image,
    body:messages.body,editedAt:messages.editedAt,deletedAt:messages.deletedAt,createdAt:messages.createdAt,snippet:messages.snippet,language:messages.language,
    reference:target.id,referencePath:target.path,referenceLine:messages.referenceLine,pinnedAt:messages.pinnedAt,
    replyId:reply.id,replyBody:sql<string|null>`case when ${reply.deletedAt} is null then left(${reply.body},160) end`,
  }).from(messages)
    .innerJoin(users,eq(users.id,messages.author))
    .leftJoin(reply,and(eq(reply.id,messages.reply),eq(reply.conversation,conversation)))
    .leftJoin(target,and(eq(target.id,messages.reference),eq(target.project,messages.project),isNull(target.deletedAt)))
    .where(and(eq(messages.conversation,conversation),
      query.before!==undefined?lt(messages.sequence,query.before):undefined,
      query.after!==undefined?gt(messages.sequence,query.after):undefined,
      query.search?and(isNull(messages.deletedAt),sql`strpos(lower(${messages.body}||' '||coalesce(${messages.snippet},'')),lower(${query.search}))>0`):undefined,
      query.view==='pins'?and(isNull(messages.deletedAt),isNotNull(messages.pinnedAt)):undefined,
      query.view==='attachments'?and(isNull(messages.deletedAt),sql`exists(select 1 from message_attachments a where a.message=${messages.id})`):undefined,
    )).orderBy(query.after===undefined?desc(messages.sequence):asc(messages.sequence)).limit(size+1);
  const page=rows.slice(0,size);
  if(query.after===undefined)page.reverse();
  const ids=page.filter(item=>!item.deletedAt).map(item=>item.id);
  const reactions=ids.length?await tx.select().from(messageReactions).where(inArray(messageReactions.message,ids)):[];
  const attachments=ids.length?await tx.select({id:messageAttachments.id,message:messageAttachments.message,name:messageAttachments.name,size:messageAttachments.size,mime:messageAttachments.mime})
    .from(messageAttachments).where(and(eq(messageAttachments.conversation,conversation),inArray(messageAttachments.message,ids))):[];
  const receipts=await tx.select({user:conversationSettings.user,sequence:conversationSettings.readThrough}).from(conversationSettings)
    .innerJoin(users,and(eq(users.id,conversationSettings.user),isNull(users.disabledAt)))
    .where(and(eq(conversationSettings.conversation,conversation),ne(conversationSettings.user,user),row.project?
      sql`exists(select 1 from members member where member.project=${row.project} and member."user"=${conversationSettings.user})`:undefined)).limit(50);
  return {revision:row.revision,more:rows.length>size,receipts,messages:page.map(item=>({
    ...item,body:item.deletedAt?'':item.body,snippet:item.deletedAt?null:item.snippet,
    reactions:reactions.filter(reaction=>reaction.message===item.id).map(({user,emoji})=>({user,emoji})),
    attachments:attachments.filter(attachment=>attachment.message===item.id),
  }))};
}

export async function discoverChatUsers(user:string,search:string,after?:string) {
  return database().select({id:users.id,name:users.name,username:users.username,image:users.image,allowRequests:users.allowRequests})
    .from(users).where(and(ne(users.id,user),isNull(users.disabledAt),after?gt(users.id,after):undefined,
      sql`(strpos(lower(${users.name}),lower(${search}))>0 or strpos(coalesce(${users.username},''),lower(${search}))>0)`,
      sql`not exists (select 1 from blocked_users b where (b."user"=${user} and b.target=${users.id}) or (b.target=${user} and b."user"=${users.id}))`,
    )).orderBy(asc(users.id)).limit(21);
}

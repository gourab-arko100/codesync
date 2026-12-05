import {and,eq,inArray,isNull,or,sql} from 'drizzle-orm';
import {database,membership,type Transaction} from './index.ts';
import {blockedUsers,conversations,projects,users} from './schema.ts';

export class ChatError extends Error {
  constructor(message:string,readonly status=400){super(message);}
}
export type ChatDb=ReturnType<typeof database>|Transaction;
export type Conversation=typeof conversations.$inferSelect;

export function pair(first:string,second:string):[string,string] {
  if(first===second)throw new ChatError('Choose another user.');
  return first<second?[first,second]:[second,first];
}
export async function blocked(db:ChatDb,first:string,second:string) {
  const [row]=await db.select({user:blockedUsers.user}).from(blockedUsers).where(or(
    and(eq(blockedUsers.user,first),eq(blockedUsers.target,second)),
    and(eq(blockedUsers.user,second),eq(blockedUsers.target,first)),
  )).limit(1);
  return Boolean(row);
}
export async function canAccessChat(db:ChatDb,row:Conversation,user:string) {
  if(row.project)return membership(row.project,user,db);
  if(!row.firstUser||!row.secondUser||![row.firstUser,row.secondUser].includes(user))return;
  const active=await db.select({id:users.id}).from(users)
    .where(and(inArray(users.id,[row.firstUser,row.secondUser]),isNull(users.disabledAt)));
  if(active.length!==2||await blocked(db,row.firstUser,row.secondUser))return;
  return 'direct' as const;
}
export async function lockChat(tx:Transaction,id:string,user:string,options:{pending?:boolean;write?:boolean}={}) {
  const [initial]=await tx.select().from(conversations).where(eq(conversations.id,id));
  if(!initial)throw new ChatError('Conversation unavailable.',404);
  if(initial.project) {
    await tx.select({id:projects.id}).from(projects).where(eq(projects.id,initial.project)).for('share');
  } else {
    if(!initial.firstUser||!initial.secondUser||![initial.firstUser,initial.secondUser].includes(user))
      throw new ChatError('Conversation unavailable.',404);
    await lockPair(tx,initial.firstUser,initial.secondUser,false);
  }
  const [row]=await tx.select().from(conversations).where(eq(conversations.id,id)).for(options.write?'update':'share');
  const role=row&&await canAccessChat(tx,row,user);
  if(!row||!role||(!options.pending&&row.request!=='accepted'))throw new ChatError('Conversation unavailable.',404);
  return {row,role};
}
export async function lockPair(tx:Transaction,first:string,second:string,write=true) {
  return tx.select().from(users).where(inArray(users.id,pair(first,second))).orderBy(users.id).for(write?'update':'share');
}
export async function chatRevision(tx:Transaction,id:string,updateActivity=false) {
  await tx.update(conversations).set({revision:sql`${conversations.revision}+1`,...(updateActivity?{updatedAt:new Date()}: {})})
    .where(eq(conversations.id,id));
}

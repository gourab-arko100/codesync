import {and,eq,isNull} from 'drizzle-orm';
import {members,notifications,notificationSettings,projects,users,type Transaction} from '@codesync/db';

export async function githubNotice(tx:Transaction,project:string,user:string,event:string,key:string){
  const [active]=await tx.select({user:members.user}).from(members)
    .innerJoin(users,and(eq(users.id,user),isNull(users.disabledAt))).innerJoin(projects,and(eq(projects.id,project),isNull(projects.quarantinedAt)))
    .where(and(eq(members.project,project),eq(members.user,user),eq(members.role,'owner')));
  if(!active)return;
  const [settings]=await tx.select({disabled:notificationSettings.disabled}).from(notificationSettings).where(eq(notificationSettings.user,user));
  if(settings?.disabled.includes('system'))return;
  await tx.insert(notifications).values({recipient:user,key:'github:'+key,category:'system',event:'github.'+event,project}).onConflictDoNothing();
}

import {and,count,desc,eq,isNull,sql} from 'drizzle-orm';
import {ChatError,canAccessChat,membership,type Transaction} from './index.ts';
import {announcements,classroomMembers,classrooms,codeReviews,conversations,members,reviewThreads,notifications,platformAudit,platformRoles,projects,tasks,users} from './schema.ts';

export class PlatformError extends Error{
  constructor(message:string,readonly status=400){super(message);}
}
export type PlatformRole=typeof platformRoles[number];
export function trustedAdministrators(){
  return new Set((process.env.CODESYNC_SUPER_ADMIN_IDS??'').split(',').map(id=>id.trim()).filter(id=>/^user_[a-zA-Z0-9]+$/.test(id)));
}
export async function platformActor(tx:Transaction,user:string,minimum:PlatformRole='user'){
  const [account]=await tx.select().from(users).where(and(eq(users.id,user),isNull(users.disabledAt)));
  const role=trustedAdministrators().has(user)?'super':account?.platformRole;
  if(!account||!role||platformRoles.indexOf(role)<platformRoles.indexOf(minimum))throw new PlatformError('Access unavailable.',403);
  return {account,role};
}
export async function audit(tx:Transaction,actor:string,action:string,targetType:string,target:string,reason:string){
  const [entry]=await tx.insert(platformAudit).values({actor,action,targetType,target,reason}).returning({id:platformAudit.id});
  return entry.id;
}
export async function noticeFeed(tx:Transaction,user:string,page:number,category:string,unread:boolean){
  await platformActor(tx,user);
  const base=and(eq(notifications.recipient,user),isNull(notifications.dismissedAt));
  const [[badge],rows]=await Promise.all([
    tx.select({total:count()}).from(notifications).where(and(base,isNull(notifications.readAt))),
    tx.select({id:notifications.id,event:notifications.event,category:notifications.category,createdAt:notifications.createdAt,readAt:notifications.readAt})
      .from(notifications).where(and(base,category?sql`${notifications.category}=${category}`:undefined,unread?isNull(notifications.readAt):undefined))
      .orderBy(desc(notifications.createdAt),desc(notifications.id)).limit(26).offset((page-1)*25),
  ]);
  return {unread:badge.total,rows:rows.slice(0,25),more:rows.length>25};
}
export async function noticeDestination(tx:Transaction,user:string,id:string){
  await platformActor(tx,user);
  const [notice]=await tx.select().from(notifications).where(and(eq(notifications.id,id),eq(notifications.recipient,user),isNull(notifications.dismissedAt)));
  if(!notice)throw new PlatformError('Notification unavailable.',404);
  if(notice.event.startsWith('classroom.')&&notice.announcement){
    const [enrollment]=await tx.select({user:classroomMembers.user}).from(classroomMembers).innerJoin(classrooms,and(eq(classrooms.id,classroomMembers.classroom),isNull(classrooms.quarantinedAt))).where(and(eq(classroomMembers.classroom,notice.announcement),eq(classroomMembers.user,user),eq(classroomMembers.status,'active')));
    if(!enrollment)throw new PlatformError('This classroom is no longer available.',404);
    return '/classrooms/'+notice.announcement;
  }
  const role=notice.project?await membership(notice.project,user,tx):undefined;
  if(notice.project&&!role)throw new PlatformError('This project is no longer available.',404);
  if(notice.review&&notice.project){
    const [review]=await tx.select({id:codeReviews.id,author:codeReviews.author,status:codeReviews.status}).from(codeReviews)
      .where(and(eq(codeReviews.id,notice.review),eq(codeReviews.project,notice.project)));
    if(!review||review.status==='draft'&&review.author!==user&&role!=='owner')throw new PlatformError('This code review is no longer available.',404);
    const [thread]=notice.discussion?await tx.select({id:reviewThreads.id}).from(reviewThreads).where(and(eq(reviewThreads.id,notice.discussion),eq(reviewThreads.review,review.id))):[];
    return '/projects/'+notice.project+'/reviews?review='+review.id+(thread?'&thread='+thread.id:'');
  }
  if(notice.conversation){
    const [chat]=await tx.select().from(conversations).where(eq(conversations.id,notice.conversation));
    if(!chat||!await canAccessChat(tx,chat,user))throw new PlatformError('This conversation is no longer available.',404);
    return '/messages?conversation='+chat.id;
  }
  if(notice.task&&notice.project){
    const [task]=await tx.select({id:tasks.id}).from(tasks).where(and(eq(tasks.id,notice.task),eq(tasks.project,notice.project),isNull(tasks.deletedAt)));
    if(!task)throw new PlatformError('This task is no longer available.',404);
    return '/projects/'+notice.project+'/tasks?task='+task.id;
  }
  if(notice.project)return '/projects/'+notice.project+(notice.category==='version'?'/history':notice.category==='contribution'?'/contributions':'');
  return '/notifications';
}
export async function activeAnnouncements(tx:Transaction){
  return tx.select({id:announcements.id,title:announcements.title,body:announcements.body,severity:announcements.severity})
    .from(announcements).where(and(eq(announcements.status,'published'),sql`(${announcements.expiresAt} is null or ${announcements.expiresAt}>now())`))
    .orderBy(desc(announcements.publishedAt)).limit(5);
}

export async function setPlatformRole(tx:Transaction,actor:string,target:string,role:PlatformRole,reason:string){
  await platformActor(tx,actor,'super');
  if(trustedAdministrators().has(target))throw new PlatformError('Bootstrap roles are managed in server configuration.',409);
  if(actor===target)throw new PlatformError('Another super administrator must change your role.',409);
  const [current]=await tx.select().from(users).where(eq(users.id,target)).for('update');
  if(!current)throw new PlatformError('Account unavailable.',404);
  if(current.platformRole==='super'||role==='super')throw new PlatformError('Super administrator grants are configured by operators.',403);
  await tx.update(users).set({platformRole:role}).where(eq(users.id,target));
  await audit(tx,actor,'account.role','user',target,reason);
}

export async function moderateAccount(tx:Transaction,actor:string,target:string,operation:'suspend'|'restore'|'restrict'|'unrestrict',reason:string,hours=24){
  const admin=await platformActor(tx,actor,operation==='restrict'||operation==='unrestrict'?'moderator':'administrator');
  const [row]=await tx.select().from(users).where(eq(users.id,target)).for('update');
  if(!row||target===actor||trustedAdministrators().has(target)||platformRoles.indexOf(row.platformRole)>=platformRoles.indexOf(admin.role))
    throw new PlatformError('This account cannot be moderated by your role.',403);
  if(operation==='suspend'||operation==='restore'){
    if(operation==='restore'){
      const [deleted]=await tx.select({id:platformAudit.id}).from(platformAudit).where(and(eq(platformAudit.targetType,'user'),eq(platformAudit.target,target),eq(platformAudit.action,'account.deletion-completed'))).limit(1);
      if(deleted||row.deletionRequestedAt)throw new PlatformError('Pending or completed account deletion cannot be restored.',409);
    }
    await tx.update(users).set({disabledAt:operation==='suspend'?new Date():null}).where(eq(users.id,target));
  }else{
    await tx.update(users).set({messagingRestrictedUntil:operation==='restrict'?new Date(Date.now()+hours*3600000):null}).where(eq(users.id,target));
  }
  const event=await audit(tx,actor,'account.'+operation,'user',target,reason);
  await tx.insert(notifications).values({recipient:target,key:'security:'+event,category:'security',event:'security.alert'});
}
export async function moderateProject(tx:Transaction,actor:string,project:string,quarantine:boolean,reason:string){
  await platformActor(tx,actor,'administrator');
  const [row]=await tx.select({id:projects.id}).from(projects).where(eq(projects.id,project)).for('update');
  if(!row)throw new PlatformError('Project unavailable.',404);
  if(!quarantine){
    const [owner]=await tx.select({user:members.user}).from(members).innerJoin(users,eq(users.id,members.user))
      .where(and(eq(members.project,project),eq(members.role,'owner'),isNull(users.disabledAt)));
    if(!owner)throw new PlatformError('Assign an eligible owner before lifting quarantine.',409);
  }
  await tx.update(projects).set({quarantinedAt:quarantine?new Date():null}).where(eq(projects.id,project));
  await audit(tx,actor,quarantine?'project.quarantine':'project.restore','project',project,reason);
}

export async function recoverProjectOwner(tx:Transaction,actor:string,project:string,target:string,reason:string){
  await platformActor(tx,actor,'super');
  const [scope]=await tx.select({quarantine:projects.quarantinedAt}).from(projects).where(eq(projects.id,project)).for('update');
  if(!scope?.quarantine)throw new PlatformError('Ownership recovery requires a quarantined project.',409);
  const people=await tx.select({id:members.user,role:members.role,disabled:users.disabledAt})
    .from(members).innerJoin(users,eq(users.id,members.user)).where(eq(members.project,project));
  if(people.some(row=>row.role==='owner'&&!row.disabled)||!people.some(row=>row.id===target&&row.role!=='owner'&&!row.disabled))
    throw new PlatformError('Choose an active project member for a project without an active owner.',409);
  await tx.select({id:users.id}).from(users).where(and(eq(users.id,target),isNull(users.disabledAt))).for('update');
  const [usage]=await tx.select({total:count()}).from(members).where(and(eq(members.user,target),eq(members.role,'owner')));
  if(usage.total>=30)throw new PlatformError('The proposed owner has reached their project limit.',409);
  await tx.delete(members).where(and(eq(members.project,project),eq(members.role,'owner')));
  await tx.update(members).set({role:'owner'}).where(and(eq(members.project,project),eq(members.user,target)));
  await audit(tx,actor,'project.recover-owner','project',project,reason);
}

export async function requireMessagingAccess(tx:Transaction,user:string){
  const [row]=await tx.select({until:users.messagingRestrictedUntil}).from(users).where(and(eq(users.id,user),isNull(users.disabledAt)));
  if(!row)throw new ChatError('Account unavailable.',403);
  if(row.until&&row.until.getTime()>Date.now())throw new ChatError('Messaging is temporarily restricted for this account.',403);
}

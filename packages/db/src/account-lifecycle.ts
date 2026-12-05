import {and,eq,inArray,sql} from 'drizzle-orm';
import {academicMembers,academicReports,classrooms,classroomMembers,facultyApplications,githubAccounts,githubOAuthStates,submissions,aiConversations,aiPreferences,vivaSessions,vivaSets,members,notificationMutes,notificationSettings,notifications,platformAudit,projectPreferences,projects,users,conversationSettings,blockedUsers,workspaceRunSettings,rateLimitWindows} from './schema.ts';
import {audit,PlatformError,trustedAdministrators} from './platform.ts';
import type {Transaction} from './index.ts';

export async function prepareAccountDeletion(tx:Transaction,user:string){
  const [account]=await tx.select().from(users).where(eq(users.id,user)).for('update');
  if(!account||trustedAdministrators().has(user)||account.platformRole==='super'||(account.disabledAt&&!account.deletionRequestedAt))
    throw new PlatformError('This account cannot be deleted through self-service.',403);
  const [owned]=await tx.select({id:members.project}).from(members).where(and(eq(members.user,user),eq(members.role,'owner'))).limit(1);
  const [classroom]=await tx.select({id:classrooms.id}).from(classrooms).where(eq(classrooms.owner,user)).limit(1);
  if(classroom)throw new PlatformError('Classroom ownership requires an academic records handoff before self-service account deletion.',409);
  if(owned)throw new PlatformError('Transfer ownership of shared projects or remove your individually owned projects before deleting the account.',409);
  if(account.deletionRequestedAt)return;
  const now=new Date();
  await tx.update(users).set({deletionRequestedAt:now,disabledAt:now}).where(eq(users.id,user));
  await audit(tx,user,'account.deletion-requested','user',user,'Explicit self-service confirmation');
}

export async function finalizeAccountDeletion(tx:Transaction,user:string,at:Date){
  await tx.insert(users).values({id:user,name:'Deleted account',disabledAt:at}).onConflictDoNothing();
  await tx.select({id:users.id}).from(users).where(eq(users.id,user)).for('update');
  const [completed]=await tx.select({id:platformAudit.id}).from(platformAudit).where(and(eq(platformAudit.targetType,'user'),eq(platformAudit.target,user),eq(platformAudit.action,'account.deletion-completed'))).limit(1);
  if(completed)return;
  const ownership=await tx.select({id:members.project}).from(members).where(and(eq(members.user,user),eq(members.role,'owner')));
  const ownedIds=ownership.map(item=>item.id);
  if(ownedIds.length)await tx.update(projects).set({quarantinedAt:at}).where(inArray(projects.id,ownedIds));
  const values={name:'Deleted account',image:null,username:null,biography:'',github:null,portfolio:null,editorSettings:null,
    allowRequests:false,showPresence:false,platformRole:'user' as const,disabledAt:at,deletionRequestedAt:null,messagingRestrictedUntil:null};
  await tx.update(users).set(values).where(eq(users.id,user));
  await tx.delete(members).where(and(eq(members.user,user),sql`${members.role}<>'owner'`));
  await tx.delete(rateLimitWindows).where(eq(rateLimitWindows.actor,user));
  await tx.delete(workspaceRunSettings).where(eq(workspaceRunSettings.scope,'user:'+user));
  await tx.delete(projectPreferences).where(eq(projectPreferences.user,user));
  await tx.delete(conversationSettings).where(eq(conversationSettings.user,user));
  await tx.delete(notificationSettings).where(eq(notificationSettings.user,user));
  await tx.delete(notificationMutes).where(eq(notificationMutes.user,user));
  await tx.delete(notifications).where(eq(notifications.recipient,user));
  await tx.delete(githubOAuthStates).where(eq(githubOAuthStates.user,user));
  await tx.delete(githubAccounts).where(eq(githubAccounts.user,user));
  await tx.delete(facultyApplications).where(eq(facultyApplications.user,user));
  await tx.update(classroomMembers).set({status:'removed',permissions:[]}).where(eq(classroomMembers.user,user));
  await tx.update(classrooms).set({archivedAt:at}).where(and(eq(classrooms.owner,user),sql`${classrooms.archivedAt} is null`));
  await tx.delete(academicMembers).where(eq(academicMembers.user,user));
  await tx.delete(academicReports).where(eq(academicReports.creator,user));
  await tx.delete(submissions).where(eq(submissions.creator,user));
  await tx.delete(aiConversations).where(eq(aiConversations.owner,user));
  await tx.delete(vivaSessions).where(eq(vivaSessions.owner,user));
  await tx.delete(vivaSets).where(eq(vivaSets.owner,user));
  await tx.delete(aiPreferences).where(eq(aiPreferences.user,user));
  await tx.delete(blockedUsers).where(eq(blockedUsers.user,user));
  await audit(tx,user,'account.deletion-completed','user',user,ownedIds.length?'External Clerk deletion. Owned projects quarantined.':'Clerk deletion confirmed');
}

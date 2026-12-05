import { notFound } from 'next/navigation';
import { and, asc, desc, eq, gt, isNull, isNotNull, sql } from 'drizzle-orm';
import { activity, assets, database, files, folders, invites, members, membership, messages, conversationSettings, projects, tasks, users } from '@codesync/db';
import {defaultEditorPreferences,editorPreferences,id} from '@codesync/shared';
import { session } from '../../../lib/session';
import { Workspace } from './workspace';

export default async function Page({params,searchParams}: {params: Promise<{project: string}>;searchParams:Promise<{file?:string;line?:string;panel?:string;review?:string;thread?:string}>}) {
  const {project} = await params;
  const fileQuery=await searchParams;
  const user = await session();
  if (!user || !id.safeParse(project).success) notFound();
  const db = database();
  const data = await db.transaction(async tx => {
    const [current] = await tx.select().from(projects).where(eq(projects.id, project)).for('share');
    const role = current && await membership(project, user.id, tx);
    if (!role) return null;
    const [tree, board, history, team, trash, invitations, directories, deletedDirectories, unread] = await Promise.all([
      tx.select({id:files.id,path:files.path,asset:files.asset,mime:assets.mime,updatedAt:files.updatedAt,size:sql<number>`coalesce(${assets.size},octet_length(${files.state}),0)`}).from(files).leftJoin(assets,and(eq(files.asset,assets.id),eq(assets.project,project))).where(and(eq(files.project, project), isNull(files.deletedAt))).orderBy(asc(files.path)),
      tx.select({id: tasks.id, title: tasks.title, status: tasks.status}).from(tasks).where(and(eq(tasks.project, project),isNull(tasks.deletedAt),isNull(tasks.archivedAt))).orderBy(asc(tasks.createdAt)),
      tx.select({id: activity.id, subject: activity.subject, kind: activity.kind, at: activity.createdAt, name: users.name}).from(activity)
        .innerJoin(users, eq(users.id, activity.actor)).where(eq(activity.project, project)).orderBy(desc(activity.createdAt)).limit(50),
      tx.select({id: users.id, name: users.name, role: members.role}).from(members)
        .innerJoin(users, eq(users.id, members.user)).where(eq(members.project, project)),
      role !== 'viewer' ? tx.select({id:files.id,path:files.path}).from(files)
        .where(and(eq(files.project,project),isNotNull(files.deletedAt),isNull(files.trashGroup))).orderBy(desc(files.deletedAt)) : [],
      role === 'owner' ? tx.select({hash:invites.hash,role:invites.role}).from(invites)
        .where(and(eq(invites.project,project),gt(invites.expiresAt,new Date()))).orderBy(desc(invites.expiresAt)) : [],
      tx.select({id:folders.id,path:folders.path}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt))).orderBy(asc(folders.path)),
      role!=='viewer' ? tx.select({id:folders.id,path:folders.path,group:folders.trashGroup}).from(folders)
        .where(and(eq(folders.project,project),isNotNull(folders.deletedAt))).orderBy(asc(folders.path)) : [],
      tx.select({total:sql<number>`count(*)::int`}).from(messages).where(and(eq(messages.conversation,project),isNull(messages.deletedAt),
        sql`${messages.author} <> ${user.id} and ${messages.sequence} > coalesce((select ${conversationSettings.readThrough} from ${conversationSettings}
        where ${conversationSettings.conversation}=${project} and ${conversationSettings.user}=${user.id}),0)`)),
    ]);
    return {project: current, role, tree, board, history, team, trash, invitations, directories, unreadChat:unread[0]?.total??0, deletedDirectories:deletedDirectories.filter((row,i,all)=>all.findIndex(item=>item.group===row.group)===i)};
  });
  if (!data) notFound();
  const preferences=editorPreferences.safeParse(user.editorSettings);
  return <Workspace {...data} requestedPanel={fileQuery.panel} requestedReview={fileQuery.review} requestedThread={fileQuery.thread} initialPreferences={preferences.success?preferences.data:defaultEditorPreferences} requestedFile={fileQuery.file} requestedLine={Number(fileQuery.line)||undefined} user={{id: user.id, name: user.name}}/>;
}

export const metadata={title:"Code workspace"};

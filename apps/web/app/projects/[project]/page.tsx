import Link from 'next/link';
import {notFound} from 'next/navigation';
import {and,count,desc,eq,isNull,sql} from 'drizzle-orm';
import {activity,codeReviews,database,files,folders,members,membership,projectPreferences,projects,tasks,users} from '@codesync/db';
import {id} from '@codesync/shared';
import {session} from '../../../lib/session';
import {FavoriteButton} from '../../dashboard/favorite';
import {ProjectSettings} from './settings';

export const metadata={title:'Project overview'};
export default async function Overview({params,searchParams}:{params:Promise<{project:string}>;searchParams:Promise<{settings?:string}>}) {
  const {project}=await params;
  const user=await session();
  if(!user||!id.safeParse(project).success)notFound();
  const data=await database().transaction(async tx=>{
    const [row]=await tx.select().from(projects).where(eq(projects.id,project)).for('share');
    const role=row&&await membership(project,user.id,tx);
    if(!row||!role)return;
    const [team,history,docs,dirs,board,preference,reviewCount]=await Promise.all([
      tx.select({name:users.name,role:members.role}).from(members).innerJoin(users,eq(users.id,members.user)).where(eq(members.project,project)),
      tx.select({kind:activity.kind,subject:activity.subject,at:activity.createdAt,name:users.name}).from(activity)
        .innerJoin(users,eq(activity.actor,users.id)).where(eq(activity.project,project)).orderBy(desc(activity.createdAt)).limit(12),
      tx.select({total:count()}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt))),
      tx.select({total:count()}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt))),
      tx.select({status:tasks.status,total:count()}).from(tasks).where(and(eq(tasks.project,project),isNull(tasks.deletedAt),isNull(tasks.archivedAt))).groupBy(tasks.status),
      tx.select().from(projectPreferences).where(and(eq(projectPreferences.project,project),eq(projectPreferences.user,user.id))),
      tx.select({total:count()}).from(codeReviews).where(and(eq(codeReviews.project,project),isNull(codeReviews.archivedAt),sql`${codeReviews.status} in ('open','in-review','changes-requested')`)),
    ]);
    return {row,role,team,history,docs:docs[0].total,dirs:dirs[0].total,board,openReviews:reviewCount[0]?.total??0,favorite:preference[0]?.favorite??false};
  });
  if(!data)notFound();
  const {row,role,team,history,docs,dirs,board,openReviews,favorite}=data;
  const settings=role==='owner'&&(await searchParams).settings==='1';
  return <main className="dashboard overview">
    <nav className="dashboard-views" aria-label="Project navigation"><Link href="/dashboard">Projects</Link><Link href={'/workspace/'+project}>Open workspace</Link>
      <Link href={'/projects/'+project+'/tasks'}>Tasks</Link><Link href={'/projects/'+project+'/contributions'}>Contributions</Link><Link href={'/projects/'+project+'/history'}>Version history</Link><Link href={'/messages?conversation='+project}>Project chat</Link><Link href={'/workspace/'+project+'?panel=team'}>Team</Link>
      <Link href={'/projects/'+project+'/reviews'}>Reviews ({openReviews} active)</Link><Link href={'/projects/'+project+'/replay'}>Code replay</Link><Link href={'/projects/'+project+'/debugging'}>Debugging</Link><Link href={'/projects/'+project+'/academic'}>Report Center</Link><Link href={'/projects/'+project+'/academic?tab=documentation'}>Documentation</Link><Link href={'/projects/'+project+'/academic?tab=submission'}>Submission preparation</Link>{role==='owner'&&<Link href={'/projects/'+project+'/source-control'}>Source Control</Link>}<Link href={'/ai?project='+project}>AI assistant</Link><Link href={'/viva?project='+project}>Viva preparation</Link><Link href={'/report?kind=project&target='+project}>Report project</Link>{role==='owner'&&<Link href={'/projects/'+project+(settings?'':'?settings=1')}>{settings?'Overview':'Settings'}</Link>}</nav>
    <div className="dashboard-title"><div><p className="muted">{row.archivedAt?'Archived · Read-only source':row.status} · {role}</p><h1>{row.name}</h1></div>
      <FavoriteButton project={project} value={favorite}/></div>
    {settings?<ProjectSettings project={row}/>:<>
      <p>{row.description||'This project has no description yet.'}</p>
      <dl className="project-stats"><div><dt>Language</dt><dd>{row.language}</dd></div><div><dt>Deadline</dt><dd>{row.deadline??'None'}</dd></div>
        <div><dt>Owner</dt><dd>{team.filter(member=>member.role==='owner').map(member=>member.name).join(', ')||'Unavailable'}</dd></div>
        <div><dt>Files</dt><dd>{docs}</dd></div><div><dt>Folders</dt><dd>{dirs}</dd></div><div><dt>Updated</dt><dd>{row.updatedAt.toLocaleDateString()}</dd></div></dl>
      {row.tags.length>0&&<p className="muted">{row.tags.join(' · ')}</p>}
      <div className="overview-columns"><section><h2>Members</h2><ul className="plain-list">{team.map((member,index)=><li key={index}>{member.name}<span className="muted">{member.role}</span></li>)}</ul>
        <h2>Task summary</h2>{board.length?<ul className="plain-list">{board.map(entry=><li key={entry.status}>{({todo:'To do',doing:'In progress',review:'In review',done:'Done'})[entry.status]}<span>{entry.total}</span></li>)}</ul>:<p className="muted">No tasks yet.</p>}
      </section><section><h2>Recent activity</h2>{history.length?<ul className="plain-list">{history.map((event,index)=><li key={index}>{event.name} · {event.kind.replaceAll('.',' ')} · {event.subject}<time>{event.at.toLocaleDateString()}</time></li>)}</ul>:<p className="muted">No project activity yet.</p>}</section></div>
    </>}
  </main>;
}

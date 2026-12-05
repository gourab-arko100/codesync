import {trustedAdministrators} from '@codesync/db';
import Link from 'next/link';
import {UserButton} from '@clerk/nextjs';
import {FolderGit2} from 'lucide-react';
import {and,asc,desc,eq,isNotNull,isNull,sql,type SQL} from 'drizzle-orm';
import {database,members,projectPreferences,projects} from '@codesync/db';
import {projectLanguages} from '@codesync/shared';
import {session} from '../../lib/session';
import {ArchiveImport} from '../archive-import';
import {Brand} from '../site';
import {CreateProject} from './project-form';
import {FavoriteButton} from './favorite';

const views=['All','Owned','Shared','Recent','Favorites','Archived'] as const;
type View=typeof views[number];
const pageSize=36;
export default async function Dashboard({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  const user=await session();
  if(!user)return <main className="readable"><h1>Account unavailable</h1><Link href="/">Back to CodeSync</Link></main>;
  const query=await searchParams;
  const view=views.includes(query.view as View)?query.view as View:'All';
  const term=(query.q??'').trim().slice(0,100);
  const language=projectLanguages.find(value=>value===query.language);
  const page=Math.min(100,Math.max(1,Math.floor(Number(query.page)||1)));
  const grid=query.layout==='grid';
  const sort=query.sort==='name'||query.sort==='deadline'?query.sort:'updated';
  const updated=sql<Date>`greatest(${projects.updatedAt},(select max(f.updated_at) from files f where f.project=${projects.id} and f.deleted_at is null))`;
  const filters:SQL[]=[eq(members.user,user.id),isNull(projects.quarantinedAt),view==='Archived'?isNotNull(projects.archivedAt):isNull(projects.archivedAt)];
  if(view==='Owned')filters.push(eq(members.role,'owner'));
  if(view==='Shared')filters.push(sql`${members.role}<>'owner'`);
  if(view==='Favorites')filters.push(eq(projectPreferences.favorite,true));
  if(view==='Recent')filters.push(isNotNull(projectPreferences.lastOpened));
  if(language)filters.push(eq(projects.language,language));
  if(term)filters.push(sql`strpos(lower(${projects.name}||' '||${projects.description}||' '||array_to_string(${projects.tags},' ')),lower(${term}))>0`);
  const rows=await database().select({
    project:projects,role:members.role,favorite:projectPreferences.favorite,lastOpened:projectPreferences.lastOpened,updated,
    owner:sql<string|null>`(select u.name from members m join users u on u.id=m."user" where m.project=${projects.id} and m.role='owner' order by u.id limit 1)`,
    team:sql<number>`(select count(*)::int from members m where m.project=${projects.id})`,
  }).from(members).innerJoin(projects,eq(projects.id,members.project))
    .leftJoin(projectPreferences,and(eq(projectPreferences.project,projects.id),eq(projectPreferences.user,user.id)))
    .where(and(...filters))
    .orderBy(view==='Recent'?desc(projectPreferences.lastOpened):sort==='name'?asc(projects.name):sort==='deadline'?sql`${projects.deadline} asc nulls last`:desc(updated),asc(projects.id))
    .limit(pageSize+1).offset((page-1)*pageSize);
  const href=(values:Record<string,string>)=>'/dashboard?'+new URLSearchParams({view,q:term,language:language??'',layout:grid?'grid':'list',sort,page:String(page),...values});
  return <><header className="dashboard-header"><Brand/><nav className="dashboard-messaging"><Link href="/messages">Messages</Link><Link href="/settings">Settings</Link><UserButton/></nav></header>
    <main className="dashboard">
      <div className="dashboard-title"><div><p className="muted">Your workspace</p><h1>Projects</h1></div><CreateProject/></div><ArchiveImport/>
      <nav className="dashboard-views" aria-label="Project views"><Link href="/classrooms">Classrooms</Link><Link href="/ai">AI assistant</Link><Link href="/viva">Viva practice</Link>{(user.platformRole!=='user'||trustedAdministrators().has(user.id))&&<Link href="/admin">Administration</Link>}{views.map(item=><Link key={item} href={href({view:item,page:'1'})} aria-current={item===view?'page':undefined}>{item}</Link>)}</nav>
      <form className="dashboard-filters">
        <input type="hidden" name="view" value={view}/><input type="hidden" name="layout" value={grid?'grid':'list'}/>
        <input aria-label="Search projects" name="q" placeholder="Search name, description, or tag" defaultValue={term}/>
        <select aria-label="Programming language" name="language" defaultValue={language??''}><option value="">All languages</option>{projectLanguages.map(value=><option key={value}>{value}</option>)}</select>
        <select aria-label="Sort projects" name="sort" defaultValue={sort}><option value="updated">Last updated</option><option value="name">Name</option><option value="deadline">Deadline</option></select>
        <button className="button small">Apply</button><Link href={href({layout:grid?'list':'grid'})}>{grid?'List view':'Grid view'}</Link>
      </form>
      {rows.length?<div className={'dashboard-results'+(grid?' grid-view':'')}>{rows.slice(0,pageSize).map(({project,role,favorite,lastOpened,updated,owner,team})=>
        <article key={project.id} className="dashboard-project">
          <Link href={'/projects/'+project.id} className="project-detail-link"><FolderGit2 size={20}/><span><strong>{project.name}</strong><small>{project.description||'Private project'}</small></span></Link>
          <div className="dashboard-project-meta"><span>{project.language} · {project.status}{project.archivedAt?' · Archived':''}</span>
            <span>{owner??'Owner unavailable'} · {team} members · {role}</span>
            <span>Updated {new Date(updated).toLocaleDateString()}{lastOpened?' · Opened '+new Date(lastOpened).toLocaleDateString():''}</span>
            {project.deadline&&<span>Deadline {project.deadline}</span>}
            {project.tags.length>0&&<span>{project.tags.join(' · ')}</span>}
          </div>
          <div className="dashboard-project-actions"><FavoriteButton project={project.id} value={favorite??false}/><Link href={'/workspace/'+project.id}>Open workspace</Link></div>
        </article>)}</div>:<div className="empty"><FolderGit2 size={25}/><h2>No projects in this view</h2><p>Create a project, accept an invitation, or change the filters.</p></div>}
      {(page>1||rows.length>pageSize)&&<nav className="dashboard-views" aria-label="Project pages">
        {page>1&&<Link href={href({page:String(page-1)})}>Previous</Link>}<span>Page {page}</span>
        {rows.length>pageSize&&<Link href={href({page:String(page+1)})}>Next</Link>}</nav>}
    </main></>;
}

export const metadata={title:"Dashboard"};

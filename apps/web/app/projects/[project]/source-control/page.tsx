import Link from 'next/link';
import {notFound} from 'next/navigation';
import {githubProject} from '../../../../lib/github/actions';
import {SourcePanel} from './panel';

export const metadata={title:'Source Control'};
export default async function SourceControl({params}:{params:Promise<{project:string}>}){
  const {project}=await params;
  const response=await githubProject(project);
  if(!response.data)notFound();
  const {linked,enabled,archived,link}=response.data;
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href={'/workspace/'+project}>Workspace</Link>
    <Link href={'/projects/'+project}>Project overview</Link><Link href="/settings/github">GitHub settings</Link></nav>
    <h1>Source Control</h1>{link&&<p>Linked to {link.slug} · {link.branch} {link.syncedAt&&' · Last synchronized '+link.syncedAt.toISOString()}</p>}
    <SourcePanel project={project} linked={linked} enabled={enabled} archived={archived}/>
  </main>;
}

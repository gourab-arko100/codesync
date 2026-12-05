import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadDebug} from '../../../../lib/collab-work/actions';
import {DebugPanel} from './panel';

export const metadata={title:'Collaborative debugging'};
export default async function Page({params,searchParams}:{params:Promise<{project:string}>;searchParams:Promise<{session?:string}>}){
  const {project}=await params;
  const query=await searchParams;
  const result=await loadDebug(project);
  if(!result.data)notFound();
  const base='/projects/'+project;
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href={base}>Project overview</Link><Link href={'/workspace/'+project}>Workspace</Link><Link href={base+'/reviews'}>Code reviews</Link></nav>
    <h1>Collaborative debugging</h1><DebugPanel project={project} initial={result.data} selectedSession={query.session}/></main>;
}

import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadContributions} from '../../../../lib/project-work';
import {ContributionPanel} from './contribution-panel';

export const metadata={title:'Project contributions'};
export default async function Contributions({params}:{params:Promise<{project:string}>}){
  const {project}=await params;
  const result=await loadContributions(project,{});
  if(!result.data)notFound();
  return <main className="dashboard overview">
    <nav className="dashboard-views" aria-label="Project navigation"><Link href={'/projects/'+project}>Project overview</Link><Link href={'/workspace/'+project}>Workspace</Link><Link href={'/projects/'+project+'/tasks'}>Tasks</Link></nav>
    <h1>Project contributions</h1><ContributionPanel project={project} initial={result.data}/>
  </main>;
}

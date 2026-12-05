import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadWork} from '../../../../lib/project-work';
import {TaskBoard} from './task-board';

export const metadata={title:'Project tasks'};
export default async function Tasks({params,searchParams}:{params:Promise<{project:string}>;searchParams:Promise<{task?:string;file?:string;start?:string;end?:string;title?:string}>}){
  const {project}=await params;
  const query=await searchParams;
  const result=await loadWork(project);
  if(!result.data)notFound();
  return <main className="dashboard overview">
    <nav className="dashboard-views" aria-label="Project navigation"><Link href={'/projects/'+project}>Project overview</Link><Link href={'/workspace/'+project}>Workspace</Link><Link href={'/projects/'+project+'/contributions'}>Contributions</Link></nav>
    <h1>Project tasks</h1><TaskBoard project={project} initial={result.data} query={query}/>
  </main>;
}

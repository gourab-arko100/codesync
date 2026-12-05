import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadReplay} from '../../../../lib/collab-work/actions';
import {ReplayPanel} from './panel';

export const metadata={title:'Code replay'};
export default async function Page({params,searchParams}:{params:Promise<{project:string}>;searchParams:Promise<{file?:string;snapshot?:string}>}){
  const {project}=await params;
  const query=await searchParams;
  const result=await loadReplay(project,{snapshot:query.snapshot},query.file);
  if(!result.data)notFound();
  const base='/projects/'+project;
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href={base}>Project overview</Link><Link href={base+'/history'}>Version history</Link><Link href={'/workspace/'+project}>Workspace</Link></nav>
    <h1>Code replay</h1><ReplayPanel project={project} initial={result.data}/></main>;
}

import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadReviews} from '../../../../lib/collab-work/actions';
import {ReviewsPanel} from './panel';

export const metadata={title:'Code reviews'};
export default async function Page({params,searchParams}:{params:Promise<{project:string}>;searchParams:Promise<{review?:string;thread?:string}>}){
  const {project}=await params;
  const query=await searchParams;
  const result=await loadReviews(project);
  if(!result.data)notFound();
  const base='/projects/'+project;
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href={base}>Project overview</Link><Link href={'/workspace/'+project}>Workspace</Link><Link href={base+'/replay'}>Code replay</Link><Link href={base+'/debugging'}>Debugging</Link></nav>
    <h1>Code reviews</h1><ReviewsPanel project={project} initial={result.data} seed={query}/></main>;
}

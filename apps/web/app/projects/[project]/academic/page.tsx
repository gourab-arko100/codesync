import Link from 'next/link';
import {notFound} from 'next/navigation';
import {academicHome} from '../../../../lib/academic/actions';
import {AcademicCenter} from './center';

export const metadata={title:'Academic workspace'};
export default async function Page({params,searchParams}:{params:Promise<{project:string}>;searchParams:Promise<{tab?:string}>}){
  const {project}=await params;
  const {tab}=await searchParams;
  const result=await academicHome(project);
  if(!result.data)notFound();
  return <main className="dashboard overview academic-workspace">
    <nav className="dashboard-views academic-controls"><Link href={'/projects/'+project}>Project overview</Link><Link href={'/workspace/'+project}>Workspace</Link></nav>
    <h1>Academic workspace</h1><AcademicCenter project={project} initial={result.data} initialTab={['documentation','submission','profiles'].includes(tab??'')?tab!:'reports'}/>
  </main>;
}

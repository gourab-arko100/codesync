import Link from 'next/link';
import {notFound} from 'next/navigation';
import {listAi} from '../../lib/ai/actions';
import {Assistant} from './assistant';

export const metadata={title:'AI coding assistant'};
export default async function Page({searchParams}:{searchParams:Promise<{project?:string}>}){
  const {project}=await searchParams;
  const result=await listAi(project||undefined);
  if(!result.data)notFound();
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href={project?'/workspace/'+project:'/dashboard'}>{project?'Workspace':'Projects'}</Link></nav>
    <h1>AI coding assistant</h1><Assistant project={project||undefined} initial={result.data}/></main>;
}

import Link from 'next/link';
import {notFound} from 'next/navigation';
import {listAi} from '../../lib/ai/actions';
import {Viva} from './viva';

export const metadata={title:'Viva preparation'};
export default async function Page({searchParams}:{searchParams:Promise<{project?:string}>}){
  const {project}=await searchParams;
  const result=await listAi(project||undefined);
  if(!result.data)notFound();
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href={project?'/workspace/'+project:'/dashboard'}>{project?'Workspace':'Projects'}</Link><Link href={'/ai'+(project?'?project='+project:'')}>AI assistant</Link><Link href="/ai/settings">AI privacy</Link></nav>
    <h1>Viva preparation</h1><Viva project={project||undefined} initial={result.data}/></main>;
}

import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadHistory} from '../../../../lib/project-work';
import {HistoryPanel} from './history-panel';

export const metadata={title:'Version history'};
export default async function History({params,searchParams}:{params:Promise<{project:string}>;searchParams:Promise<{file?:string;snapshot?:string}>}){
  const {project}=await params;
  const {file,snapshot}=await searchParams;
  const result=await loadHistory(project,snapshot?{snapshot}:undefined,file);
  if(!result.data)notFound();
  return <main className="dashboard overview">
    <nav className="dashboard-views" aria-label="Project navigation"><Link href={'/projects/'+project}>Project overview</Link><Link href={'/workspace/'+project+(file?'?file='+encodeURIComponent(file):'')}>Workspace</Link></nav>
    <h1>{file?'File version history':'Version history'}</h1><HistoryPanel project={project} initial={result.data} activeFile={file} initialSnapshot={snapshot}/>
  </main>;
}

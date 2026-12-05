import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadPlatform} from '../../lib/platform-actions';
import {AdminConsole} from './console';
export const metadata={title:'Platform administration'};
const sections=['overview','users','projects','reports','audit','announcements'];
export default async function Admin({searchParams}:{searchParams:Promise<{area?:string;page?:string;q?:string}>}){
  const query=await searchParams;
  const section=sections.includes(query.area??'')?query.area!:'reports';
  const page=Math.min(400,Math.max(1,Number.parseInt(query.page??'1',10)||1));
  const search=(query.q??'').slice(0,70);
  const result=await loadPlatform(section,page,search);
  if(!result.data)notFound();
  const links=result.data.role==='moderator'?['reports']:sections;
  return <main className="dashboard overview">
    <nav className="dashboard-views" aria-label="Administration"><Link href="/dashboard">Projects dashboard</Link>{result.data.role!=='moderator'&&<><Link href="/admin/ai">AI usage</Link><Link href="/admin/faculty">Faculty approval</Link><Link href="/admin/github">GitHub integration</Link><Link href="/admin/runtimes">Runtimes</Link></>}{links.map(area=><Link aria-current={area===section?'page':undefined} key={area} href={'/admin?area='+area}>{area[0].toUpperCase()+area.slice(1)}</Link>)}</nav>
    <h1>Platform administration</h1><AdminConsole key={section+page+search} data={result.data} page={page} search={search}/>
  </main>;
}

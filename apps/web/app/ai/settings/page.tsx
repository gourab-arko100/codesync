import Link from 'next/link';
import {notFound} from 'next/navigation';
import {listAi} from '../../../lib/ai/actions';
import {AiPrivacy} from './privacy';

export const metadata={title:'AI privacy settings'};
export default async function Page(){
  const result=await listAi();
  if(!result.data)notFound();
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href="/ai">AI assistant</Link><Link href="/viva">Viva practice</Link><Link href="/privacy">Privacy policy</Link></nav>
    <h1>AI privacy and history</h1><AiPrivacy initial={result.data.usage.settings}/></main>;
}

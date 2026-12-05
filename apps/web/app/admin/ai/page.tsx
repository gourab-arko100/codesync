import Link from 'next/link';
import {notFound} from 'next/navigation';
import {aiAdmin} from '../../../lib/ai/actions';
import {AiPolicyPanel} from './policy';

export const metadata={title:'AI administration'};
export default async function Page(){
  const result=await aiAdmin();
  if(!result.data)notFound();
  const {rows,daily,policy,usage}=result.data;
  return <main className="dashboard overview"><Link href="/admin?area=overview">Platform administration</Link><h1>AI usage</h1>
    <p>Gemini credential and model {usage.configured?'configured':'unconfigured'} · Effective access {usage.enabled?'enabled':'disabled'}</p>
    <p className="muted">Token counts use provider-reported fields when available. Usage is not a billing estimate.</p>
    <div className="work-details-grid"><section><h2>Use by feature and outcome</h2>
      {rows.length?<ul className="plain-list">{rows.map(row=><li key={row.feature+row.status}>{row.feature} · {row.status}<span>{row.count} requests · {row.input??'—'} input tokens · {row.output??'—'} output tokens</span></li>)}</ul>:<p>No requests recorded.</p>}
    </section><section><h2>Recent UTC days</h2><ul className="plain-list">{daily.map(row=><li key={row.day}><time>{row.day}</time><span>{row.count} attempts</span></li>)}</ul></section></div>
    <AiPolicyPanel initial={{enabled:policy?.enabled!==false,daily:usage.daily,monthly:usage.monthly,globalDaily:usage.globalDaily}}/>
  </main>;
}

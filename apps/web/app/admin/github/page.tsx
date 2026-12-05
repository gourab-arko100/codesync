import Link from 'next/link';
import {notFound} from 'next/navigation';
import {count,eq} from 'drizzle-orm';
import {database,githubAccounts,githubLinks,githubOperations,githubWebhookDeliveries,platformActor} from '@codesync/db';
import {session} from '../../../lib/session';
import {GithubPolicyForm} from './policy';
import {githubPolicyEnabled} from '../../../lib/github/policy';
import {config} from '../../../lib/github/auth';

export const metadata={title:'GitHub integration administration'};
export default async function GitHubAdministration(){
  const user=await session();
  if(!user)notFound();
  const data=await database().transaction(async tx=>{
    await platformActor(tx,user.id,'administrator');
    const [[linked],[accounts],[confirmed],operations,[deliveries]]=await Promise.all([
      tx.select({total:count()}).from(githubLinks),tx.select({total:count()}).from(githubAccounts),
      tx.select({total:count()}).from(githubOperations).where(eq(githubOperations.status,'pushed')),
      tx.select({status:githubOperations.status,total:count()}).from(githubOperations).groupBy(githubOperations.status),
      tx.select({total:count()}).from(githubWebhookDeliveries),
    ]);
    return {enabled:await githubPolicyEnabled(tx),linked:linked.total,accounts:accounts.total,confirmed:confirmed.total,operations,deliveries:deliveries.total};
  }).catch(()=>null);
  if(!data)notFound();
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href="/admin">Platform administration</Link></nav>
    <h1>GitHub integration administration</h1><p>{config()?'GitHub App configuration is present.':'GitHub is disabled or incompletely configured.'}</p>
    <dl><dt>Linked projects</dt><dd>{data.linked}</dd><dt>Connected accounts</dt><dd>{data.accounts}</dd>
      <dt>Confirmed pushes</dt><dd>{data.confirmed}</dd><dt>Recorded webhook deliveries</dt><dd>{data.deliveries}</dd></dl>
    <h2>Synchronization operations</h2><ul>{data.operations.map(item=><li key={item.status}>{item.status}: {item.total}</li>)}</ul>
    <p>{data.enabled?'Operations allowed by policy.':'Operations paused by policy.'}</p><GithubPolicyForm enabled={data.enabled}/>
    <p>Deployment operators can disable GitHub globally by setting GITHUB_ENABLED to false.</p>
  </main>;
}

import Link from 'next/link';
import {notFound} from 'next/navigation';
import {githubSettings} from '../../../lib/github/actions';
import {DisconnectAccount,RepositoryPicker} from './panel';

export const metadata={title:'GitHub integration'};
export default async function GitHubSettings({searchParams}:{searchParams:Promise<{result?:string}>}){
  const {result}=await searchParams;
  const settings=await githubSettings();
  if(!settings.data)notFound();
  const {enabled,install,account}=settings.data;
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href="/settings">Account settings</Link><Link href="/dashboard">Projects dashboard</Link></nav>
    <h1>GitHub integration</h1>
    {!enabled?<p>GitHub is disabled or its GitHub App configuration is incomplete. Your CodeSync projects remain available.</p>:<>
      {result==='error'&&<p role="alert">GitHub authorization was not completed. Start a new authorization request.</p>}
      {account&&<p>Connected as <a href={'https://github.com/'+encodeURIComponent(account.login)} rel="noreferrer">{account.login}</a></p>}
      <form method="post" action="/api/github/connect"><button>{account?'Reauthorize GitHub':'Connect GitHub'}</button></form>
      {install&&<p><a href={install} rel="noreferrer">Install or configure the GitHub App</a></p>}
      {account&&<DisconnectAccount/>}
      <RepositoryPicker connected={Boolean(account)}/>
    </>}
  </main>;
}

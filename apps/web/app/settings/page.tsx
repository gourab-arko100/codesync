import Link from 'next/link';
import {notFound} from 'next/navigation';
import {defaultEditorPreferences,editorPreferences} from '@codesync/shared';
import {session} from '../../lib/session';
import {AccountSettings} from './account';
export const metadata={title:'Account settings'};
export default async function Settings(){
  const user=await session();if(!user)notFound();
  const parsed=editorPreferences.safeParse(user.editorSettings);
  return <><nav className="dashboard dashboard-views"><Link href="/settings/github">GitHub integration</Link></nav><AccountSettings user={{name:user.name,username:user.username,biography:user.biography,github:user.github,portfolio:user.portfolio}} preferences={parsed.success?parsed.data:defaultEditorPreferences}/></>;
}

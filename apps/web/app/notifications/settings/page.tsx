import Link from 'next/link';
import {notFound} from 'next/navigation';
import {noticePreferences} from '../../../lib/platform-actions';
import {Preferences} from './preferences';
export default async function Page(){
  const result=await noticePreferences();
  if(!result.data)notFound();
  return <main className="dashboard overview"><Link href="/notifications">Notifications</Link><h1>Notification preferences</h1><Preferences initial={result.data}/></main>;
}

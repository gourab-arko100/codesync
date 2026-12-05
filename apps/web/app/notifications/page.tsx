import Link from 'next/link';
import {notFound} from 'next/navigation';
import {session} from '../../lib/session';
import {NotificationCenter} from './center';
export const metadata={title:'Notifications'};
export default async function Page(){
  if(!await session())notFound();
  return <main className="dashboard overview"><Link href="/dashboard">Projects</Link><h1>Notifications</h1><NotificationCenter/></main>;
}

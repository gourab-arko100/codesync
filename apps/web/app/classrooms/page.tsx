import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadClassrooms} from '../../lib/classrooms/actions';
import {DashboardForms} from './forms';

export const metadata={title:'Classrooms'};
export default async function Classrooms({searchParams}:{searchParams:Promise<{code?:string}>}){
  const query=await searchParams;
  const result=await loadClassrooms();
  if(!result.data)notFound();
  const {application,owned,enrolled}=result.data;
  const approved=application?.status==='approved';
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href="/dashboard">Projects dashboard</Link></nav>
    <h1>{approved?'Faculty dashboard':'My classrooms'}</h1>
    {application&&<p>Faculty application: <strong>{application.status}</strong>{application.reason&&' · '+application.reason}</p>}
    {approved&&<section><h2>Classrooms you teach</h2><p>{owned.filter(room=>!room.archivedAt).length} active · {owned.filter(room=>room.archivedAt).length} archived</p>
      <ul>{owned.map(room=><li key={room.id}><Link href={'/classrooms/'+room.id}>{room.name}</Link>{room.archivedAt?' · Archived':''}</li>)}</ul></section>}
    <section><h2>Classrooms you belong to</h2>{enrolled.length?<ul>{enrolled.map(room=><li key={room.id}><Link href={'/classrooms/'+room.id}>{room.name}</Link>{room.archivedAt?' · Archived':''}</li>)}</ul>:<p>No active enrollments.</p>}</section>
    <DashboardForms approved={approved} canApply={!application||['revoked','rejected'].includes(application.status)} code={(query.code??'').slice(0,32)}/>
  </main>;
}

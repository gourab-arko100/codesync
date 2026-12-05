import Link from 'next/link';
import {notFound} from 'next/navigation';
import {loadFacultyQueue} from '../../../lib/classrooms/actions';
import {FacultyDecision,QuarantineForm} from '../../classrooms/forms';

export const metadata={title:'Faculty approval'};
export default async function FacultyQueue(){
  const result=await loadFacultyQueue();
  if(!result.data)notFound();
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href="/admin">Platform administration</Link></nav>
    <h1>Faculty approval</h1><p>Review optional application details before granting classroom creation privileges.</p>
    {!result.data.applications.length&&<p>No applications.</p>}
    {result.data.applications.map(({application,name})=><section key={application.user}><h2>{name}</h2><p>{application.status}</p>
      <dl>{Object.entries(application.profile).filter(([,value])=>value).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      {application.reason&&<p>Decision reason: {application.reason}</p>}
      {['pending','approved'].includes(application.status)&&<FacultyDecision user={application.user} status={application.status}/>}
    </section>)}
    <section><h2>Classroom metadata</h2><p>Latest {result.data.metadata.length} classrooms.</p>
      {result.data.metadata.map(room=><article key={room.id}><h3>{room.name}</h3><p>{room.quarantinedAt?'Quarantined':room.archivedAt?'Archived':'Active'}</p>
        <QuarantineForm room={room.id} quarantined={Boolean(room.quarantinedAt)}/></article>)}</section>
  </main>;
}

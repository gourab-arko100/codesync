import Link from 'next/link';
import {notFound} from 'next/navigation';
import {database,platformActor} from '@codesync/db';
import {session} from '../../../lib/session';
import {runtimes,editingOnly} from '../../../lib/execution/registry';

export const metadata={title:'Runtime capabilities'};
export default async function RuntimeAdministration(){
  const actor=await session();
  if(!actor)notFound();
  const allowed=await database().transaction(tx=>platformActor(tx,actor.id,'administrator')).catch(()=>null);
  if(!allowed)notFound();
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href="/admin">Platform administration</Link></nav>
    <h1>Runtime capabilities</h1>
    <p>Execution runs in the current browser. There is no configured remote compiler or centralized run counter.</p>
    <ul>{runtimes.map(runtime=><li key={runtime.id}>{runtime.name} · {runtime.backend} · {runtime.version}{runtime.stdin?' · standard input':''}</li>)}</ul>
    <p>Editing only: {editingOnly.map(item=>item.name).join(', ')}.</p>
    <p>Project runs use at most 40 files and 128 KiB of input source. Standard input is limited to 8 KiB. Runtime deadlines are 2, 5 or 15 seconds after startup.</p>
  </main>;
}

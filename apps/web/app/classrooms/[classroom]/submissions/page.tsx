import Link from 'next/link';
import {notFound} from 'next/navigation';
import {database} from '@codesync/db';
import {session} from '../../../../lib/session';
import {identifier} from '../../../../lib/classrooms/contracts';
import {submissionQueue} from '../../../../lib/classrooms/review-queue';
import {BulkPublication} from '../bulk';

export const metadata={title:'Classroom submission queue'};
const parse=(value:string|undefined,end=false)=>{
  if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return undefined;
  const date=new Date(value+(end?'T23:59:59.999Z':'T00:00:00Z'));
  return Number.isFinite(date.getTime())?date:undefined;
};
export default async function Queue({params,searchParams}:{params:Promise<{classroom:string}>;searchParams:Promise<Record<string,string|undefined>>}){
  const {classroom}=await params;
  const query=await searchParams;
  const user=await session();
  if(!user||!identifier.safeParse(classroom).success)notFound();
  const page=Math.min(200,Math.max(1,Number.parseInt(query.page??'1',10)||1));
  const filters={page,assignment:identifier.safeParse(query.assignment).data,search:(query.q??'').slice(0,80),state:(query.state??'').slice(0,15),
    from:parse(query.from),until:parse(query.until,true),ascending:query.order==='earliest'};
  const data=await database().transaction(tx=>submissionQueue(tx,classroom,user.id,filters)).catch(()=>null);
  if(!data)notFound();
  const date=(value:Date)=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:data.scope.room.timezone}).format(value);
  const href=(next:number)=>'?'+new URLSearchParams({page:String(next),q:filters.search,state:filters.state,order:query.order??'',assignment:filters.assignment??'',
    from:filters.from?query.from??'':'',until:filters.until?query.until??'':''});
  return <main className="dashboard overview"><nav className="dashboard-views"><Link href={'/classrooms/'+classroom}>Back to classroom</Link>
    {data.scope.instructor&&<Link href={'/classrooms/'+classroom+'/gradebook'}>Gradebook and missing submissions</Link>}</nav>
    <h1>Submission queue</h1><form className="academic-form"><fieldset>
      <label>Student or team name<input name="q" defaultValue={filters.search} maxLength={80}/></label>
      <label>Assignment<select name="assignment" defaultValue={filters.assignment??''}><option value="">All assignments</option>{data.assignments.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      <label>Status<select name="state" defaultValue={filters.state}><option value="">All statuses</option><option value="on-time">On time</option><option value="late">Late</option>
        {data.grade&&<><option value="ungraded">Ungraded</option><option value="draft">Draft evaluation</option><option value="finalized">Finalized</option><option value="published">Published</option></>}</select></label>
      <label>From (UTC)<input name="from" type="date" defaultValue={query.from}/></label><label>Through (UTC)<input name="until" type="date" defaultValue={query.until}/></label>
      <label>Sort<select name="order" defaultValue={filters.ascending?'earliest':'recent'}><option value="recent">Latest first</option><option value="earliest">Earliest first</option></select></label><button>Filter</button>
    </fieldset></form>
    {data.rows.length===0?<p>No submissions match the filters.</p>:<ul>{data.rows.map(row=><li key={row.id}><Link href={'/classrooms/'+classroom+'/attempt/'+row.id}>{row.title} · {row.label} · Attempt {row.number}</Link>
      {' · '+date(row.createdAt)+(row.late?' · Late':' · On time')+(row.status?' · '+row.status:'')}</li>)}</ul>}
    {data.scope.instructor&&!data.scope.room.archivedAt&&<BulkPublication room={classroom} finalized={data.rows.filter(row=>row.status==='finalized')}/>}
    <nav className="dashboard-views" aria-label="Submission pages">{page>1&&<Link href={href(page-1)}>Previous page</Link>}{data.more&&page<200&&<Link href={href(page+1)}>Next page</Link>}</nav>
  </main>;
}

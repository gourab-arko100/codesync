import Link from 'next/link';
import {notFound} from 'next/navigation';
import {database} from '@codesync/db';
import {session} from '../../../../lib/session';
import {gradebook} from '../../../../lib/classrooms/gradebook';
import {identifier} from '../../../../lib/classrooms/contracts';

export const metadata={title:'Classroom gradebook'};
export default async function Gradebook({params,searchParams}:{params:Promise<{classroom:string}>;searchParams:Promise<{q?:string;assignment?:string;sort?:string;page?:string}>}){
  const {classroom}=await params;
  const query=await searchParams;
  const user=await session();
  if(!user||!identifier.safeParse(classroom).success)notFound();
  const page=Math.min(200,Math.max(1,Number.parseInt(query.page??'1',10)||1));
  const assignment=identifier.safeParse(query.assignment).data;
  const search=(query.q??'').slice(0,80);
  const sort=query.sort==='recent'||query.sort==='assignment'?query.sort:'student';
  const result=await database().transaction(tx=>gradebook(tx,classroom,user.id,{page,assignment,sort,search})).catch(()=>null);
  if(!result)notFound();
  const queryString=(next:number)=>'?'+new URLSearchParams({q:search,sort,page:String(next),...(assignment?{assignment}:{})});
  return <main className="dashboard overview">
    <nav className="dashboard-views"><Link href={'/classrooms/'+classroom}>Back to classroom</Link>
      <a href={'/api/classrooms/'+classroom+'?'+new URLSearchParams({format:'grades',q:search,sort,...(assignment?{assignment}:{})})}>Download gradebook CSV</a></nav>
    <h1>{result.scope.room.name} gradebook</h1>
    <form className="academic-form"><fieldset>
      <label>Student name<input name="q" defaultValue={search} maxLength={80}/></label>
      {assignment&&<input type="hidden" name="assignment" value={assignment}/>}
      <label>Sort<select name="sort" defaultValue={sort}><option value="student">Student</option><option value="assignment">Assignment</option><option value="recent">Recent submissions</option></select></label>
      <button>Apply</button>
    </fieldset></form>
    {assignment&&<p><Link href={'?'+new URLSearchParams({q:search,sort})}>Show all assignments</Link></p>}
    {result.rows.length===0?<p>No students or released assignments match these filters.</p>:<div className="academic-table"><table>
      <thead><tr><th>Student</th><th>Assignment</th><th>Submission</th><th>Evaluation</th><th>Published marks</th><th>Maximum</th></tr></thead>
      <tbody>{result.rows.map(row=><tr key={row.student+row.assignment}><td>{row.name}</td>
        <td><Link href={'?'+new URLSearchParams({q:search,sort,assignment:row.assignment})}>{row.title}</Link></td>
        <td>{row.attempt?<Link href={'/classrooms/'+classroom+'/attempt/'+row.attempt}>{row.late?'Late':'On time'} · Attempt {row.number}</Link>:'Missing'}</td>
        <td>{row.status??(row.attempt?'Ungraded':'—')}</td><td>{row.individual_mark??row.team_mark??'—'}</td><td>{row.maximum}</td></tr>)}</tbody>
    </table></div>}
    <nav className="dashboard-views" aria-label="Gradebook pages">{page>1&&<Link href={queryString(page-1)}>Previous page</Link>}{result.more&&page<200&&<Link href={queryString(page+1)}>Next page</Link>}</nav>
  </main>;
}

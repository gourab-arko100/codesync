import Link from 'next/link';
import {notFound} from 'next/navigation';
import {session} from '../../../lib/session';
import {loadClassroom} from '../../../lib/classrooms/actions';
import {RoomContent} from './room';

export const metadata={title:'Classroom'};
export default async function Classroom({params,searchParams}:{params:Promise<{classroom:string}>;searchParams:Promise<{page?:string}>}){
  const {classroom}=await params;
  const {page:requested}=await searchParams;
  const page=Math.min(200,Math.max(1,Number.parseInt(requested??'1',10)||1));
  const [result,actor]=await Promise.all([loadClassroom(classroom,page),session()]);
  if(!result.data||!actor)notFound();
  return <main className="dashboard overview">
    <nav className="dashboard-views"><Link href="/classrooms">Classroom dashboard</Link></nav>
    <h1>{result.data.scope.room.name}</h1><RoomContent data={result.data} user={actor.id} page={page}/>
  </main>;
}

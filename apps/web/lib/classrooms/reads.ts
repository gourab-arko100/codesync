import {and,asc,desc,eq,gt,inArray,isNull,or,sql} from 'drizzle-orm';
import {assignmentLinks,assignmentTeamInvites,assignmentTeamMembers,assignmentTeams,classroomAnnouncements,classroomAssignments,classroomAttempts,
  classroomEvaluations,classroomInvites,classroomMembers,classroomRubrics,classrooms,facultyApplications,platformActor,projects,submissions,users,type Transaction} from '@codesync/db';
import {classroomScope,permitted,studentAssignment} from './access';

export async function dashboardData(tx:Transaction,user:string){
  await platformActor(tx,user);
  const [application]=await tx.select().from(facultyApplications).where(eq(facultyApplications.user,user));
  const owned=application?.status==='approved'?await tx.select().from(classrooms).where(eq(classrooms.owner,user)).orderBy(desc(classrooms.createdAt)):[];
  const enrolled=await tx.select({id:classrooms.id,name:classrooms.name,archivedAt:classrooms.archivedAt,status:classroomMembers.status}).from(classroomMembers)
    .innerJoin(classrooms,eq(classrooms.id,classroomMembers.classroom)).where(and(eq(classroomMembers.user,user),eq(classroomMembers.status,'active'),isNull(classrooms.quarantinedAt))).limit(150);
  return {application,owned,enrolled};
}
export async function facultyQueue(tx:Transaction,user:string){
  await platformActor(tx,user,'administrator');
  const applications=await tx.select({application:facultyApplications,name:users.name}).from(facultyApplications)
    .innerJoin(users,eq(users.id,facultyApplications.user)).orderBy(desc(facultyApplications.updatedAt)).limit(100);
  const metadata=await tx.select({id:classrooms.id,name:classrooms.name,archivedAt:classrooms.archivedAt,quarantinedAt:classrooms.quarantinedAt}).from(classrooms).orderBy(desc(classrooms.createdAt)).limit(100);
  return {applications,metadata};
}
export async function roomData(tx:Transaction,user:string,id:string,page:number){
  const scope=await classroomScope(tx,id,user);
  const now=new Date();
  const author=permitted(scope,'assignments'), reviewing=permitted(scope,'submissions')||permitted(scope,'evaluate');
  const assigned=await tx.select().from(classroomAssignments).where(eq(classroomAssignments.classroom,id)).orderBy(desc(classroomAssignments.createdAt)).limit(40);
  const assignments=author||reviewing?assigned:scope.student?assigned.filter(row=>studentAssignment(row,now)):[];
  const assignmentIds=assignments.map(row=>row.id);
  const roster=permitted(scope,'members')||permitted(scope,'enrollment')?await tx.select({id:users.id,name:users.name,status:classroomMembers.status,role:classroomMembers.role,permissions:classroomMembers.permissions})
    .from(classroomMembers).innerJoin(users,eq(classroomMembers.user,users.id)).where(eq(classroomMembers.classroom,id)).orderBy(asc(users.name),asc(users.id)).limit(30).offset((page-1)*30):[];
  const invites=permitted(scope,'enrollment')?await tx.select({id:classroomInvites.id,expires:classroomInvites.expires,revokedAt:classroomInvites.revokedAt})
    .from(classroomInvites).where(eq(classroomInvites.classroom,id)).orderBy(desc(classroomInvites.createdAt)).limit(25):[];
  const rubrics=scope.instructor?await tx.select().from(classroomRubrics).where(eq(classroomRubrics.classroom,id)).orderBy(desc(classroomRubrics.createdAt)).limit(60):[];
  const teams=assignmentIds.length?await tx.select({team:assignmentTeams,member:assignmentTeamMembers.user})
    .from(assignmentTeams).leftJoin(assignmentTeamMembers,and(eq(assignmentTeamMembers.team,assignmentTeams.id),eq(assignmentTeamMembers.user,user)))
    .where(inArray(assignmentTeams.assignment,assignmentIds)).orderBy(asc(assignmentTeams.name)).limit(300):[];

  const myTeams=teams.filter(row=>row.member===user).map(row=>row.team.id);
  const eligible=scope.student&&assignments.some(row=>row.mode==='team'&&row.status==='published')?await tx.select({id:users.id,name:users.name}).from(classroomMembers)
    .innerJoin(users,and(eq(users.id,classroomMembers.user),isNull(users.disabledAt)))
    .where(and(eq(classroomMembers.classroom,id),eq(classroomMembers.role,'student'),eq(classroomMembers.status,'active'))).orderBy(users.name).limit(150):[];
  const teamRosters=(scope.instructor?teams.map(row=>row.team.id):myTeams).length?await tx.select({team:assignmentTeamMembers.team,id:users.id,name:users.name})
    .from(assignmentTeamMembers).innerJoin(users,eq(users.id,assignmentTeamMembers.user))
    .innerJoin(classroomMembers,and(eq(classroomMembers.classroom,id),eq(classroomMembers.user,users.id),eq(classroomMembers.status,'active')))
    .where(inArray(assignmentTeamMembers.team,scope.instructor?teams.map(row=>row.team.id):myTeams)).orderBy(users.name).limit(1200):[];
  const teamInvites=scope.student&&assignmentIds.length?await tx.select({id:assignmentTeamInvites.id,assignment:assignmentTeamInvites.assignment,team:assignmentTeams.name})
    .from(assignmentTeamInvites).innerJoin(assignmentTeams,and(eq(assignmentTeams.id,assignmentTeamInvites.team),eq(assignmentTeams.assignment,assignmentTeamInvites.assignment)))
    .where(and(eq(assignmentTeamInvites.recipient,user),eq(assignmentTeamInvites.status,'pending'),gt(assignmentTeamInvites.expires,now),inArray(assignmentTeamInvites.assignment,assignmentIds))).limit(80):[];
  const links=assignmentIds.length?await tx.select({assignment:assignmentLinks.assignment,subject:assignmentLinks.subject,project:assignmentLinks.project,status:projects.status,name:projects.name,
      done:sql<number>`(select count(*)::int from tasks t where t.project=${projects.id} and t.status='done' and t.deleted_at is null and t.archived_at is null)`,
      tasks:sql<number>`(select count(*)::int from tasks t where t.project=${projects.id} and t.deleted_at is null and t.archived_at is null)`,
      signals:sql<number>`(select count(*)::int from editing_signals s where s.project=${projects.id})`,
      contributions:sql<number>`(select count(*)::int from manual_contributions c where c.project=${projects.id})`,
      reviews:sql<number>`(select count(*)::int from code_reviews r where r.project=${projects.id} and r.status<>'draft')`,
      milestones:sql<number>`(select count(*)::int from project_snapshots s where s.project=${projects.id})`})
    .from(assignmentLinks).innerJoin(projects,and(eq(projects.id,assignmentLinks.project),isNull(projects.quarantinedAt)))
    .innerJoin(sql`classroom_assignments linked_assignment`,sql`linked_assignment.id=${assignmentLinks.assignment}`)
    .where(and(inArray(assignmentLinks.assignment,assignmentIds),

      sql`exists(select 1 from members project_owner where project_owner.project=${projects.id} and project_owner.role='owner' and (
        (linked_assignment.mode='individual' and project_owner."user"=${assignmentLinks.subject}) or
        (linked_assignment.mode='team' and exists(select 1 from assignment_teams team where team.assignment=${assignmentLinks.assignment}
          and team.id::text=${assignmentLinks.subject} and team.leader=project_owner."user"))
      ))`,
      scope.instructor?undefined:
      or(eq(assignmentLinks.subject,user),...teams.filter(row=>row.member===user).map(row=>eq(assignmentLinks.subject,row.team.id))))).limit(200):[];
  const myProjects=scope.student?await tx.execute<{id:string;name:string}>(sql`select p.id,p.name from projects p join members m on m.project=p.id where m."user"=${user} and m.role='owner' and p.archived_at is null and p.quarantined_at is null order by p.name limit 25`).then(r=>r.rows):[];
  const projectIds=links.flatMap(row=>row.project?[row.project]:[]);
  const packages=scope.student&&projectIds.length?await tx.select({id:submissions.id,project:submissions.project,title:submissions.title,status:submissions.status}).from(submissions)
    .where(and(inArray(submissions.project,projectIds),eq(submissions.creator,user),inArray(submissions.status,['prepared','generated']))).limit(100):[];
  const attempts=assignmentIds.length&&(reviewing||scope.student)?await tx.select({id:classroomAttempts.id,assignment:classroomAttempts.assignment,
      title:classroomAttempts.title,label:classroomAttempts.label,number:classroomAttempts.number,late:classroomAttempts.late,date:classroomAttempts.createdAt,
      status:classroomEvaluations.status,total:classroomEvaluations.total})
    .from(classroomAttempts).leftJoin(classroomEvaluations,and(eq(classroomEvaluations.attempt,classroomAttempts.id),permitted(scope,'evaluate')?undefined:scope.student?inArray(classroomEvaluations.status,['published','revised']):sql`false`))
    .where(and(inArray(classroomAttempts.assignment,assignmentIds),reviewing?undefined:sql`${classroomAttempts.roster} ? ${user}`))
    .orderBy(desc(classroomAttempts.createdAt),desc(classroomAttempts.id)).limit(30).offset((page-1)*30):[];
  const announcements=await tx.select().from(classroomAnnouncements).where(and(eq(classroomAnnouncements.classroom,id),
    permitted(scope,'announcements')?undefined:sql`${classroomAnnouncements.archivedAt} is null and ${classroomAnnouncements.publishAt}<=${now} and (${classroomAnnouncements.expires} is null or ${classroomAnnouncements.expires}>${now})`))
    .orderBy(desc(classroomAnnouncements.publishAt)).limit(40);
  const [statistics]=scope.instructor?await tx.execute<{enrolled:number;attempts:number;late:number;pending:number;published:number;average:number|null}>(sql`
    select (select count(*)::int from classroom_members where classroom=${id} and role='student' and status='active') enrolled,
    count(a.id)::int attempts,count(a.id) filter(where a.late)::int late,count(a.id) filter(where e.attempt is null or e.status in ('draft','finalized'))::int pending,
    count(e.attempt) filter(where e.status in ('published','revised'))::int published, round(avg(e.total) filter(where e.status in ('published','revised')),1)::float average
    from classroom_assignments s left join classroom_attempts a on a.assignment=s.id left join classroom_evaluations e on e.attempt=a.id where s.classroom=${id}
  `).then(r=>r.rows):[];

  const trends=scope.instructor?await tx.execute<{id:string;title:string;expected:number;received:number;late:number;evaluated:number}>(sql`
    select a.id,a.title,count(m."user")::int expected,count(attempt.id)::int received,
      count(attempt.id) filter(where attempt.late)::int late,count(e.attempt) filter(where e.status in ('published','revised'))::int evaluated
    from classroom_assignments a left join classroom_members m on m.classroom=a.classroom and m.role='student' and m.status='active'
    left join lateral (select x.id,x.late from classroom_attempts x where x.assignment=a.id and x.roster ? m."user"
      order by x.created_at desc,x.id desc limit 1) attempt on true
    left join classroom_evaluations e on e.attempt=attempt.id
    where a.classroom=${id} and a.status in ('published','closed','archived') and
      (a.policy->>'publishAt' is null or (a.policy->>'publishAt')::timestamptz<=${now})
    group by a.id,a.title,a.created_at order by a.created_at desc limit 40
  `).then(r=>r.rows):[];
  const distribution=scope.instructor?await tx.execute<{band:number;total:number}>(sql`
    select least(4,floor(5.0*e.total/greatest(1,(select sum((item->>'max')::int) from jsonb_array_elements(a.rubric) item))))::int band,count(*)::int total
    from classroom_evaluations e join classroom_attempts a on a.id=e.attempt join classroom_assignments s on s.id=a.assignment
    where s.classroom=${id} and e.status in ('published','revised') group by band order by band
  `).then(r=>r.rows):[];
  return {scope,assignments,roster,invites,rubrics,teams:scope.instructor?teams:teams.filter(row=>row.member===user),teamRosters,teamInvites,eligible,links,myProjects,packages,attempts,announcements,statistics,trends,distribution};
}

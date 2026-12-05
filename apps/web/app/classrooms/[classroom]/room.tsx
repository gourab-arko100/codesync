'use client';

import Link from 'next/link';
import {useRef} from 'react';
import {runtimes} from '../../../lib/execution/registry';
import type {loadClassroom} from '../../../lib/classrooms/actions';
import {permissions} from '../../../lib/classrooms/contracts';
import {AcademicForm,ClassroomForm,Field,iso,number,optional,value} from '../forms';

type Data=NonNullable<Awaited<ReturnType<typeof loadClassroom>>['data']>;
type Assignment=Data['assignments'][number];
const caps=['requireReadme','requireAcademic','requireSnapshot','requireReport','requireDocs','latestOnly','allowIndividualAdjustments'] as const;
const descriptions=['Require README','Require institution and course metadata','Require a selected saved snapshot','Require a generated report','Require registered documentation','Evaluate the latest attempt','Allow individual team grade adjustments'];
function AssignmentForm({room,rubrics,assignment}:{room:string;rubrics:Data['rubrics'];assignment?:Assignment}){
  const policy=assignment?.policy;
  const text=(key:string,fallback='')=>String(policy?.[key]??fallback);
  const date=(key:string)=>text(key).replace('.000Z','Z');
  return <AcademicForm label={assignment?'Save assignment policy':'Create draft'} build={form=>({op:'assignment',room,id:assignment?.id,input:{
    title:value(form,'title'),instructions:value(form,'instructions'),mode:value(form,'mode'),policy:{
      opens:iso(form,'opens'),deadline:iso(form,'deadline'),publishAt:iso(form,'publishAt'),grace:number(form,'grace'),attempts:number(form,'attempts'),
      minTeam:number(form,'minTeam'),maxTeam:number(form,'maxTeam'),maxMarks:number(form,'maxMarks'),rubric:optional(form,'rubric'),
      objectives:value(form,'objectives'),recommendedRuntime:optional(form,'recommendedRuntime'),maxEntryKiB:number(form,'maxEntryKiB'),allowedExtensions:value(form,'allowedExtensions').split(/[, ]+/).filter(Boolean),template:value(form,'template'),...Object.fromEntries(caps.map(key=>[key,form.has(key)])),
    },
  }})}>
    <Field name="title" label="Assignment title" defaultValue={assignment?.title} required/>
    <label>Instructions<textarea name="instructions" required maxLength={12000} defaultValue={assignment?.instructions}/></label>
    <label>Learning objectives<textarea name="objectives" maxLength={2000} defaultValue={text('objectives')}/></label>
    <label>Recommended runtime<select name="recommendedRuntime" defaultValue={text('recommendedRuntime')}><option value="">Any supported runtime</option>{runtimes.map(runtime=><option key={runtime.id} value={runtime.id}>{runtime.name}</option>)}</select></label>
    <label>Mode<select name="mode" defaultValue={assignment?.mode??'individual'}><option value="individual">Individual</option><option value="team">Team</option></select></label>
    <p>Enter timestamps with a UTC offset, for example 2026-12-15T17:00:00+06:00.</p>
    <Field name="publishAt" label="Scheduled release (optional)" defaultValue={date('publishAt')}/>
    <Field name="opens" label="Opens" defaultValue={date('opens')} required/>
    <Field name="deadline" label="Deadline" defaultValue={date('deadline')} required/>
    {[['grace','Grace period in minutes','0'],['attempts','Maximum attempts','1'],['minTeam','Minimum team size','2'],
      ['maxTeam','Maximum team size','4'],['maxMarks','Maximum marks','100'],['maxEntryKiB','Maximum KiB per submitted file','3072']].map(([name,label,initial])=><Field key={name} name={name} type="number" label={label} defaultValue={text(name,initial)} required/>)}
    <Field name="allowedExtensions" label="Allowed extensions, comma separated (blank for any)" defaultValue={Array.isArray(policy?.allowedExtensions)?policy.allowedExtensions.join(', '):''} maxLength={480}/>
    <label>Rubric version<select name="rubric" defaultValue={text('rubric')}><option value="">Overall marks only</option>{rubrics.map(r=><option key={r.id} value={r.id}>{r.name} v{r.version}</option>)}</select></label>
    <label>Starter project<select name="template" defaultValue={text('template','blank')}><option value="blank">README starter</option><option value="web">Web project outline</option><option value="research">Research outline</option></select></label>
    {caps.map((key,i)=><label key={key}><input type="checkbox" name={key} defaultChecked={Boolean(policy?.[key])}/> {descriptions[i]}</label>)}
  </AcademicForm>;
}
export function RoomContent({data,page,user}:{data:Data;page:number;user:string}){
  const {scope,assignments,roster,invites,rubrics,teams,teamRosters,teamInvites,eligible,links,myProjects,packages,attempts,announcements,statistics,trends,distribution}=data;
  const {room,instructor,student}=scope;
  const writable=!room.archivedAt;
  const can=(permission:string)=>instructor||scope.assistant&&scope.permissions.includes(permission);
  const local=(date:Date|string)=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:room.timezone}).format(new Date(date));
  const cmd=(op:string,fields:Record<string,unknown>={})=>({op,room:room.id,...fields});
  return <>
    <p>{room.profile.courseCode} {room.profile.courseTitle} · {room.timezone}{room.archivedAt?' · Archived':''}</p>
    {room.profile.description&&<p>{room.profile.description}</p>}
    {statistics&&<section><h2>Classroom activity</h2><p>{statistics.enrolled} active students · {statistics.attempts} attempts · {statistics.late} late · {statistics.pending} awaiting publication · {statistics.published} published</p>
      {statistics.average!==null&&<p>Mean published marks per attempt: {statistics.average}. Assignments may use different maximum marks.</p>}

      {trends.length>0&&<div className="academic-table"><table><caption>Assignment progress by active student</caption><thead>
        <tr><th>Assignment</th><th>Received</th><th>On time</th><th>Late</th><th>Missing</th><th>Published</th></tr></thead>
        <tbody>{trends.map(row=><tr key={row.id}><td>{row.title}</td><td>{row.received}/{row.expected}</td><td>{row.received-row.late}</td><td>{row.late}</td><td>{row.expected-row.received}</td><td>{row.evaluated}</td></tr>)}</tbody></table></div>}
      {distribution.length>0&&<p>Published attempt marks by percentage band: {distribution.map(row=>(row.band*20)+'% to '+(row.band===4?'100%':'under '+((row.band+1)*20)+'%')+' ('+row.total+')').join(' · ')}</p>}
      <nav className="dashboard-views"><Link href={'/classrooms/'+room.id+'/gradebook'}>Gradebook</Link><a href={'/api/classrooms/'+room.id+'?format=roster'}>Roster CSV</a><a href={'/api/classrooms/'+room.id+'?format=grades'}>Gradebook CSV</a></nav>
    </section>}
    {instructor&&<details><summary>Classroom settings</summary>{writable&&<ClassroomForm room={room}/>}
      <AcademicForm label={writable?'Archive classroom':'Restore classroom'} confirm={writable?'Archive this classroom and preserve its records?':undefined} build={()=>cmd(writable?'archive':'restore')}/>
      <AcademicForm label="Transfer classroom ownership" confirm="Transfer instructor control while retaining classroom records?" build={form=>cmd('handoff',{recipient:value(form,'recipient'),reason:value(form,'reason')})}>
        <label>Approved faculty assistant<select name="recipient" required><option value="">Choose…</option>{roster.filter(row=>row.role==='assistant'&&row.status==='active').map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Reason<input name="reason" maxLength={1200} required/></label></AcademicForm>
      <AcademicForm label="Duplicate configuration" build={()=>cmd('duplicate')}/>
      {!writable&&<AcademicForm label="Delete empty classroom" confirm="Permanently delete this classroom only if it has no academic records?" build={()=>cmd('delete-empty')}/>}
    </details>}
    {student&&writable&&<AcademicForm label="Withdraw enrollment" confirm="Withdraw from this classroom? Access to its academic records will end." build={()=>cmd('enrollment',{user,change:'withdraw'})}/>}
    {(can('members')||can('enrollment'))&&<section><h2>Enrollment</h2>
      {writable&&can('enrollment')&&<AcademicForm label="Create seven-day enrollment code" reveal build={form=>cmd('invite',{recipient:optional(form,'recipient')})}>
        <Field name="recipient" label="Optional CodeSync account ID"/>
      </AcademicForm>}
      {writable&&can('enrollment')&&invites.filter(invite=>!invite.revokedAt&&invite.expires>new Date()).map(invite=><AcademicForm key={invite.id} label={'Revoke code expiring '+local(invite.expires)} build={()=>cmd('revoke-invite',{id:invite.id})}/>)}
      {!roster.length&&<p>No enrollment records on this page.</p>}
      <ul>{roster.map(member=><li key={member.id}><strong>{member.name}</strong> · {member.role} · {member.status}
        {can('enrollment')&&writable&&['pending','active'].includes(member.status)&&<AcademicForm label={member.status==='pending'?'Approve enrollment':'Remove member'}
          confirm={member.status==='active'?'Remove classroom access and retain historical work?':undefined}
          build={()=>cmd('enrollment',{user:member.id,change:member.status==='pending'?'approve':'remove'})}/>}
        {instructor&&writable&&member.status==='active'&&<details><summary>Teaching assistant permissions</summary>
          <AcademicForm label="Save delegated permissions" build={form=>cmd('enrollment',{user:member.id,change:'assistant',permissions:form.getAll('permission')})}>
            {permissions.map(permission=><label key={permission}><input type="checkbox" name="permission" value={permission} defaultChecked={member.permissions.includes(permission)}/> {permission}</label>)}
          </AcademicForm></details>}
      </li>)}</ul>
    </section>}
    {instructor&&writable&&<section><h2>Rubrics</h2><ul>{rubrics.map(rubric=><li key={rubric.id}>{rubric.name} v{rubric.version} · {rubric.criteria.reduce((sum,item)=>sum+item.max,0)} marks</li>)}</ul>
      <details><summary>Save rubric or new version</summary><AcademicForm label="Save rubric version" build={form=>cmd('rubric',{name:value(form,'name'),base:optional(form,'base'),
        criteria:value(form,'criteria').split('\n').map(line=>{const [name,max,...guidance]=line.split('|');return {name:name.trim(),max:Number(max),guidance:guidance.join('|').trim()};})})}>
        <Field name="name" label="Rubric name" required/><label>Earlier version<select name="base"><option value="">New rubric</option>{rubrics.map(r=><option value={r.id} key={r.id}>{r.name} v{r.version}</option>)}</select></label>
        <label>One criterion per line in name | maximum marks | guidance order<textarea name="criteria" maxLength={9000} required/></label>
      </AcademicForm></details>
    </section>}
    <section><h2>Assignments</h2>
      {instructor&&writable&&<details><summary>Create assignment</summary><AssignmentForm room={room.id} rubrics={rubrics}/></details>}
      {!assignments.length&&<p>No assignments available.</p>}
      {assignments.map(assignment=>{
        const team=teams.find(row=>row.team.assignment===assignment.id&&row.member===user)?.team;
        const link=links.find(row=>row.assignment===assignment.id&&row.subject===(team?.id??user));
        const ready=packages.filter(item=>item.project===link?.project);
        return <article key={assignment.id}><h3>{assignment.title}</h3>
          <p>{assignment.mode} · {assignment.status} · {Number(assignment.policy.maxMarks)} available marks</p>
          <p>Opens {local(String(assignment.policy.opens))} · Due {local(String(assignment.policy.deadline))}</p>
          {Boolean(assignment.policy.recommendedRuntime)&&<p>Recommended runtime: {runtimes.find(runtime=>runtime.id===assignment.policy.recommendedRuntime)?.name}</p>}
          <p className="academic-prose">{assignment.instructions}</p>
          {Boolean(assignment.policy.objectives)&&<p className="academic-prose">{String(assignment.policy.objectives)}</p>}
          {instructor&&writable&&assignment.status!=='archived'&&<details><summary>Manage assignment</summary>
            <AssignmentForm room={room.id} rubrics={rubrics} assignment={assignment}/>
            <AcademicForm label="Update publication state" build={form=>cmd('assignment-state',{id:assignment.id,status:value(form,'status')})}>
              <label>Assignment status<select name="status" defaultValue={assignment.status==='draft'?'published':assignment.status}>
                <option value="published">Publish</option><option value="closed">Close</option><option value="archived">Archive</option>
              </select></label>
            </AcademicForm>
            <AcademicForm label="Grant deadline extension" build={form=>cmd('extension',{id:assignment.id,subject:value(form,'subject'),deadline:iso(form,'deadline'),reason:value(form,'reason')})}>
              <label>{assignment.mode==='team'?'Team':'Student'}<select name="subject" required><option value="">Choose…</option>
                {assignment.mode==='team'?teams.filter(row=>row.team.assignment===assignment.id).map(({team})=><option value={team.id} key={team.id}>{team.name}</option>):
                  roster.filter(member=>member.role==='student'&&member.status==='active').map(member=><option value={member.id} key={member.id}>{member.name}</option>)}
              </select></label><Field name="deadline" label="Extended deadline with UTC offset" required/><Field name="reason" label="Reason" maxLength={1200} required/>
            </AcademicForm>
            {assignment.mode==='team'&&<AcademicForm label="Update team roster" build={form=>cmd('team',{id:assignment.id,change:value(form,'change'),team:optional(form,'team'),
              student:optional(form,'student'),name:optional(form,'name')})}>
              <label>Action<select name="change"><option value="create">Create team for student</option><option value="add">Assign student</option><option value="leave">Remove student</option><option value="leader">Set leader</option></select></label>
              <Field name="name" label="Name for new team"/>
              <label>Team<select name="team"><option value="">Choose a team</option>{teams.filter(row=>row.team.assignment===assignment.id).map(({team})=><option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
              <label>Student<select name="student" required><option value="">Choose a student</option>{roster.filter(member=>member.status==='active'&&member.role==='student').map(member=><option value={member.id} key={member.id}>{member.name}</option>)}</select></label>
            </AcademicForm>}
          </details>}
          {student&&writable&&assignment.status==='published'&&<>
            <p>Linking a project lets this classroom instructor see its aggregate project progress. Submission grants access to the submitted artifact.</p>
            {assignment.mode==='team'&&(team?<p>Team: {team.name}{team.leader===user?' · You are the leader':''}</p>:
              <AcademicForm label="Create assignment team" build={form=>cmd('team',{id:assignment.id,change:'create',name:value(form,'name')})}><Field name="name" label="Team name" required/></AcademicForm>)}

            {team&&<p>Current roster: {teamRosters.filter(item=>item.team===team.id).map(item=>item.name).join(', ')}</p>}
            {team?.leader===user&&<AcademicForm label="Invite a classmate" build={form=>cmd('team-invite',{id:assignment.id,change:'invite',target:value(form,'student')})}>
              <label>Classmate<select name="student" required><option value="">Choose a classmate</option>{eligible.filter(member=>member.id!==user).map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
            </AcademicForm>}
            {!team&&teamInvites.filter(invite=>invite.assignment===assignment.id).map(invite=><article key={invite.id}><p>Invitation to {invite.team}</p>
              <AcademicForm label="Accept team invitation" build={()=>cmd('team-invite',{id:assignment.id,change:'accept',target:invite.id})}/>
              <AcademicForm label="Decline team invitation" build={()=>cmd('team-invite',{id:assignment.id,change:'decline',target:invite.id})}/>
            </article>)}
            {team&&team.leader!==user&&<AcademicForm label="Leave team" confirm="Leave this assignment team?" build={()=>cmd('team',{id:assignment.id,change:'leave'})}/>}
            {(assignment.mode==='individual'||team?.leader===user)&&<AcademicForm label="Create or link project" build={form=>cmd('link',{id:assignment.id,project:optional(form,'project')})}>
              <label>Project<select name="project" defaultValue={link?.project??''}><option value="">Create from assignment starter</option>
                {myProjects.map(project=><option value={project.id} key={project.id}>{project.name}</option>)}</select></label>
            </AcademicForm>}
            {link?.project&&<p><Link href={'/projects/'+link.project+'/academic?tab=submission'}>Prepare and validate project package</Link></p>}
            {ready.length>0&&(assignment.mode==='individual'||team?.leader===user)&&<SubmitForm room={room.id} assignment={assignment.id} ready={ready}/>}
          </>}
        </article>;
      })}
    </section>
    {instructor&&<section><h2>Linked project progress</h2>{!links.length&&<p>No projects linked.</p>}
      {links.map(link=><p key={link.assignment+link.subject}>{link.name} · {link.status} · {link.done}/{link.tasks} tasks complete · {link.signals} approximate editing signals · {link.contributions} self-reported entries · {link.reviews} reviews · {link.milestones} saved checkpoints</p>)}</section>}
    <section><h2>{instructor?'Submissions and grades':'Submission history'}</h2>
      {(can('submissions')||can('evaluate'))&&<Link href={'/classrooms/'+room.id+'/submissions'}>Open submission queue</Link>}
      {!attempts.length&&<p>No submission attempts on this page.</p>}
      {attempts.map(attempt=><p key={attempt.id}><Link href={'/classrooms/'+room.id+'/attempt/'+attempt.id}>{attempt.title} · {attempt.label} · Attempt {attempt.number}</Link>
        {' · '+local(attempt.date)+(attempt.late?' · Late':'')}{attempt.status?' · '+attempt.status:''}{attempt.total!==null&&['published','revised'].includes(attempt.status??'')?' · '+attempt.total+' marks':''}</p>)}
      {(page>1||roster.length===30||attempts.length===30)&&<nav className="dashboard-views" aria-label="Classroom pagination">{page>1&&<Link href={'?page='+(page-1)}>Previous page</Link>}
        {(roster.length===30||attempts.length===30)&&page<200&&<Link href={'?page='+(page+1)}>Next page</Link>}</nav>}
    </section>
    <section><h2>Announcements</h2>
      {writable&&can('announcements')&&<AnnouncementForm room={room.id}/>}
      {!announcements.length&&<p>No classroom announcements.</p>}
      {announcements.map(announcement=><article key={announcement.id}><h3>{announcement.title}</h3><p className="academic-prose">{announcement.body}</p>
        <p>{local(announcement.publishAt)}{announcement.archivedAt?' · Archived':announcement.publishAt>new Date()?' · Scheduled':''}</p>
        {writable&&can('announcements')&&!announcement.archivedAt&&<><details><summary>Edit announcement</summary><AnnouncementForm room={room.id} entry={announcement}/></details>
          <AcademicForm label="Archive announcement" build={()=>cmd('archive-announcement',{id:announcement.id})}/></>}
      </article>)}
    </section>
  </>;
}
function SubmitForm({room,assignment,ready}:{room:string;assignment:string;ready:Data['packages']}){
  const key=useRef<string|null>(null);
  return <AcademicForm onSuccess={()=>{key.current=null;}} label="Submit to this classroom" confirm="Submit this package for classroom evaluation? The submitted attempt is preserved."
    build={data=>({op:'submit',room,id:assignment,package:value(data,'package'),request:key.current??=crypto.randomUUID()})}>
    <label>Validated package<select name="package" required>{ready.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
  </AcademicForm>;
}
function AnnouncementForm({room,entry}:{room:string;entry?:Data['announcements'][number]}){
  return <AcademicForm label={entry?'Save announcement':'Publish or schedule announcement'} build={form=>({op:'announcement',room,id:entry?.id,title:value(form,'title'),
    body:value(form,'body'),publish:iso(form,'publish')??new Date().toISOString(),expires:iso(form,'expires')})}>
    <Field name="title" label="Announcement title" defaultValue={entry?.title} required/>
    <label>Message<textarea name="body" required maxLength={6000} defaultValue={entry?.body}/></label>
    <Field name="publish" label="Publish at with UTC offset (blank for now)" defaultValue={entry?.publishAt.toISOString()}/>
    <Field name="expires" label="Expires at with UTC offset" defaultValue={entry?.expires?.toISOString()}/>
  </AcademicForm>;
}

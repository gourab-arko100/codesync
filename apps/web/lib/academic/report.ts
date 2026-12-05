import {and,eq,isNull,sql} from 'drizzle-orm';
import {academicMembers,academicProjects,documentation,files,PlatformError,projectScope,type Transaction} from '@codesync/db';
import {stateText} from '../collab-work/anchors';
import {redact} from '../ai/redaction';
import type {ReportData,ReportInput} from './contracts';

const clean=(value:unknown)=>redact(String(value??'')).slice(0,6000);
const rows=(values:unknown[][])=>values.map(row=>row.map(clean));
const day=(value:unknown)=>value?new Date(String(value)).toISOString().slice(0,10):'';
export async function makeReport(tx:Transaction,project:string,user:string,input:ReportInput,now=new Date()):Promise<ReportData>{
  const scope=await projectScope(tx,project,user,'read');
  const group:ReportData['groups']=[];
  const [academic]=await tx.select({profile:academicProjects.profile}).from(academicProjects).where(eq(academicProjects.project,project));
  const eligible=(await tx.execute<{id:string;name:string;role:string}>(sql`
    select u.id,u.name,m.role from members m join users u on u.id=m."user"
    where m.project=${project} and u.disabled_at is null order by u.name,u.id
  `)).rows;
  if(input.contributors.some(id=>!eligible.some(member=>member.id===id)))throw new PlatformError('Choose current project contributors.',404);
  const people=input.contributors.length?eligible.filter(member=>input.contributors.includes(member.id)):eligible;
  const ids=people.map(person=>person.id);
  const selected=input.contributors.length>0;
  const from=input.from??null,to=input.to??null;
  const period=(input.from??'All earlier dates')+' through '+(input.to??'generation date')+' (UTC)';
  const has=(section:string)=>input.sections.some(item=>item===section);
  const date=(column:ReturnType<typeof sql.raw>)=>sql`(${from}::date is null or ${column}>=${from}::date at time zone 'UTC') and (${to}::date is null or ${column}<(${to}::date+1) at time zone 'UTC')`;
  const peopleFilter=(column:ReturnType<typeof sql.raw>)=>selected&&ids.length?sql`${column} in (${sql.join(ids.map(id=>sql`${id}`),sql`, `)})`:sql`true`;
  group.push({title:'Project profile',columns:['Field','Value'],rows:rows([['Project',scope.project.name],['Status',scope.project.status],['Created',day(scope.project.createdAt)],
    ...(scope.project.deadline?[['Project deadline',scope.project.deadline]]:[]),...Object.entries(academic?.profile??{})])});
  if(has('Team')){
    const profiles=await tx.select().from(academicMembers).where(eq(academicMembers.project,project));
    group.push({title:'Team',note:'Project roles are current. Academic details are user-provided. Optional identifiers require each member’s consent.',columns:['Name','Project role','Responsibility','Academic identifier'],
      rows:rows(people.map(p=>{const own=profiles.find(x=>x.user===p.id);return [own?.profile.name||p.name,p.role,own?.profile.responsibility,input.identifiers&&own?.shareId?own.profile.studentId:''];}))});
  }
  if(has('Tasks')){
    const tasks=(await tx.execute<{title:string;status:string;priority:string;deadline:string|null;completed_at:Date|null;assigned:string;prerequisites:number;checked:number;items:number}>(sql`
      select t.title,t.status,t.priority,t.deadline,t.completed_at,
       coalesce((select string_agg(u.name,', ' order by u.name) from task_assignments a join users u on u.id=a."user" where a.task=t.id),'') assigned,
       (select count(*)::int from task_dependencies d where d.task=t.id) prerequisites,
       (select count(*)::int from task_items i where i.task=t.id and i.checked) checked,
       (select count(*)::int from task_items i where i.task=t.id) items
      from tasks t where t.project=${project} and t.deleted_at is null and t.archived_at is null
      and (${input.status??null}::text is null or t.status::text=${input.status??null})
      and (${input.priority??null}::text is null or t.priority=${input.priority??null})
      and ${date(sql.raw('coalesce(t.completed_at,t.created_at)'))}
      and (${!selected} or exists(select 1 from task_assignments a where a.task=t.id and ${peopleFilter(sql.raw('a."user"'))}))
      order by t.created_at desc,t.id limit 400
    `)).rows;
    const completed=tasks.filter(t=>t.status==='done').length;
    const overdue=tasks.filter(t=>t.deadline&&t.deadline<day(now)&&t.status!=='done').length;
    group.push({title:'Task completion',note:`${completed} of ${tasks.length} eligible tasks completed (${tasks.length?Math.round(completed*100/tasks.length):0}%). ${overdue} overdue as of ${day(now)}. Eligible tasks match the filters and exclude archive and Trash. Dates use completion, or creation if incomplete. Counts describe tasks.`,
      columns:['Task','Status','Priority / due','Assigned','Completed / checklist'],rows:rows(tasks.map(t=>[t.title,t.status,t.priority+' '+(t.deadline??''),t.assigned,[day(t.completed_at),t.checked+'/'+t.items+' checked',t.prerequisites+' dependencies'].filter(Boolean).join(' · ')])),
      bars:input.charts?['todo','doing','review','done'].map(label=>({label,value:tasks.filter(t=>t.status===label).length})):undefined});
  }
  if(has('Editing')){
    const signal=(await tx.execute<{name:string;files:number;signals:number}>(sql`
      select u.name,count(distinct e.file)::int files,count(*)::int signals from editing_signals e join users u on u.id=e.actor
      where e.project=${project} and ${date(sql.raw('e.hour'))} and ${peopleFilter(sql.raw('e.actor'))}
      group by u.id,u.name order by u.name limit 100
    `)).rows;
    group.push({title:'Approximate editing signals',note:'Distinct editor/file/UTC-hour signals from accepted updates. Reconnects can contribute signals. They measure neither time spent nor line authorship.',columns:['Contributor','Distinct files','Signals'],rows:rows(signal.map(x=>[x.name,x.files,x.signals])),bars:input.charts?signal.slice(0,20).map(x=>({label:x.name,value:x.files})):undefined});
  }
  if(has('Contributions')){
    const list=(await tx.execute<{name:string;day:string;category:string;title:string;description:string}>(sql`
      select u.name,c.day,c.category,c.title,c.description from manual_contributions c join users u on u.id=c.author
      where c.project=${project} and (${from}::date is null or c.day>=${from}::date) and (${to}::date is null or c.day<=${to}::date)
      and ${peopleFilter(sql.raw('c.author'))} order by c.day desc,c.id limit 200
    `)).rows;
    const counts=new Map<string,number>();for(const item of list)counts.set(item.category,(counts.get(item.category)??0)+1);
    group.push({title:'Self-reported contributions',note:'Most recent 200 matching entries. Authors supplied these records.',columns:['Contributor','Date','Category','Work'],rows:rows(list.map(x=>[x.name,x.day,x.category,x.title+(x.description?' — '+x.description:'')])),bars:input.charts?[...counts].map(([label,value])=>({label,value})):undefined});
  }
  if(has('Reviews')){
    const list=(await tx.execute<{title:string;name:string;status:string;revision:string;decisions:string;reviewers:string;resolved:number;unresolved:number;suggestions:number;task:string}>(sql`
      select r.title,u.name,r.status,r.revision,
      (select string_agg(d.status,', ' order by d.created_at) from review_decisions d where d.review=r.id) decisions,
      (select string_agg(v.name,', ' order by v.name) from review_assignments a join users v on v.id=a."user" where a.review=r.id) reviewers,
      (select count(*)::int from review_threads t where t.review=r.id and t.resolved_at is not null) resolved,
      (select count(*)::int from review_threads t where t.review=r.id and t.resolved_at is null) unresolved,
      (select count(*)::int from review_threads t where t.review=r.id and t.suggestion is not null) suggestions,
      (select title from tasks t where t.id=r.task and t.project=r.project and t.deleted_at is null) task
      from code_reviews r join users u on u.id=r.author where r.project=${project} and r.status<>'draft' and ${date(sql.raw('r.updated_at'))}
      and (${!selected} or ${peopleFilter(sql.raw('r.author'))} or exists(select 1 from review_decisions d where d.review=r.id and ${peopleFilter(sql.raw('d.actor'))}))
      order by r.updated_at desc,r.id limit 50
    `)).rows;
    group.push({title:'Code reviews',note:'Decisions refer to recorded source revisions.',columns:['Review / author','Reviewers','Recorded status / revision','Discussion / task'],rows:rows(list.map(x=>[x.title+' · '+x.name,x.reviewers,x.status+' · '+x.revision.slice(0,14)+' · '+(x.decisions??''),x.resolved+' resolved, '+x.unresolved+' open, '+x.suggestions+' suggestions '+(x.task??'')])),
      bars:input.charts?[...new Set(list.map(x=>x.status))].map(label=>({label,value:list.filter(x=>x.status===label).length})):undefined});
  }
  if(has('Debugging')){
    const list=(await tx.execute<{title:string;status:string;problem:string;resolution:{summary?:string;solution?:string;remaining?:string}|null}>(sql`
      select s.title,s.status,s.problem,s.resolution from debug_sessions s join debug_participants p on p.session=s.id
      where s.project=${project} and p."user"=${user} and p.joined and ${date(sql.raw('coalesce(s.resolved_at,s.created_at)'))}
      and (${!selected} or ${peopleFilter(sql.raw('s.author'))} or ${peopleFilter(sql.raw('s.resolved_by'))})
      order by s.created_at desc,s.id limit 60
    `)).rows;
    group.push({title:'Invited debugging sessions',note:'Creator-only section. Participant-reported resolutions. Execution logs and discussion bodies are excluded.',columns:['Session','Status','Problem and reported outcome'],rows:rows(list.map(x=>[x.title,x.status,[x.problem,x.resolution?.summary,x.resolution?.solution,x.resolution?.remaining].filter(Boolean).join(' · ')]))});
  }
  if(has('Milestones')){
    const snapshots=(await tx.execute<{name:string;created_at:Date;automatic:boolean}>(sql`select name,created_at,automatic from project_snapshots where project=${project} and ${date(sql.raw('created_at'))} order by created_at desc limit 30`)).rows;
    group.push({title:'Recorded milestones',columns:['Snapshot','Recorded on','Type'],rows:rows(snapshots.map(s=>[s.name,day(s.created_at),s.automatic?'Automatic':'Named']))});
  }
  if(has('Activity')){
    const list=(await tx.execute<{date:Date;name:string;kind:string;subject:string}>(sql`
      select a.created_at date,u.name,a.kind,a.subject from activity a join users u on u.id=a.actor
      where a.project=${project} and ${date(sql.raw('a.created_at'))} and ${peopleFilter(sql.raw('a.actor'))}
      and a.kind not like 'debug.%' order by a.created_at desc,a.id limit 200
    `)).rows;
    const days=new Map<string,number>();for(const item of list){const key=day(item.date);days.set(key,(days.get(key)??0)+1);}
    group.push({title:'Server-validated activity',note:'Most recent 200 matching project actions. Includes tracked documentation actions. Activity totals are not a quality measure.',columns:['UTC date','Actor','Event','Subject'],rows:rows(list.map(x=>[day(x.date),x.name,x.kind,x.subject])),bars:input.charts?[...days].slice(0,20).reverse().map(([label,value])=>({label,value})):undefined});
  }
  if(has('Documentation')){
    for(const draft of input.technical)group.push({title:clean(draft.title),note:draft.origin,paragraphs:[clean(draft.body)]});
    const ids=[...new Set(input.docs)];
    for(const id of ids){
      const [entry]=await tx.select({path:files.path,state:files.state}).from(documentation).innerJoin(files,and(eq(files.id,documentation.file),eq(files.project,project),isNull(files.deletedAt)))
        .where(and(eq(documentation.id,id),eq(documentation.project,project)));
      if(!entry)throw new PlatformError('A selected documentation entry is unavailable.',404);
      group.push({title:clean(entry.path),note:'Saved collaborative documentation',paragraphs:[clean(stateText(entry.state))]});
    }
  }
  if(input.notes)group.push({title:'Additional notes',note:'User-written',paragraphs:[clean(input.notes)]});
  group.push({title:'Interpretation',paragraphs:['Recorded actions, approximate editing signals, supplied academic information and self-reported work describe different evidence. Activity counts do not establish authorship, quality or grades.']});
  const result:ReportData={version:1,title:clean(input.title),kind:input.kind,project:clean(scope.project.name),generated:now.toISOString(),period,size:input.size,theme:input.theme,cover:input.cover,contents:input.contents,groups:group};
  if(Buffer.byteLength(JSON.stringify(result))>450000)throw new PlatformError('Report exceeds the data limit. Narrow the period or select fewer sections.',413);
  return result;
}
export function csvReport(report:ReportData){
  const cell=(value:string)=>'"'+(/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/u.test(value)?"'":'')+value.replaceAll('"','""')+'"';
  return report.groups.flatMap(group=>[[group.title],...(group.columns?[group.columns]:[]),...(group.rows??[])]).map(row=>row.map(cell).join(',')).join('\r\n');
}

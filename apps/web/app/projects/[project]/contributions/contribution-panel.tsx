'use client';

import Link from 'next/link';
import {useState} from 'react';
import {contributionCategories} from '@codesync/shared';
import {loadContributions,updateContribution} from '../../../../lib/project-work';

type Data=NonNullable<Awaited<ReturnType<typeof loadContributions>>['data']>;
type RecordRow=Data['manual'][number]['row'];
type Kind='All'|'Project actions'|'Editing signals'|'Self-reported';
type Range={actor?:string;from?:string;until?:string;page?:number};
const day=(value:Date)=>new Date(value).toISOString().slice(0,10);

export function ContributionPanel({project,initial}:{project:string;initial:Data}){
  const [data,setData]=useState(initial);
  const [range,setRange]=useState<Range>({});
  const [kind,setKind]=useState<Kind>('All');
  const [editing,setEditing]=useState<RecordRow|'new'>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const base='/projects/'+project;
  const [sort,setSort]=useState<'latest'|'oldest'>('latest');
  async function refresh(selection:Range){
    setBusy(true);setError('');
    const result=await loadContributions(project,selection);
    if(result.data){setData(result.data);setRange(selection);}
    else setError(result.error);
    setBusy(false);
  }
  async function submit(command:unknown,message:string){
    setBusy(true);setError('');setNotice('');
    const result=await updateContribution(project,command);
    if(result.error){setError(result.error);setBusy(false);return;}
    setNotice(message);setEditing(undefined);
    await refresh(range);
  }
  const counts=new Map<string,{id:string;name:string;events:number;editing:number;manual:number}>();
  function count(actor:string,name:string,category:'events'|'editing'|'manual'){
    const row=counts.get(actor)??{id:actor,name,events:0,editing:0,manual:0};
    row[category]++;counts.set(actor,row);
  }
  if(kind==='All'||kind==='Project actions')for(const {row,name} of data.events)count(row.actor,name,'events');
  if(kind==='All'||kind==='Editing signals')for(const {row,name} of data.editing)count(row.actor,name,'editing');
  if(kind==='All'||kind==='Self-reported')for(const {row,name} of data.manual)count(row.author,name,'manual');
  const ordered=[...counts.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const maximum=Math.max(1,...ordered.flatMap(row=>[row.events,row.editing,row.manual]));
  const member=data.team.find(person=>person.id===range.actor);
  const completions=data.events.filter(({row})=>row.kind==='task.complete');
  const fileCount=new Set(data.editing.map(({row})=>row.file)).size;
  const categories=Object.entries(data.manual.reduce<Record<string,number>>((result,{row})=>{
    result[row.category]=(result[row.category]??0)+1;
    return result;
  },{}));
  const edited=editing==='new'?undefined:editing;
  const entries=[
    ...((kind==='All'||kind==='Project actions')?data.events.map(({row,name})=>({key:row.id,at:day(row.createdAt),type:'event' as const,name,title:row.subject,summary:row.kind.replaceAll('.',' '),task:row.task,file:row.file,snapshot:row.snapshot,review:row.review,debugging:row.debugging,manual:undefined})):[]),
    ...((kind==='All'||kind==='Editing signals')?data.editing.map(({row,name})=>({key:[row.file,row.actor,new Date(row.hour).toISOString()].join(':'),at:day(row.hour),type:'editing' as const,name,title:row.path,summary:'Authenticated editing signal · '+new Date(row.hour).getUTCHours()+':00 UTC',task:null,file:row.file,snapshot:null,review:null,debugging:null,manual:undefined})):[]),
    ...((kind==='All'||kind==='Self-reported')?data.manual.map(({row,name})=>({key:row.id,at:row.day,type:'manual' as const,name,title:row.title,summary:'Self-reported · '+row.category+(row.minutes?' · '+row.minutes+' minutes':''),task:row.task,file:row.file,snapshot:null,review:null,debugging:null,manual:row})):[]),
  ].sort((a,b)=>sort==='latest'?b.at.localeCompare(a.at):a.at.localeCompare(b.at));
  return <>
    <p className="muted">Editing signals count distinct UTC hours per member and file with an authenticated Yjs update. Reconnection can generate updates. Signals do not measure time spent or line authorship.</p>
    <p className="muted">The summary counts entries on the current page. Each page includes up to 100 records per source.</p>
    <form className="work-controls" key={JSON.stringify(range)} onSubmit={event=>{
      event.preventDefault();const form=new FormData(event.currentTarget);
      const value=(name:string)=>String(form.get(name)??'')||undefined;
      if(value('from')&&value('until')&&value('from')!>value('until')!){setError('End date must be on or after the start date.');return;}
      void refresh({actor:value('actor'),from:value('from'),until:value('until')});
    }}>
      <label>Member <select name="actor" defaultValue={range.actor??''}><option value="">All members</option>{data.team.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
      <label>From (UTC) <input type="date" name="from" defaultValue={range.from}/></label><label>Through (UTC) <input type="date" name="until" defaultValue={range.until}/></label>
      <button disabled={busy}>Apply filters</button><button type="button" disabled={busy} onClick={()=>void refresh({})}>Reset filters</button>
    </form>
    <div className="work-controls">
      <label>Source <select value={kind} onChange={event=>setKind(event.target.value as Kind)}>{(['All','Project actions','Editing signals','Self-reported'] as const).map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Sort <select value={sort} onChange={event=>setSort(event.target.value as typeof sort)}><option value="latest">Newest day first</option><option value="oldest">Oldest day first</option></select></label>
      {data.editable&&<button type="button" onClick={()=>setEditing('new')}>Log a contribution</button>}
    </div>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    {editing&&<form className="work-form work-card" key={edited?.id??'new'} onSubmit={event=>{
      event.preventDefault();const form=new FormData(event.currentTarget);
      void submit({type:'save',record:edited?.id,fields:{
        title:form.get('title'),description:form.get('description'),category:form.get('category'),day:form.get('day'),
        minutes:form.get('minutes')?Number(form.get('minutes')):null,task:form.get('task')||null,file:form.get('file')||null,
      }},'Contribution saved.');
    }}>
      <h2>{edited?'Edit contribution':'Log a contribution'}</h2>
      <label>Title <input name="title" required maxLength={100} defaultValue={edited?.title}/></label>
      <label>Description <textarea name="description" maxLength={2500} defaultValue={edited?.description}/></label>
      <div className="work-controls"><label>Category <select name="category" defaultValue={edited?.category??'Other'}>{contributionCategories.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Date <input name="day" type="date" required defaultValue={edited?.day??day(new Date())}/></label><label>Minutes (optional) <input name="minutes" type="number" min={1} max={1440} defaultValue={edited?.minutes??''}/></label></div>
      <div className="work-controls"><label>Task <select name="task" defaultValue={edited?.task??''}><option value="">No task</option>{data.taskOptions.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label>Supporting project file <select name="file" defaultValue={edited?.file??''}><option value="">No file</option>{data.documents.map(doc=><option key={doc.id} value={doc.id}>{doc.path}</option>)}</select></label></div>
      <div className="work-controls"><button disabled={busy}>Save contribution</button><button type="button" onClick={()=>setEditing(undefined)}>Cancel</button></div>
    </form>}
    <div className="work-details-grid">
      <section><h2>{member?member.name:'Project summary'}</h2>
        {member&&<><p>Project role · {member.role}</p><h3>Assigned tasks</h3>{data.assigned.length?<ul className="plain-list">{data.assigned.map(task=><li key={task.id}><Link href={base+'/tasks?task='+task.id}>{task.title}</Link><span>{task.status}</span></li>)}</ul>:<p className="muted">No active assigned tasks.</p>}</>}
        <p>{completions.length} first completion events · {fileCount} distinct files with editing signals</p>
        {completions.length>0&&<details><summary>First task completions by day</summary><ul className="plain-list">{[...new Set(completions.map(({row})=>day(row.createdAt)))].map(date=><li key={date}><time dateTime={date}>{date}</time><span>{completions.filter(({row})=>day(row.createdAt)===date).length}</span></li>)}</ul></details>}
        {categories.length>0&&<details><summary>Self-reported work by category</summary><ul className="plain-list">{categories.map(([category,total])=><li key={category}>{category}<span>{total}</span></li>)}</ul></details>}
      </section>
      <section><h2>Activity by member</h2>{ordered.length?ordered.map(row=><div className="work-card" key={row.id}>
        <button className="work-card-title" disabled={busy} onClick={()=>void refresh({...range,actor:row.id,page:1})}>{row.name}</button>
        {([['Project actions',row.events,'events'],['Editing signals',row.editing,'editing'],['Self-reported',row.manual,'manual']] as const).filter(([label])=>kind==='All'||kind===label).map(([label,value,style])=><div className="work-metric" key={label}><span>{label} · {value}</span><meter className={style} min={0} max={maximum} value={value} aria-label={label}/></div>)}
      </div>):<p className="muted">No matching contributions yet.</p>}</section>
      <section><h2>Timeline</h2><div className="work-controls" aria-label="Contribution pages"><button disabled={busy||data.page===1} onClick={()=>void refresh({...range,page:data.page-1})}>Previous page</button><span>Page {data.page}</span><button disabled={busy||!data.hasNext} onClick={()=>void refresh({...range,page:data.page+1})}>Next page</button></div>{entries.map(item=><article className="work-card" key={item.key}>
        <strong>{item.title}</strong><p className="muted">{item.name} · <time dateTime={item.at}>{item.at}</time> · {item.summary}</p>
        {item.manual&&<p className="work-body">{item.manual.description}</p>}
        <div className="work-controls">{item.task&&<Link href={base+'/tasks?task='+item.task}>Task</Link>}{item.file&&<><Link href={'/workspace/'+project+'?file='+item.file}>File</Link><Link href={base+'/replay?file='+item.file}>Replay checkpoints</Link></>}{item.review&&<Link href={base+'/reviews?review='+item.review}>Review</Link>}{item.debugging&&<Link href={base+'/debugging?session='+item.debugging}>Debugging</Link>}{item.snapshot&&<Link href={base+'/history?snapshot='+item.snapshot}>Snapshot</Link>}
          {data.editable&&item.manual?.author===data.user&&<><button onClick={()=>setEditing(item.manual)}>Edit</button><button disabled={busy} onClick={()=>{if(window.confirm('Delete this self-reported contribution?'))void submit({type:'delete',record:item.manual?.id},'Contribution deleted.');}}>Delete</button></>}
        </div>
      </article>)}</section>
    </div>
  </>;
}

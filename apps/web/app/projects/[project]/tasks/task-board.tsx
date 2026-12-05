'use client';

import Link from 'next/link';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {columns,taskPriorities,taskViews} from '@codesync/shared';
import {loadTask,loadWork,saveTaskView,updateTask} from '../../../../lib/project-work';
import {useProjectEvents} from '../../../workspace/[project]/use-project-events';

type Board=NonNullable<Awaited<ReturnType<typeof loadWork>>['data']>;
type Row=Board['rows'][number];
type Detail=NonNullable<Awaited<ReturnType<typeof loadTask>>['data']>;
type View=typeof taskViews[number]|'Trash';
const labels={todo:'To do',doing:'In progress',review:'In review',done:'Completed'};
const utcDay=()=>new Date().toISOString().slice(0,10);

export function TaskBoard({project,initial,query,onShare,onOpenFile}:{project:string;initial:Board;onShare?:(id:string)=>void;onOpenFile?:(id:string,line?:number)=>void;query:{task?:string;file?:string;start?:string;end?:string;title?:string}}){
  const [board,setBoard]=useState(initial);
  const [view,setView]=useState<View>(initial.view);
  const [open,setOpen]=useState(query.task??'');
  const [creating,setCreating]=useState(Boolean(query.file||query.title));
  const [details,setDetails]=useState<Detail>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [find,setFind]=useState('');
  const [assignee,setAssignee]=useState('');
  const [priority,setPriority]=useState('');
  const [statusFilter,setStatusFilter]=useState('');
  const [due,setDue]=useState('');
  const [sort,setSort]=useState('position');
  const mutating=useRef(false);
  const refresh=useCallback(()=>{
    if(document.visibilityState==='visible'&&!mutating.current)void loadWork(project).then(result=>{if(result.data&&!mutating.current)setBoard(result.data);});
  },[project]);
  useProjectEvents(project,refresh);
  const [month,setMonth]=useState(utcDay().slice(0,7));
  const row=board.rows.find(task=>task.id===open);
  const base='/projects/'+project;
  const workspace='/workspace/'+project;
  useEffect(()=>{
    let live=true;
    if(open)void loadTask(project,open).then(result=>{if(live)setDetails(result.data);});
    return ()=>{live=false;};
  },[project,open,board]);
  useEffect(()=>{
    const timer=window.setInterval(refresh,15000);
    window.addEventListener('focus',refresh);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[refresh]);
  async function submit(command:unknown,show=false,optimistic?:Board){
    if(mutating.current)return false;
    mutating.current=true;
    if(optimistic)setBoard(optimistic);
    setBusy(true);setError('');
    try{
      const result=await updateTask(project,command);
      if(result.error){if(optimistic)setBoard(board);setError(result.error);return false;}
      const updated=await loadWork(project);
      if(updated.data)setBoard(updated.data);
      if(show&&result.data){setDetails(undefined);setOpen(result.data.id);setCreating(false);}
      return true;
    }catch{
      if(optimistic)setBoard(board);
      setError('Connection interrupted. Refresh the board to check the latest saved state.');
      return false;
    }finally{setBusy(false);mutating.current=false;}
  }
  const visible=board.rows.filter(task=>{
    if(view==='Trash'?!task.deletedAt:view==='Archive'?!task.archivedAt||task.deletedAt:task.deletedAt||task.archivedAt)return false;
    return (!statusFilter||task.status===statusFilter)&&(!due||(due==='overdue'?Boolean(task.deadline&&task.deadline<utcDay()&&task.status!=='done'):due==='scheduled'?Boolean(task.deadline):!task.deadline))&&(!find||[task.title,task.description,task.category,...task.labels].join(' ').toLowerCase().includes(find.toLowerCase()))
      &&(!assignee||(assignee==='unassigned'?task.assignees.length===0:task.assignees.includes(assignee)))&&(!priority||task.priority===priority)
      &&(view!=='My Tasks'||task.assignees.includes(board.user));
  });
  const writable=board.editable&&!busy;
  function move(task:string,status:Row['status'],before?:string){
    if(writable&&task!==before&&board.rows.some(row=>row.id===task))void submit({type:'move',task,status,before});
  }
  const card=(task:Row,draggable=false)=><article key={task.id} className="work-card" draggable={draggable&&writable}
    onDragStart={event=>event.dataTransfer.setData('application/x-codesync-task',task.id)}
    onDragOver={event=>{if(draggable&&writable)event.preventDefault();}}
    onDrop={event=>{event.preventDefault();event.stopPropagation();move(event.dataTransfer.getData('application/x-codesync-task'),task.status,task.id);}}>
    <button className="work-card-title" onClick={()=>{setDetails(undefined);setOpen(task.id);setCreating(false);}}>{task.title}</button>
    <p className="muted"><span className="work-priority" data-priority={task.priority}>{task.priority}</span>{task.deadline?' · '+task.deadline:''}{task.category?' · '+task.category:''}</p>
    {task.deadline&&task.deadline<utcDay()&&task.status!=='done'&&<p className="work-overdue">Overdue</p>}
    {task.blocked&&task.status!=='done'&&<p className="muted">Blocked by prerequisites</p>}
    {task.labels.length>0&&<p className="muted">{task.labels.join(' · ')}</p>}
    {(task.assignees.length>0||task.itemCount>0)&&<div className="work-assignees">{task.assignees.map(id=>{
      const person=board.team.find(member=>member.id===id);
      if(!person)return null;
      const initials=person.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()??'').join('');
      return <span className="work-avatar" key={id} aria-label={person.name} title={person.name}>{initials}</span>;
    })}{task.itemCount>0&&<span className="muted">{task.checkedCount}/{task.itemCount} checked</span>}</div>}
    {board.editable&&!task.archivedAt&&!task.deletedAt&&<details className="work-card-actions"><summary>Task actions</summary>
      <button disabled={busy} onClick={()=>void submit({type:'duplicate',task:task.id},true)}>Duplicate</button>
      <button disabled={busy} onClick={()=>void submit({type:'archive',task:task.id,enabled:true})}>Archive</button>
    </details>}
  </article>;
  function fields(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const values={title:form.get('title'),description:form.get('description'),priority:form.get('priority'),deadline:form.get('deadline')||null,category:form.get('category'),labels:String(form.get('labels')??'').split(',').map(value=>value.trim()).filter(Boolean),assignees:form.getAll('assignees')};
    const line=(value?:string)=>value&&/^\d+$/.test(value)?Number(value):undefined;
    void submit(creating?{type:'create',fields:values,reference:query.file,startLine:line(query.start),endLine:line(query.end)}:{type:'edit',task:open,fields:values},creating);
  }
  const calendarYear=Number(month.slice(0,4)),calendarMonth=Number(month.slice(5));
  const offset=new Date(Date.UTC(calendarYear,calendarMonth-1,1)).getUTCDay();
  const days=new Date(Date.UTC(calendarYear,calendarMonth,0)).getUTCDate();
  const peers=row?board.rows.filter(task=>task.status===row.status&&!task.deletedAt&&!task.archivedAt):[];
  const position=peers.findIndex(task=>task.id===open);
  return <>
    <div className="dashboard-views" aria-label="Task views">{[...taskViews,'Trash' as const].map(mode=><button type="button" aria-pressed={view===mode} key={mode} onClick={()=>{setView(mode);if(mode!=='Trash')void saveTaskView(project,mode);}}>{mode}</button>)}</div>
    <div className="work-controls">
      <label>Search <input type="search" value={find} onChange={event=>setFind(event.target.value)}/></label>
      <label>Assignee <select value={assignee} onChange={event=>setAssignee(event.target.value)}><option value="">Everyone</option><option value="unassigned">Unassigned</option>{board.team.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
      <label>Priority <select value={priority} onChange={event=>setPriority(event.target.value)}><option value="">All priorities</option>{taskPriorities.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Status <select value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}><option value="">All statuses</option>{columns.map(status=><option key={status} value={status}>{labels[status]}</option>)}</select></label>
      <label>Deadline <select value={due} onChange={event=>setDue(event.target.value)}><option value="">Any deadline</option><option value="overdue">Overdue</option><option value="scheduled">Has deadline</option><option value="unscheduled">No deadline</option></select></label>
      {view!=='Kanban'&&<label>Sort <select value={sort} onChange={event=>setSort(event.target.value)}><option value="position">Board order</option><option value="created">Newest created</option><option value="updated">Last updated</option><option value="deadline">Earliest deadline</option><option value="priority">Highest priority</option><option value="title">Title</option></select></label>}
      {board.editable&&<button disabled={busy} onClick={()=>{setCreating(true);setOpen('');setError('');}}>New task</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {view==='Kanban'?<div className="work-kanban">{columns.map(status=><section className="work-lane" key={status} onDragOver={event=>{if(writable)event.preventDefault();}} onDrop={event=>{event.preventDefault();move(event.dataTransfer.getData('application/x-codesync-task'),status);}}>
      <h2>{labels[status]}</h2>{visible.some(task=>task.status===status)?visible.filter(task=>task.status===status).map(task=>card(task,true)):<p className="muted">No tasks</p>}
    </section>)}</div>:view==='Calendar'?<>
      <label>Month <input type="month" value={month} onChange={event=>{if(event.target.value)setMonth(event.target.value);}}/></label>
      <div className="work-calendar">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><strong key={day}>{day}</strong>)}
        {Array.from({length:offset},(_,index)=><span key={'pad'+index}/>)}
        {Array.from({length:days},(_,index)=>{
          const date=month+'-'+String(index+1).padStart(2,'0');
          return <section key={date} aria-label={date}><time dateTime={date}>{index+1}</time>{visible.filter(task=>task.deadline===date).map(task=>card(task))}</section>;
        })}
      </div>
    </>:<div className="work-list">{visible.length?visible.map(task=>card(task)):<p className="muted">No tasks match this view.</p>}</div>}
    {(creating||row)&&<section className="work-detail" aria-label={creating?'New task':'Task details'}>
      <header className="work-controls"><h2>{creating?'New task':row?.title}</h2><button onClick={()=>{setOpen('');setCreating(false);setError('');}}>Close details</button></header>
      {error&&<p role="alert">{error}</p>}
      {row&&<p className="muted">{labels[row.status]} · {row.priority}{row.deadline?' · Due '+row.deadline:''}{row.firstCompletedAt?' · First completed '+new Date(row.firstCompletedAt).toLocaleDateString():''}</p>}
      {row&&<p className="muted">Created by {board.team.find(person=>person.id===row.creator)?.name??'Unavailable'} · {new Date(row.createdAt).toLocaleDateString()} · Updated {new Date(row.updatedAt).toLocaleDateString()}</p>}
      {row&&!creating&&(!writable||row.archivedAt||row.deletedAt)&&<p className="work-body">{row.description}</p>}
      {((creating&&board.editable)||(row&&board.editable&&!row.archivedAt&&!row.deletedAt))&&<form className="work-form" key={creating?'new':row?.id} onSubmit={fields}>
        <label>Title <input name="title" required maxLength={100} defaultValue={creating?(query.title??'').slice(0,100):row?.title}/></label>
        {creating&&query.file&&<p>Linked file {board.documents.find(file=>file.id===query.file)?.path}{query.start&&' · Lines '+query.start+(query.end?'–'+query.end:'')}</p>}
        <label>Description <textarea name="description" maxLength={5000} defaultValue={row?.description}/></label>
        <div className="work-controls"><label>Priority <select name="priority" defaultValue={row?.priority??'Medium'}>{taskPriorities.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Deadline <input type="date" name="deadline" defaultValue={row?.deadline??''}/></label><label>Category <input name="category" maxLength={40} defaultValue={row?.category}/></label></div>
        <label>Labels (comma-separated) <input name="labels" maxLength={208} defaultValue={row?.labels.join(', ')}/></label>
        <label>Assignees <select name="assignees" multiple defaultValue={row?.assignees}>{board.team.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <button disabled={busy}>{creating?'Create task':'Save task'}</button>
      </form>}
      {row&&<>
        <div className="work-controls">
          <Link href={base+'/tasks?task='+row.id}>Task permalink</Link>
          <Link href={'/messages?conversation='+project}>Open project chat</Link>
          {onShare&&<button onClick={()=>onShare(row.id)}>Share to project chat</button>}
          <button onClick={()=>void navigator.clipboard.writeText(location.origin+base+'/tasks?task='+row.id).catch(()=>setError('Clipboard unavailable. Open the task permalink to copy it.'))}>Copy task link</button>
          {board.editable&&(row.deletedAt?<button disabled={busy} onClick={()=>void submit({type:'restore',task:open})}>Restore task</button>:<>
            {row.archivedAt?<button disabled={busy} onClick={()=>void submit({type:'archive',task:open,enabled:false})}>Unarchive</button>:<>
              <label>Status <select disabled={busy} value={row.status} onChange={event=>move(open,event.target.value as Row['status'])}>{columns.map(status=><option key={status} value={status}>{labels[status]}</option>)}</select></label>
              <button disabled={busy||position<1} onClick={()=>move(open,row.status,peers[position-1]?.id)}>Move up</button>
              <button disabled={busy||position<0||position===peers.length-1} onClick={()=>move(open,row.status,peers[position+2]?.id)}>Move down</button>
              <button disabled={busy} onClick={()=>void submit({type:'duplicate',task:open},true)}>Duplicate</button>
              <button disabled={busy} onClick={()=>void submit({type:'archive',task:open,enabled:true})}>Archive</button>
            </>}
            <button disabled={busy} onClick={()=>void submit({type:'delete',task:open})}>Move to Trash</button>
          </>)}
        </div>
        {details&&<TaskDetails key={open} details={details} row={row} board={board} project={project} workspace={workspace} onOpenFile={onOpenFile} writable={writable&&!row.archivedAt&&!row.deletedAt} submit={submit} reload={()=>void loadWork(project).then(result=>{if(result.data)setBoard(result.data);})}/>}
      </>}
    </section>}
  </>;
}

function TaskDetails({details,row,board,project,workspace,writable,submit,reload,onOpenFile}:{onOpenFile?:(id:string,line?:number)=>void;details:Detail;row:Row;board:Board;project:string;workspace:string;writable:boolean;submit:(command:unknown)=>Promise<boolean>;reload:()=>void}){
  const [uploadError,setUploadError]=useState('');
  const [uploading,setUploading]=useState(false);
  const endpoint=(attachment?:string)=>'/api/projects/'+project+'/task-assets?task='+row.id+(attachment?'&attachment='+attachment:'');
  function sendForm(event:FormEvent<HTMLFormElement>,make:(form:FormData)=>object){
    event.preventDefault();
    const form=event.currentTarget;
    void submit({task:row.id,...make(new FormData(form))}).then(ok=>{if(ok)form.reset();});
  }
  return <div className="work-details-grid">
    <section><h3>Checklist and subtasks</h3>{details.items.map(item=><p key={item.id}><label><input disabled={!writable} type="checkbox" checked={item.checked} onChange={event=>void submit({type:'item',task:row.id,item:item.id,checked:event.target.checked})}/> {item.title} <small>({item.kind})</small></label> {writable&&<button aria-label={'Remove '+item.title} onClick={()=>void submit({type:'item',task:row.id,item:item.id,remove:true})}>Remove</button>}</p>)}
    {writable&&<form className="work-controls" onSubmit={event=>sendForm(event,form=>({type:'add-item',title:form.get('title'),kind:form.get('kind')}))}><input name="title" aria-label="Item title" required maxLength={100}/><select name="kind" aria-label="Item type"><option value="checklist">Checklist item</option><option value="subtask">Subtask</option></select><button>Add item</button></form>}</section>
    <section><h3>Prerequisites</h3>{details.dependencies.map(task=><p key={task.id}><Link href={'/projects/'+project+'/tasks?task='+task.id}>{task.title}</Link> · {task.deleted?'In Trash':labels[task.status]} {writable&&<button onClick={()=>void submit({type:'dependency',task:row.id,prerequisite:task.id,enabled:false})}>Unlink</button>}</p>)}
      {writable&&<form className="work-controls" onSubmit={event=>sendForm(event,form=>({type:'dependency',prerequisite:form.get('prerequisite'),enabled:true}))}><select name="prerequisite" aria-label="Prerequisite task" required><option value="">Choose a task</option>{board.rows.filter(item=>item.id!==row.id&&!item.deletedAt&&!details.dependencies.some(link=>link.id===item.id)).map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select><button>Add prerequisite</button></form>}</section>
    <section><h3>Code references</h3><p className="muted">Line numbers are approximate and can shift as files change.</p>{details.links.map(link=><p key={link.id}>{link.file?(onOpenFile?<button onClick={()=>onOpenFile(link.file!,link.startLine??undefined)}>{link.path}</button>:<Link href={workspace+'?file='+link.file+(link.startLine?'&line='+link.startLine:'')}>{link.path}</Link>):link.path}{link.startLine&&' · Lines '+link.startLine+(link.endLine?'–'+link.endLine:'')} {writable&&<button onClick={()=>void submit({type:'unlink-file',task:row.id,link:link.id})}>Unlink</button>}</p>)}
      {writable&&<form className="work-controls" onSubmit={event=>sendForm(event,form=>({type:'link-file',file:form.get('file'),startLine:form.get('start')?Number(form.get('start')):undefined,endLine:form.get('end')?Number(form.get('end')):undefined}))}>
        <select name="file" aria-label="Project file" required><option value="">Choose a file</option>{board.documents.map(file=><option key={file.id} value={file.id}>{file.path}</option>)}</select>
        <input aria-label="Start line" name="start" type="number" min={1} placeholder="Start line"/><input aria-label="End line" name="end" type="number" min={1} placeholder="End line"/><button>Link file</button>
      </form>}</section>
    <section><h3>Attachments</h3>{details.attachments.map(file=><p key={file.id}><a href={endpoint(file.id)}>{file.name}</a></p>)}
      {uploadError&&<p role="alert">{uploadError}</p>}
      {writable&&<form className="work-controls" onSubmit={async event=>{
        event.preventDefault();const form=event.currentTarget;
        const file=new FormData(form).get('attachment');
        if(!(file instanceof File)||!file.size)return;
        setUploading(true);setUploadError('');
        try{
          const response=await fetch(endpoint()+'&name='+encodeURIComponent(file.name),{method:'POST',body:file});
          if(!response.ok){setUploadError((await response.json()).error);return;}
          form.reset();reload();
        }catch{setUploadError('Attachment upload failed.');}finally{setUploading(false);}
      }}><input name="attachment" aria-label="Task attachment" type="file" required/><button disabled={uploading}>Upload attachment</button></form>}</section>
    <section><h3>Comments</h3>{writable&&<form className="work-form" onSubmit={event=>sendForm(event,form=>({type:'comment',body:form.get('body')}))}><textarea name="body" aria-label="Task comment" required maxLength={2000}/><button>Post comment</button></form>}
      {details.comments.map(item=><article key={item.id}><strong>{item.name}</strong> <time className="muted">{new Date(item.at).toLocaleString()}</time><p className="work-body">{item.body}</p></article>)}</section>
    <section><h3>Linked reviews</h3>{details.relatedReviews.length?<ul className="plain-list">{details.relatedReviews.map(item=><li key={item.id+':'+item.thread}><Link href={'/projects/'+project+'/reviews?review='+item.id+(item.thread?'&thread='+item.thread:'')}>{item.title}</Link></li>)}</ul>:<p className="muted">No linked reviews.</p>}</section><section><h3>Activity</h3><ul className="plain-list">{details.events.map(event=><li key={event.id}>{event.name} · {event.kind.replaceAll('.',' ')} <time>{new Date(event.at).toLocaleString()}</time></li>)}</ul></section>
  </div>;
}

'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {changeDebug,loadDebug,loadDebugSession} from '../../../../lib/collab-work/actions';
import {redact} from '../../../../lib/ai/redaction';
import {useProjectEvents} from '../../../workspace/[project]/use-project-events';

const Assistant=dynamic(()=>import('../../../ai/assistant').then(module=>module.Assistant),{ssr:false});
type Listing=NonNullable<Awaited<ReturnType<typeof loadDebug>>['data']>;
type Details=NonNullable<Awaited<ReturnType<typeof loadDebugSession>>['data']>;
export type DebugCapture={kind?:'execution';body:string;file?:string;revision:string;source:'JavaScript'|'TypeScript'|'Python'|'SQLite'|'Website preview'}|{kind:'source';body:string;file:string;line:number};
const labels={source:'Selected source',note:'Investigation note',discussion:'Discussion',diagnostic:'Diagnostic or stack trace',bookmark:'Source bookmark',fix:'Proposed fix',execution:'Browser execution'};

export function DebugPanel({project,initial,selectedSession='',capture,compact=false,liveRevision=0}:{project:string;initial?:Listing;selectedSession?:string;capture?:DebugCapture;compact?:boolean;liveRevision?:number}){
  const [listing,setListing]=useState(initial);
  const [page,setPage]=useState(1);
  const [selected,setSelected]=useState(selectedSession);
  const [session,setSession]=useState<Details>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [text,setText]=useState(capture?.body??'');
  const [ai,setAi]=useState<{id:string;text:string}>();
  const [captured,setCaptured]=useState(capture);
  const base='/projects/'+project;
  const refresh=useCallback(async()=>{
    const [list,detail]=await Promise.all([loadDebug(project,page),selected?loadDebugSession(project,selected):undefined]);
    if(list.data)setListing(list.data);else setError(list.error??'Debugging sessions unavailable.');
    if(detail?.data)setSession(detail.data);
    else if(detail?.error){setSession(undefined);setError(detail.error);}
  },[project,page,selected]);
  useProjectEvents(project,()=>void refresh(),!compact);
  useEffect(()=>{
    const timer=window.setTimeout(()=>void refresh().catch(()=>setError('Debugging sessions could not be loaded.')),0);
    return ()=>window.clearTimeout(timer);
  },[refresh,liveRevision]);
  async function submit(command:unknown){
    setError('');setNotice('');setBusy(true);
    try{
      const result=await changeDebug(project,command);
      if(result.error){setError(result.error);return;}
      if(result.data?.id&&result.data.id!==selected){setSelected(result.data.id);setSession(undefined);}
      await refresh();
      return result.data;
    }catch{setError('The debugging request failed.');}
    finally{setBusy(false);}
  }
  function form(event:FormEvent<HTMLFormElement>,make:(fields:FormData)=>object,reset=false){
    event.preventDefault();const source=event.currentTarget;
    void submit(make(new FormData(source))).then(result=>{if(result&&reset)source.reset();});
  }
  const linked=listing?.documents??[];
  const safe=redact(text);
  const detail=session?.session.id===selected?session:undefined;
  const canPost=detail?.writable&&detail.participant.joined&&detail.session.status==='open';
  return <section aria-label="Project debugging">
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!listing&&!error&&<p role="status">Loading debugging sessions…</p>}
    {compact&&<Link href={base+'/debugging'}>Open debugging dashboard</Link>}
    {captured&&<article className="work-card"><h3>{captured.kind==='source'?'Review selected source':'Review captured browser output'}</h3><p>{captured.kind==='source'?'Editor selection · Starting line '+captured.line:captured.source+' · Source digest '+captured.revision.slice(0,16)}</p>
      <pre className="work-version">{safe}</pre><p className="muted">Choose a joined session, review the content, and explicitly share below. Other participants receive text only.</p>
      <button onClick={()=>{setCaptured(undefined);setText('');}}>Discard capture</button>
    </article>}
    {listing?.writable&&<details className="work-card"><summary>New debugging session</summary>
      <form className="work-form" onSubmit={event=>form(event,fields=>({type:'create',title:fields.get('title'),problem:fields.get('problem'),participants:fields.getAll('participants')}),true)}>
        <label>Session title <input name="title" required maxLength={100}/></label><label>Problem description <textarea name="problem" required maxLength={4000}/></label>
        <label>Invite project members <select multiple name="participants">{listing.team.filter(person=>person.id!==listing.user).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <button disabled={busy}>Create session</button>
      </form>
    </details>}
    {listing&&<>{listing.sessions.length?<ul className="plain-list">{listing.sessions.map(({row,joined})=><li key={row.id}>
      <button aria-pressed={row.id===selected} onClick={()=>{setSelected(row.id);setSession(undefined);setAi(undefined);}}>{row.title}</button>
      <span>{row.status} · {joined?'Joined':'Invited'} · {new Date(row.createdAt).toLocaleDateString()}</span>
    </li>)}</ul>:<p className="muted">You have no debugging sessions or invitations.</p>}
      <div className="work-controls"><button disabled={page===1} onClick={()=>setPage(page-1)}>Previous sessions</button><button disabled={!listing.more} onClick={()=>setPage(page+1)}>Next sessions</button></div>
    </>}
    {detail&&<section className="work-detail" aria-label="Debugging workspace">
      <h2>{detail.session.title}</h2><p className="work-body">{detail.session.problem}</p>
      <p>Status {detail.session.status} · Started {new Date(detail.session.createdAt).toLocaleString()}</p>
      <div className="work-controls"><Link href={base+'/debugging?session='+selected}>Session permalink</Link>
        {detail.writable&&<button disabled={busy} onClick={()=>void submit({type:'join',session:selected,joined:!detail.participant.joined})}>{detail.participant.joined?'Leave session':'Join session'}</button>}
      </div>
      <h3>Participants</h3><ul className="plain-list">{detail.participants.map(person=><li key={person.id}>{person.name}<span>{person.joined?'Joined':'Invited'}</span></li>)}</ul>
      {detail.writable&&detail.session.author===detail.user&&detail.session.status==='open'&&<form className="work-controls" onSubmit={event=>form(event,fields=>({type:'invite',session:selected,participants:fields.getAll('participants')}),true)}>
        <label>Invite members <select name="participants" multiple>{listing?.team.filter(person=>!detail.participants.some(existing=>existing.id===person.id)).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <button disabled={busy}>Invite</button>
      </form>}
      {canPost&&<form className="work-form" onSubmit={async event=>{
        event.preventDefault();
        const values=new FormData(event.currentTarget);
        if(!window.confirm('Share this reviewed text with invited project participants?'))return;
        const result=await submit({type:'entry',session:selected,kind:captured?.kind==='source'?'source':captured?'execution':values.get('kind'),body:text,
          file:captured?.file||values.get('file')||undefined,line:captured?.kind==='source'?captured.line:values.get('line')?Number(values.get('line')):undefined,task:values.get('task')||undefined,
          executionSource:captured?.kind==='source'?undefined:captured?.source,observedRevision:captured?.kind==='source'?undefined:captured?.revision,confirmed:true});
        if(result){setCaptured(undefined);setText('');setNotice('Shared with this debugging session.');}
      }}>
        <h3>Share debugging context</h3>
        {!captured&&<label>Item type <select name="kind">{Object.entries(labels).filter(([value])=>value!=='execution').map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>}
        <label>Shared text <textarea required maxLength={4000} value={text} onChange={event=>setText(event.target.value)}/></label>
        {safe!==text&&<div><p role="alert">Likely secrets were found. Review the redacted text below. Detection is heuristic.</p><pre className="work-version">{safe}</pre></div>}
        <label>Linked file <select name="file" defaultValue={captured?.file??''} disabled={Boolean(captured?.file)}><option value="">None</option>{linked.map(doc=><option key={doc.id} value={doc.id}>{doc.path}</option>)}</select></label>
        <label>Source line <input name="line" type="number" min={1}/></label>
        <label>Linked task <select name="task"><option value="">None</option>{detail.linkedTasks.map(task=><option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
        <button disabled={busy}>{captured?.kind==='source'?'Post reviewed source':captured?'Post reviewed execution output':'Share reviewed item'}</button>
      </form>}
      {detail.session.resolution&&<section className="work-card"><h3>Participant-reported resolution</h3>
        <p>Resolved by {detail.participants.find(person=>person.id===detail.session.resolvedBy)?.name??'Former participant'}{detail.session.resolvedAt?' · '+new Date(detail.session.resolvedAt).toLocaleString():''}</p>
        {detail.session.resolution.summary&&<p className="work-body"><strong>Problem summary</strong> {detail.session.resolution.summary}</p>}
        <p className="work-body"><strong>Cause</strong> {detail.session.resolution.cause}</p>
        <p className="work-body"><strong>Solution</strong> {detail.session.resolution.solution}</p>
        <p className="work-body"><strong>Remaining issues</strong> {detail.session.resolution.remaining||'None recorded'}</p>
        {Boolean(detail.session.resolution.evidence?.length)&&<ul className="plain-list">{detail.session.resolution.evidence?.map(id=><li key={id}><a href={'#debug-item-'+id}>Supporting item · {labels[detail.entries.find(item=>item.row.id===id)?.row.kind??'note']}</a></li>)}</ul>}
        {detail.writable&&detail.session.status==='resolved'&&detail.session.author===detail.user&&detail.participant.joined&&<button disabled={busy} onClick={()=>void submit({type:'reopen',session:selected})}>Reopen session</button>}
      </section>}
      {canPost&&<details><summary>Record a resolution</summary><form className="work-form" onSubmit={event=>form(event,fields=>({
        type:'resolve',session:selected,cause:fields.get('cause'),solution:fields.get('solution'),remaining:fields.get('remaining'),summary:fields.get('summary')||undefined,evidence:fields.getAll('evidence'),
      }))}><label>Problem summary <input name="summary" maxLength={500}/></label><label>Identified cause <textarea name="cause" required maxLength={4000}/></label><label>Implemented solution <textarea name="solution" required maxLength={4000}/></label>
        <label>Remaining issues <textarea name="remaining" maxLength={4000}/></label><label>Supporting results or task links <select name="evidence" multiple>{detail.entries.map(({row})=><option key={row.id} value={row.id}>{labels[row.kind]} · {row.body.slice(0,70)}</option>)}</select></label><button disabled={busy}>Resolve session</button></form></details>}
      <h3>Shared activity</h3>
      {!detail.entries.length&&<p className="muted">No shared notes, source references or diagnostics yet.</p>}
      {detail.entries.map(({row,name,activeFile})=><article className="work-card" key={row.id} id={'debug-item-'+row.id}>
        <h4>{labels[row.kind]} · {name}</h4><time>{new Date(row.createdAt).toLocaleString()}</time>
        <pre className="work-version">{row.body}</pre>
        <p className="muted">{row.executionSource?row.executionSource+' · Browser-reported source digest ':row.revision?'Saved source revision ':''}{row.revision?.slice(0,16)}{row.resolvedAt?' · Resolved annotation':''}</p>
        <div className="work-controls">
          {activeFile?<Link href={'/workspace/'+project+'?file='+activeFile+(row.line?'&line='+row.line:'')}>{row.path??'Open file'}</Link>:row.path&&<span>{row.path} · Historical reference</span>}
          {row.task&&<Link href={base+'/tasks?task='+row.task}>Task · {detail.linkedTasks.find(task=>task.id===row.task)?.status??'unavailable'}</Link>}
          {['diagnostic','execution','source','fix'].includes(row.kind)&&<button onClick={()=>setAi({id:row.id,text:row.body})}>Review this item with AI</button>}
          {canPost&&(detail.session.author===detail.user||row.author===detail.user)&&['bookmark','diagnostic','fix'].includes(row.kind)&&
            <button disabled={busy} onClick={()=>void submit({type:'annotation',session:selected,entry:row.id,resolved:!row.resolvedAt})}>{row.resolvedAt?'Reopen annotation':'Resolve annotation'}</button>}
        </div>
      </article>)}
      {ai&&<section className="work-detail" aria-label="Private AI debugging assistant"><button onClick={()=>setAi(undefined)}>Close AI assistant</button>
        <Assistant key={ai.id} project={project} seed={{action:'Explain runtime error',diagnostics:ai.text}} compact/></section>}
    </section>}
  </section>;
}

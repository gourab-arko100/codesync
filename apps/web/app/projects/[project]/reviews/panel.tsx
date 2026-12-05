'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {loader} from '@monaco-editor/react';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {changeReview,loadReview,loadReviewFile,loadReviews} from '../../../../lib/collab-work/actions';
import type {RangeAnchor} from '../../../../lib/collab-work/anchors';
import {statuses} from '../../../../lib/collab-work/contracts';
import {useProjectEvents} from '../../../workspace/[project]/use-project-events';

loader.config({paths:{vs:'/monaco/vs'}});
const Diff=dynamic(()=>import('@monaco-editor/react').then(module=>module.DiffEditor),{ssr:false,loading:()=> <p>Loading comparison…</p>});
type Listing=NonNullable<Awaited<ReturnType<typeof loadReviews>>['data']>;
type Review=NonNullable<Awaited<ReturnType<typeof loadReview>>['data']>;
type Comparison=NonNullable<Awaited<ReturnType<typeof loadReviewFile>>['data']>;
const titleCase=(status:string)=>({draft:'Draft',open:'Open','in-review':'In Review','changes-requested':'Changes Requested',approved:'Approved',closed:'Closed'})[status]??status;
const lang:Record<string,string>={ts:'typescript',tsx:'typescript',js:'javascript',jsx:'javascript',py:'python',html:'html',css:'css',json:'json',md:'markdown',sql:'sql',java:'java'};
type Target={original:string;plan:()=>Promise<{expected:string;offset:number}|{error:string}>;apply:()=>Promise<{expected:string;offset:number}|{error:string}>};
export type ReviewBridge=(file:string,anchor:RangeAnchor,code:string)=>Target|null;
export type ReviewSeed={file?:string;start?:number;end?:number;review?:string;thread?:string;expected?:string};
type Query={status?:typeof statuses[number];search?:string;reviewer?:string;mine?:boolean;from?:string;to?:string;archived?:boolean;page:number};

export function ReviewsPanel({project,initial,seed={},compact=false,liveRevision=0,bridge,onShare}:{project:string;initial?:Listing;seed?:ReviewSeed;compact?:boolean;liveRevision?:number;bridge?:ReviewBridge;onShare?:(text:string)=>void}){
  const [listing,setListing]=useState(initial);
  const [filters,setFilters]=useState<Query>({page:1});
  const [open,setOpen]=useState(seed.review??'');
  const [selected,setSelected]=useState('');
  const [showCreate,setShowCreate]=useState(Boolean(seed.file&&!seed.review));
  const [view,setView]=useState<Review>();
  const [comparison,setComparison]=useState<Comparison>();
  const [compareTo,setCompareTo]=useState<'current'|'base'>('current');
  const [side,setSide]=useState(true);
  const [showResolved,setShowResolved]=useState(Boolean(seed.thread));
  const [selectedThread,setSelectedThread]=useState(seed.thread??'');
  const [issue,setIssue]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState<{thread:string;expected:string;offset:number}>();
  const [proposal,setProposal]=useState<{thread:string;code:string;target:Target}>();
  const [createFiles,setCreateFiles]=useState(seed.file?[seed.file]:[]);
  const audience=listing?.team??[];
  const refresh=useCallback(async()=>{
    const [data,detail,file]=await Promise.all([loadReviews(project,filters),open?loadReview(project,open):undefined,open&&selected?loadReviewFile(project,open,selected):undefined]);
    if(data.data)setListing(data.data);else setIssue(data.error??'Reviews unavailable.');
    if(detail?.data)setView(detail.data);else if(detail?.error){setIssue(detail.error);setView(undefined);}
    if(file?.data)setComparison(file.data);else if(file?.error)setIssue(file.error);
  },[project,filters,open,selected]);
  useProjectEvents(project,()=>void refresh(),!compact);
  useEffect(()=>{
    const timer=window.setTimeout(()=>void refresh(),0);
    return ()=>window.clearTimeout(timer);
  },[refresh,liveRevision]);
  const manager=Boolean(view&&(view.review.author===view.user||view.role==='owner'));
  const reviewer=Boolean(view&&view.review.author!==view.user&&view.assignments.some(row=>row.id===view.user));
  const base='/projects/'+project;
  const permalink=(thread?:string)=>base+'/reviews?review='+open+(thread?'&thread='+thread:'');
  async function submit(command:unknown){
    setBusy(true);setIssue('');setNotice('');
    try{
      const result=await changeReview(project,command);
      if(result.error){setIssue(result.error);return;}
      if(result.data?.id&&result.data.id!==open){setOpen(result.data.id);setSelected('');setView(undefined);setShowCreate(false);}
      await refresh();
      return result.data;
    }catch{setIssue('The review request failed.');}
    finally{setBusy(false);}
  }
  function handle(event:FormEvent<HTMLFormElement>,make:(form:FormData)=>object,reset=false){
    event.preventDefault();
    const form=event.currentTarget;
    void submit(make(new FormData(form))).then(result=>{if(result&&reset)form.reset();});
  }
  const currentView=view?.review.id===open?view:undefined;
  const chosen=currentView?.items.find(item=>item.id===selected);
  const threads=currentView?.threads.filter(thread=>(!thread.resolvedAt||showResolved)&&(!selected||!thread.file||thread.file===selected||thread.id===selectedThread))??[];
  const status=currentView?.review.status;
  const allowed=manager?(status==='draft'?['open']:status==='closed'?['open']:status==='approved'?['closed']:status==='changes-requested'?['open','closed']:['closed']):[];
  if(reviewer&&(status==='open'||status==='in-review'))allowed.push(...(status==='open'?['in-review']:[]),'changes-requested','approved');
  if(reviewer&&status==='changes-requested')allowed.push('in-review');
  return <section aria-label="Code reviews">
    {issue&&<p role="alert">{issue}</p>}{notice&&<p role="status">{notice}</p>}
    {!listing&&!issue&&<p role="status">Loading code reviews…</p>}
    {listing&&<>
      <div className="work-controls">
        {compact&&<Link href={base+'/reviews'}>Open full review dashboard</Link>}
        {listing.writable&&<button onClick={()=>setShowCreate(value=>!value)}>{showCreate?'Close creation form':'New review'}</button>}
      </div>
      {showCreate&&listing.writable&&<form className="work-form work-card" onSubmit={event=>handle(event,form=>({
        type:'create',title:form.get('title'),description:form.get('description'),reviewers:form.getAll('reviewers'),
        files:form.get('target')?[]:createFiles.map(file=>({file,start:createFiles.length===1&&form.get('start')?Number(form.get('start')):undefined,
          end:createFiles.length===1&&form.get('end')?Number(form.get('end')):undefined,
          expected:createFiles.length===1&&file===seed.file&&Number(form.get('start'))===seed.start&&Number(form.get('end'))===seed.end?seed.expected:undefined})),base:form.get('base')||undefined,target:form.get('target')||undefined,
      }))}>
        <label>Title <input name="title" required maxLength={100}/></label><label>Description <textarea name="description" maxLength={4000}/></label>
        <label>Current files <select multiple value={createFiles} onChange={event=>setCreateFiles([...event.target.selectedOptions].map(item=>item.value).slice(0,12))}>
          {listing.documents.map(file=><option key={file.id} value={file.id}>{file.path}</option>)}</select></label>
        {createFiles.length===1&&<div className="work-controls"><label>Section start <input name="start" type="number" min={1} defaultValue={seed.start}/></label><label>Section end <input name="end" type="number" min={1} defaultValue={seed.end}/></label></div>}
        <label>Base snapshot <select name="base"><option value="">No base snapshot</option>{listing.snapshots.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Reviewed source <select name="target"><option value="">Selected current files</option>{listing.snapshots.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Reviewers <select name="reviewers" multiple>{audience.filter(person=>person.id!==listing.user&&person.role!=='viewer').map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <button disabled={busy}>Create review draft</button>
      </form>}
      {!compact&&<form className="work-controls" onSubmit={event=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        const text=(name:string)=>String(form.get(name)??'')||undefined;
        setFilters({page:1,search:text('search'),status:text('status') as Query['status'],reviewer:text('reviewer'),mine:form.has('mine'),from:text('from'),to:text('to'),archived:form.has('archived')});
      }}><label>Search <input name="search" maxLength={100}/></label>
        <label>Status <select name="status"><option value="">All statuses</option>{statuses.map(value=><option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
        <label>Reviewer <select name="reviewer"><option value="">Anyone</option>{audience.map(person=><option key={person.id} value={person.id}>{person.id===listing.user?'Assigned to me':person.name}</option>)}</select></label>
        <label>From (UTC) <input name="from" type="date"/></label><label>Through (UTC) <input name="to" type="date"/></label>
        <label><input name="mine" type="checkbox"/> Created by me</label><label><input name="archived" type="checkbox"/> Archived</label><button>Apply filters</button>
      </form>}
      {listing.rows.length?<ul className="plain-list">{listing.rows.map(({row,author})=><li key={row.id}><button onClick={()=>{setOpen(row.id);setView(undefined);setSelected('');setSelectedThread('');setComparison(undefined);setProposal(undefined);setPending(undefined);}}>{row.title}</button>
        <span>{titleCase(row.status)} · {author} · {new Date(row.updatedAt).toLocaleDateString()}</span></li>)}</ul>:<p className="muted">No reviews match this view.</p>}
      <div className="work-controls"><button disabled={filters.page===1} onClick={()=>setFilters(last=>({...last,page:last.page-1}))}>Previous reviews</button>
        <button disabled={!listing.more} onClick={()=>setFilters(last=>({...last,page:last.page+1}))}>Next reviews</button></div>
    </>}
    {currentView&&<section className="work-detail" aria-label="Review details">
      <h2>{currentView.review.title}</h2><p className="work-body">{currentView.review.description}</p>
      <p>{titleCase(currentView.review.status)} · {currentView.author} · Created {new Date(currentView.review.createdAt).toLocaleString()} · Updated {new Date(currentView.review.updatedAt).toLocaleString()}</p>
      <p>Recorded revision <code>{currentView.review.revision.slice(0,14)}</code> · Reviewers {currentView.assignments.map(item=>item.name).join(', ')||'Unassigned'}</p>
      {currentView.staleFiles.length>0&&<p role="status">{currentView.staleFiles.length} reviewed files differ from the current saved project. Decisions remain tied to the recorded revision.</p>}
      <div className="work-controls"><Link href={permalink()}>Review permalink</Link>
        {onShare&&status!=='draft'&&<button onClick={()=>onShare(permalink())}>Share review to project chat</button>}
        {currentView.writable&&allowed.map(value=><button key={value} disabled={busy} onClick={()=>{if(window.confirm('Set this immutable review revision to '+titleCase(value)+'?'))void submit({type:'status',review:open,status:value});}}>{value==='open'?(status==='draft'?'Submit review':'Reopen review'):titleCase(value)}</button>)}
        {currentView.writable&&manager&&['approved','closed'].includes(status??'')&&<button disabled={busy} onClick={()=>void submit({type:'archive',review:open})}>Archive review</button>}
      </div>
      {currentView.writable&&manager&&!['closed','approved'].includes(status??'')&&<form className="work-controls" onSubmit={event=>handle(event,form=>({type:'assign',review:open,reviewers:form.getAll('reviewers')}))}>
        <label>Assign reviewers <select name="reviewers" multiple key={currentView.assignments.map(person=>person.id).join()} defaultValue={currentView.assignments.map(person=>person.id)}>
          {audience.filter(person=>person.id!==currentView.review.author&&person.role!=='viewer').map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label><button disabled={busy}>Save reviewers</button>
      </form>}
      <details><summary>Decisions for this revision</summary>{currentView.history.length?<ul className="plain-list">{currentView.history.map(item=><li key={item.row.id}>{item.name} · {titleCase(item.row.status)} · {item.row.revision.slice(0,10)}<time>{new Date(item.row.createdAt).toLocaleString()}</time></li>)}</ul>:<p>No decisions recorded.</p>}</details>
      <div className="work-controls">{currentView.review.task&&<Link href={base+'/tasks?task='+currentView.review.task}>Linked task · {currentView.linkedTasks.find(task=>task.id===currentView.review.task)?.status??'unavailable'}</Link>}</div>
      {currentView.writable&&status!=='closed'&&<form className="work-controls" onSubmit={event=>handle(event,form=>({type:'task',review:open,task:form.get('task')||undefined}),true)}>
        <label>Link an existing task <select name="task" required><option value="">Select task</option>{currentView.linkedTasks.map(task=><option key={task.id} value={task.id}>{task.title}</option>)}</select></label><button disabled={busy}>Link task</button>
      </form>}
      <h3>Reviewed files</h3>
      <ul className="plain-list">{currentView.items.map(item=><li key={item.id}><button aria-pressed={selected===item.id} onClick={()=>{setSelected(item.id);setComparison(undefined);setCompareTo(item.baseExists||currentView.review.baseSnapshot?'base':'current');}}>{item.path}</button>
        <span>{item.binary||item.baseBinary?(item.baseExists?(item.baseHash===item.hash?'Binary unchanged · ':'Binary changed · '):'Binary · '):''}{!item.exists?'Removed':!item.baseExists&&currentView.review.baseSnapshot?'Added':item.basePath&&item.path!==item.basePath?'Renamed from '+item.basePath:'Captured'}{currentView.staleFiles.includes(item.id)?' · Outdated':''}{item.startLine?' · '+item.startLine+'–'+item.endLine:''}</span></li>)}</ul>
      {chosen&&comparison&&<section aria-label="Review comparison">
        {comparison.outdated&&<p role="status">The current saved file differs from this recorded review or is unavailable. Prior decisions apply to the reviewed revision.</p>}
        {comparison.live&&<p className="muted">Current saved {comparison.live.hash?.slice(0,19)} · {new Date(comparison.live.updated).toLocaleString()}</p>}
        <div className="work-controls">
          <label>Compare against <select value={compareTo} onChange={event=>setCompareTo(event.target.value as typeof compareTo)}><option value="current">Current saved file</option><option value="base">Recorded base</option></select></label>
          <label><input type="checkbox" checked={side} onChange={event=>setSide(event.target.checked)}/> Side-by-side</label>
          {chosen.file&&<Link href={'/workspace/'+project+'?file='+chosen.file+(chosen.startLine?'&line='+chosen.startLine:'')}>Open in Monaco</Link>}
        </div>
        {comparison.binary||(compareTo==='base'?comparison.baseBinary:comparison.live?.binary)?<p>Binary revision metadata only.</p>:
          <Diff height={compact?'260px':'440px'} original={compareTo==='base'?comparison.original:comparison.reviewed} modified={compareTo==='base'?comparison.reviewed:comparison.current}
            language={lang[chosen.path.split('.').at(-1)??'']??'plaintext'} theme="vs-dark" options={{readOnly:true,originalEditable:false,renderSideBySide:side,minimap:{enabled:false}}}/>}
      </section>}
      <h3>Discussions</h3>
      <label><input type="checkbox" checked={showResolved} onChange={event=>setShowResolved(event.target.checked)}/> Show resolved discussions</label>
      {!threads.length&&<p className="muted">No discussions in this view.</p>}
      {currentView.writable&&status!=='closed'&&<form className="work-form" key={selected||'general'} onSubmit={event=>handle(event,form=>({
        type:'thread',review:open,file:form.has('inline')?selected||undefined:undefined,start:form.has('inline')?Number(form.get('start'))||undefined:undefined,
        end:form.has('inline')?Number(form.get('end'))||undefined:undefined,body:form.get('body'),replacement:form.has('inline')&&form.has('suggest')?form.get('replacement'):undefined,
      }),true)}>
        {chosen&&comparison&&!chosen.binary&&chosen.exists&&<><label><input type="checkbox" name="inline" defaultChecked/> Attach to reviewed lines</label>
          <div className="work-controls"><label>Start line <input type="number" name="start" min={1} defaultValue={chosen.startLine??1}/></label>
          <label>End line <input type="number" name="end" min={1} defaultValue={chosen.endLine??chosen.startLine??1}/></label></div>
          <label><input type="checkbox" name="suggest"/> Include suggested replacement</label><label>Suggested code <textarea name="replacement" maxLength={8000}/></label></>}
        <label>Review feedback <textarea name="body" required maxLength={4000}/></label><button disabled={busy}>Post discussion</button>
      </form>}
      {threads.map(thread=>{
        const item=currentView.items.find(file=>file.id===thread.file);
        const comments=currentView.comments.filter(comment=>comment.row.thread===thread.id);
        return <article className="work-card" key={thread.id} id={'discussion-'+thread.id} aria-label={thread.id===selectedThread?'Selected review discussion':undefined}>
          <h4>{item?item.path+(thread.startLine?' · lines '+thread.startLine+'–'+thread.endLine:''):'General feedback'}</h4>
          <p className="muted">{thread.resolvedAt?'Resolved':'Unresolved'}{thread.suggestion?' · Suggestion '+thread.suggestion:''}</p>
          {thread.quote&&<details><summary>Original recorded code</summary><pre className="work-version">{thread.quote}</pre></details>}
          {thread.replacement!==null&&<details><summary>Suggested code comparison</summary><Diff height="180px" original={thread.quote??''} modified={thread.replacement}
            language={lang[item?.path.split('.').at(-1)??'']??'plaintext'} theme="vs-dark" options={{readOnly:true,renderSideBySide:false,minimap:{enabled:false}}}/></details>}
          {thread.suggestion==='pending'&&currentView.writable&&status!=='closed'&&<div className="work-controls">
            {item?.file&&bridge&&thread.startAnchor&&thread.endAnchor&&thread.quote!==null&&thread.replacement!==null&&<button onClick={()=>{
              const target=bridge(item.file!,{start:thread.startAnchor!,end:thread.endAnchor!,quote:thread.quote!},thread.replacement!);
              if(target)setProposal({thread:thread.id,code:thread.replacement!,target});else setIssue('This suggestion is detached or stale. Open the matching collaborative file and verify its recorded range.');
            }}>Preview live replacement</button>}
            {item?.file&&!bridge&&<Link href={'/workspace/'+project+'?file='+item.file+'&review='+open+'&thread='+thread.id}>Open workspace to apply</Link>}
            <button disabled={busy} onClick={()=>void submit({type:'suggestion',review:open,thread:thread.id,status:'rejected'})}>Reject suggestion</button>
            <button disabled={busy} onClick={()=>void submit({type:'suggestion',review:open,thread:thread.id,status:'outdated'})}>Mark outdated</button>
          </div>}
          {proposal?.thread===thread.id&&<div className="work-detail"><h4>Apply to active Monaco selection</h4><Diff height="200px" original={proposal.target.original} modified={proposal.code} options={{readOnly:true}}/>
            <div className="work-controls"><button onClick={async()=>{
              if(!window.confirm('Apply this reviewed replacement to the collaborative editor?'))return;
              const planned=await proposal.target.plan();
              if('error' in planned){setIssue(planned.error);return;}
              const authorization=await submit({type:'prepare-suggestion',review:open,thread:thread.id});
              if(!authorization)return;
              if(!('expected' in authorization)||authorization.expected!==planned.expected||authorization.offset!==planned.offset){
                setIssue('The local editor and the saved document differ. Wait for sync and review again.');return;
              }
              const outcome=await proposal.target.apply();
              if('error' in outcome){setIssue(outcome.error);return;}
              setPending({thread:thread.id,...outcome});setProposal(undefined);setNotice('The editor applied the change. Wait for saved sync before verifying it.');
            }}>Confirm and apply</button><button onClick={()=>setProposal(undefined)}>Cancel</button></div>
          </div>}
          {pending?.thread===thread.id&&<button disabled={busy} onClick={async()=>{
            if(await submit({type:'suggestion',review:open,status:'applied',...pending})){setPending(undefined);setNotice('The replacement matches the saved document.');}
          }}>Verify saved application</button>}
          <div className="work-controls"><Link href={permalink(thread.id)}>Discussion permalink</Link>
            {onShare&&status!=='draft'&&<button onClick={()=>onShare(permalink(thread.id))}>Share discussion</button>}
            {thread.task&&<Link href={base+'/tasks?task='+thread.task}>Task · {currentView.linkedTasks.find(task=>task.id===thread.task)?.status??'unavailable'}</Link>}
            {currentView.writable&&status!=='closed'&&(manager||reviewer||thread.author===currentView.user)&&<button disabled={busy} onClick={()=>void submit({type:'resolve',review:open,thread:thread.id,resolved:!thread.resolvedAt})}>{thread.resolvedAt?'Reopen discussion':'Resolve discussion'}</button>}
          </div>
          {comments.map(({row,name})=><section className="work-card" key={row.id}><strong>{name}</strong><time className="muted"> · {new Date(row.createdAt).toLocaleString()}</time>
            <p className="work-body">{row.deletedAt?'Comment deleted.':row.body}</p>
            {currentView.writable&&!row.deletedAt&&status!=='closed'&&row.actor===currentView.user&&<details><summary>Edit or delete comment</summary>
              <form className="work-form" onSubmit={event=>handle(event,form=>({type:'comment',review:open,comment:row.id,body:form.get('body')}))}>
                <textarea aria-label="Edit comment" name="body" maxLength={4000} required defaultValue={row.body}/><button disabled={busy}>Save edit</button>
                <button type="button" disabled={busy} onClick={()=>{if(window.confirm('Delete this comment?'))void submit({type:'comment',review:open,comment:row.id,remove:true});}}>Delete comment</button>
              </form></details>}
          </section>)}
          {currentView.writable&&status!=='closed'&&<>
            <form className="work-controls" onSubmit={event=>handle(event,form=>({type:'reply',review:open,thread:thread.id,body:form.get('body')}),true)}>
              <label>Reply <input name="body" required maxLength={4000}/></label><button disabled={busy}>Post reply</button>
            </form>
            <details><summary>Link or create a task</summary><form className="work-controls" onSubmit={event=>handle(event,form=>({
              type:'task',review:open,thread:thread.id,task:form.get('task')||undefined,title:form.get('title')||undefined,
            }),true)}><label>Existing task <select name="task"><option value="">Create a task</option>{currentView.linkedTasks.map(task=><option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
            <label>New task title <input name="title" maxLength={100}/></label><button disabled={busy}>Link or create task</button></form></details>
          </>}
        </article>;
      })}
    </section>}
  </section>;
}

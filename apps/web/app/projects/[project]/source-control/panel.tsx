'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {loader} from '@monaco-editor/react';
import {RepositoryPicker} from '../../../settings/github/panel';
import {githubCompare,githubCreateBranch,githubCreatePull,githubCreateRepo,githubDisconnect,githubLink,githubPrepare,githubPull,
  githubDetails,githubPullCompare,githubPullPreview,githubPush,githubReference,githubReferencesForProject,githubRemote,githubStage,githubStatus} from '../../../../lib/github/actions';

loader.config({paths:{vs:'/monaco/vs'}});
const Diff=dynamic(()=>import('@monaco-editor/react').then(pkg=>pkg.DiffEditor),{ssr:false});
type Status=NonNullable<Awaited<ReturnType<typeof githubStatus>>['data']>;
type Pull=NonNullable<Awaited<ReturnType<typeof githubPullPreview>>['data']>;
type Comparison=NonNullable<Awaited<ReturnType<typeof githubCompare>>['data']>;
type Browse=NonNullable<Awaited<ReturnType<typeof githubRemote>>['data']>;
type Result<T>={data?:T;error?:string};
function read<T>(result:Result<T>){if(result.data===undefined)throw new Error(result.error??'GitHub request failed.');return result.data;}
const formText=(form:FormData,key:string)=>String(form.get(key)??'').trim();

export function SourcePanel({project,linked,enabled,archived}:{project:string;linked:boolean;enabled:boolean;archived:boolean}){
  const router=useRouter();
  const [status,setStatus]=useState<Status>(),[preview,setPreview]=useState<Pull>();
  const [comparison,setComparison]=useState<Comparison>(),[path,setPath]=useState('');
  const [useStage,showStage]=useState(false),[inline,setInline]=useState(false);
  const [choices,setChoices]=useState<Record<string,{choice:'local'|'remote'|'manual';text?:string}>>({});
  const [branch,setBranch]=useState('');
  const [remote,setRemote]=useState<Browse>(),[area,setArea]=useState<'branches'|'commits'|'pulls'|'issues'>('branches'),[page,setPage]=useState(1),[closed,setClosed]=useState(false);
  const [detail,setDetail]=useState<NonNullable<Awaited<ReturnType<typeof githubDetails>>['data']>>();
  const [references,setReferences]=useState<NonNullable<Awaited<ReturnType<typeof githubReferencesForProject>>['data']>>();
  const [pullDiff,setPullDiff]=useState<{path:string;base:string|null;local:string|null;remote:string|null}>();
  const [comparisonBase,setComparisonBase]=useState<'base'|'local'>('local');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function run(work:()=>Promise<void>){setMessage('');setBusy(true);try{await work();}catch(error){setMessage(error instanceof Error?error.message:'GitHub request failed.');}finally{setBusy(false);}}
  async function refresh(){setStatus(read(await githubStatus(project)));}
  async function browse(next:number,show=closed){
    await run(async()=>{setRemote(read(await githubRemote(project,area,next,show)));setPage(next);});
  }
  if(!enabled)return <p>GitHub is disabled or the GitHub App needs configuration. <Link href="/settings/github">GitHub settings</Link></p>;
  return <>
    <p>Source control compares server-saved files. Synchronize pending editor changes before staging or pulling.</p>
    {archived&&<p>Archived projects are read-only.</p>}
    {!linked&&!archived&&<>
      <RepositoryPicker connected project={project} onLink={async(input,head)=>{const result=await githubLink(project,input,head);if(result.error)throw new Error(result.error);router.refresh();}}/>
      <details><summary>Create a GitHub repository</summary>
        <p>Creation initializes the repository using the options below. Link its branch and stage CodeSync source as a separate confirmed step.</p>
        <form className="academic-form" onSubmit={event=>{
          event.preventDefault();
          const form=new FormData(event.currentTarget),makePublic=form.has('public');
          const confirmed=!makePublic||window.confirm('Create a public repository? Any source later pushed to it will be public.');
          if(!confirmed)return;
          void run(async()=>{const created=read(await githubCreateRepo(project,{name:formText(form,'name'),description:formText(form,'description'),public:makePublic,
            confirmed,org:formText(form,'org')||undefined,readme:form.has('readme'),license:formText(form,'license')||undefined,ignore:formText(form,'ignore')||undefined}));
            setMessage('GitHub confirmed creation of '+created.slug+'. Install the app on this repository before linking it.');
          });
        }}><fieldset disabled={busy}><label>Name<input name="name" required maxLength={100}/></label><label>Description<input name="description" maxLength={300}/></label>
          <label>Organization (optional)<input name="org"/></label><label>License template (optional)<input name="license"/></label><label>Gitignore template (optional)<input name="ignore"/></label>
          <label><input type="checkbox" name="readme" defaultChecked/> Initialize README</label><label><input type="checkbox" name="public"/> Public repository</label><button>Create on GitHub</button>
        </fieldset></form>
      </details>
    </>}
    {linked&&<>
      <div className="dashboard-views">
        <button disabled={busy} onClick={()=>void run(refresh)}>Refresh GitHub status</button>
        {!archived&&<button disabled={busy} onClick={()=>{if(window.confirm('Unlink this repository and clear its staged selection?'))void run(async()=>{read(await githubDisconnect(project));setStatus(undefined);router.refresh();});}}>Unlink repository</button>}
      </div>
      {status&&<>
        <section><h2>{status.link.slug}</h2><p>{status.link.private?'Private':'Public'} · {status.link.branch}</p>
          <p>Base <code>{status.link.base}</code> · Remote <code>{status.head}</code></p>
          {status.head!==status.link.base&&<p>Remote changes are available. Review a pull preview before preparing a new commit.</p>}
          <h3>Saved changes</h3>
          {!status.changes.length&&<p>No saved file changes.</p>}
          <ul>{status.changes.map(item=><li key={item.path}>{item.change} · {item.path}{' '}
            <button disabled={busy} onClick={()=>void run(async()=>{setPath(item.path);setComparison(read(await githubCompare(project,item.path)));showStage(false);})}>Compare</button>{' '}
            {!archived&&<button disabled={busy} onClick={()=>void run(async()=>{read(await githubStage(project,[item.path]));await refresh();})}>Stage</button>}
          </li>)}</ul>
          {status.excluded.length>0&&<details><summary>Excluded files</summary><ul>{status.excluded.map(item=><li key={item}>{item}</li>)}</ul></details>}
          {comparison&&<div><h4>{path}</h4>
            <label><input type="checkbox" checked={useStage} disabled={comparison.staged===undefined} onChange={event=>showStage(event.target.checked)}/> Compare staged bytes</label>
            <label><input type="checkbox" checked={inline} onChange={event=>setInline(event.target.checked)}/> Inline diff</label>
            {comparison.base===null||(useStage?comparison.staged:comparison.local)===null?<p>A binary changed. Text comparison is unavailable.</p>:
              <Diff height="320px" original={comparison.base??''} modified={(useStage?comparison.staged:comparison.local)??''} options={{readOnly:true,originalEditable:false,renderSideBySide:!inline,automaticLayout:true}}/>}
          </div>}
          <h3>Staged content</h3>
          {!archived&&<><button disabled={busy} onClick={()=>void run(async()=>{read(await githubStage(project,[],false,true));await refresh();})}>Stage all eligible changes</button>{' '}
          <button disabled={busy} onClick={()=>void run(async()=>{read(await githubStage(project,[],true,true));await refresh();})}>Unstage all</button></>}
          {!status.staged.length&&<p>No files staged.</p>}
          <ul>{status.staged.map(row=><li key={row.path}>{row.path}{row.newer?' · Newer saved changes exist':''}{' '}
            <button disabled={busy} onClick={()=>void run(async()=>{setPath(row.path);setComparison(read(await githubCompare(project,row.path)));showStage(true);})}>Review staged bytes</button>{' '}
            {!archived&&<button disabled={busy} onClick={()=>void run(async()=>{read(await githubStage(project,[row.path],true));await refresh();})}>Unstage</button>}</li>)}</ul>
          {!archived&&status.staged.length>0&&<form className="academic-form" onSubmit={event=>{
            event.preventDefault();const data=new FormData(event.currentTarget);
            if(window.confirm('Create one GitHub commit object from the staged bytes without updating the branch?'))
              void run(async()=>{read(await githubPrepare(project,[formText(data,'title'),formText(data,'description')].filter(Boolean).join('\n\n')));await refresh();});
          }}><fieldset disabled={busy}><label>Commit title<input name="title" maxLength={140} required/></label><label>Description<textarea name="description" maxLength={3500}/></label><button>Prepare commit</button></fieldset></form>}
          <h3>Synchronization operations</h3>
          <ul>{status.operations.map(op=><li key={op.id}>{op.kind} · {op.status} · {op.summary} {op.commit&&<code>{op.commit.slice(0,12)}</code>}{' '}
            {!archived&&op.kind==='push'&&op.status!=='pushed'&&<button disabled={busy} onClick={()=>{
              if(window.confirm('Update '+status.link.branch+' with the prepared commit '+op.commit+'? '+(status.link.private?'':'This repository is public.'))){
                void run(async()=>{const result=read(await githubPush(project,op.id));setMessage(result.state==='pushed'?'GitHub confirmed the branch update.':'GitHub update '+result.state+'. Refresh before retrying.');await refresh();});
              }
            }}>Push prepared commit</button>}</li>)}</ul>
        </section>
      </>}
      {!archived&&<section><h2>Pull or switch branch</h2>
        <label>GitHub branch (blank for linked branch)<input value={branch} onChange={event=>{setBranch(event.target.value);setPreview(undefined);}}/></label>
        <button disabled={busy} onClick={()=>void run(async()=>{setPullDiff(undefined);setChoices({});setPreview(read(await githubPullPreview(project,branch||undefined)));})}>Preview pull</button>
        {preview&&<><p>{preview.branch} · <code>{preview.head}</code></p>
          <ul>{preview.changes.map(item=><li key={item.path}>{item.path} · {item.change}{item.conflict?' · Conflict':''}
            {item.collisionPaths.length>0&&<p>Conflicts with local paths {item.collisionPaths.join(', ')}. Keep the local paths or resolve the collision before applying.</p>}
            <button disabled={busy} onClick={()=>void run(async()=>setPullDiff({path:item.path,...read(await githubPullCompare(project,preview.branch,preview.identity,item.path))}))}>Compare revisions</button>
            <label>Resolution<select value={choices[item.path]?.choice??''} onChange={event=>{
              const selected=event.target.value as ''|'local'|'remote'|'manual';
              setChoices(previous=>{const next={...previous};if(selected)next[item.path]={choice:selected};else delete next[item.path];return next;});
            }}><option value="">{item.conflict?'Choose resolution':'Use safe remote change'}</option><option value="local">Keep local</option>
              <option value="remote">Keep remote</option><option value="manual">Manual merged text</option></select></label>
            {choices[item.path]?.choice==='manual'&&<label>Merged text<textarea maxLength={250000} value={choices[item.path].text??''}
              onChange={event=>setChoices(previous=>({...previous,[item.path]:{choice:'manual',text:event.target.value}}))}/></label>}
          </li>)}</ul>

          {pullDiff&&<article><h3>{pullDiff.path}</h3><label>Compare<select value={comparisonBase} onChange={event=>setComparisonBase(event.target.value==='base'?'base':'local')}>
            <option value="local">Saved local against remote</option><option value="base">Base against remote</option></select></label>
            {pullDiff[comparisonBase]===null||pullDiff.remote===null?<p>Binary or unsupported text. Select which revision to keep.</p>:
              <Diff height="320px" original={pullDiff[comparisonBase]??''} modified={pullDiff.remote??''} options={{readOnly:true,originalEditable:false,automaticLayout:true}}/>}
          </article>}
          <button disabled={busy||preview.changes.some(item=>item.conflict&&!choices[item.path])} onClick={()=>{
            if(window.confirm('Confirm all editor tabs have synchronized. Apply the reviewed changes and keep a recovery checkpoint?'))
              void run(async()=>{read(await githubPull(project,{identity:preview.identity,branch:preview.branch,choices}));setPreview(undefined);await refresh();});
          }}>Apply reviewed pull</button></>}
      </section>}
      <section><h2>GitHub activity</h2><label>Show<select value={area} onChange={event=>{setArea(event.target.value as typeof area);setRemote(undefined);setDetail(undefined);}}>
        <option value="branches">Branches</option><option value="commits">Commits</option><option value="pulls">Pull requests</option><option value="issues">Issues</option></select></label>
        {(area==='pulls'||area==='issues')&&<label><input type="checkbox" checked={closed} onChange={event=>{setClosed(event.target.checked);setRemote(undefined);}}/> Closed</label>}
        <button disabled={busy} onClick={()=>void browse(1)}>Load {area}</button>
        {remote&&<><ul>{remote.rows.map(row=><li key={row.id}><a href={row.url} rel="noreferrer">{row.title}</a> · {row.detail} {((area==='pulls'||area==='commits')&&<button disabled={busy} onClick={()=>void run(async()=>setDetail(read(await githubDetails(project,area,row.id))))}>Details</button>)}</li>)}</ul>
          {!remote.rows.length&&<p>No results on this page.</p>}{page>1&&<button disabled={busy} onClick={()=>void browse(page-1)}>Previous page</button>}
          {remote.more&&<button disabled={busy} onClick={()=>void browse(page+1)}>Next page</button>}</>}
        {detail&&<article><h3>{detail.title}</h3><p className="academic-prose">{detail.description}</p><ul>{detail.files.map(file=><li key={file.path}>{file.path} · {file.status}</li>)}</ul>{detail.reviews.map((review,index)=><p key={index}>{review}</p>)}</article>}
        {!archived&&<>
          <form className="academic-form" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);
            void run(async()=>setMessage('Created GitHub branch '+read(await githubCreateBranch(project,formText(form,'branch')))+'.'));}}>
            <fieldset disabled={busy}><label>New branch from synchronized revision<input name="branch" required/></label><button>Create branch</button></fieldset></form>
          <form className="academic-form" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);
            if(window.confirm('Create this pull request on GitHub?'))void run(async()=>{read(await githubCreatePull(project,{title:formText(form,'title'),body:formText(form,'body'),head:formText(form,'head'),base:formText(form,'base')}));setMessage('GitHub confirmed the pull request. Refresh pull requests to view it.');});}}>
            <fieldset disabled={busy}><label>Pull request title<input name="title" required maxLength={250}/></label><label>Description<textarea name="body" maxLength={8000}/></label>
              <label>Source branch<input name="head" required/></label><label>Target branch<input name="base" required/></label><button>Create pull request</button></fieldset></form>
        </>}
      </section>

      <section><h2>Linked GitHub work</h2>
        <button disabled={busy} onClick={()=>void run(async()=>setReferences(read(await githubReferencesForProject(project))))}>Load linked work</button>
        {references&&<><ul>{references.records.map(item=><li key={item.id}>
          {status&&<a href={'https://github.com/'+status.link.slug+'/'+(item.kind==='pull'?'pull':'issues')+'/'+item.number} rel="noreferrer">GitHub {item.kind} #{item.number}</a>}
          {' · '}{item.review?<Link href={'/projects/'+project+'/reviews?review='+item.review}>{references.review.find(row=>row.id===item.review)?.title??'Review'}</Link>:
            <Link href={'/projects/'+project+'/tasks?task='+item.task}>{references.work.find(row=>row.id===item.task)?.title??'Task'}</Link>}
        </li>)}</ul>
        {!archived&&<form className="academic-form" onSubmit={event=>{
          event.preventDefault();const form=new FormData(event.currentTarget);
          const [targetType,target]=formText(form,'target').split(':');
          void run(async()=>{read(await githubReference(project,{kind:formText(form,'kind'),number:Number(formText(form,'number')),targetType,target}));
            setReferences(read(await githubReferencesForProject(project)));});
        }}><fieldset disabled={busy}><label>GitHub item<select name="kind"><option value="pull">Pull request</option><option value="issue">Issue</option></select></label>
          <label>GitHub number<input name="number" min={1} type="number" required/></label>
          <label>CodeSync work item<select name="target" required><option value="">Select a task or review</option>
            {references.work.map(row=><option key={row.id} value={'task:'+row.id}>Task · {row.title}</option>)}
            {references.review.map(row=><option key={row.id} value={'review:'+row.id}>Review · {row.title}</option>)}</select></label>
          <button>Link verified reference</button></fieldset></form>}</>}
      </section>
    </>}
    {busy&&<p role="status">Waiting for GitHub…</p>}{message&&<p role="status">{message}</p>}
  </>;
}

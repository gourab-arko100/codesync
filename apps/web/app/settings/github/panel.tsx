'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {githubBrowse,githubDisconnect,githubImport,githubPreview} from '../../../lib/github/actions';

type Preview=NonNullable<Awaited<ReturnType<typeof githubPreview>>['data']>;
type Browser=NonNullable<Awaited<ReturnType<typeof githubBrowse>>['data']>;
export function RepositoryPicker({connected,project,onLink}:{connected:boolean;project?:string;
  onLink?:(source:{slug:string;installation?:number;reference?:string},head:string)=>Promise<void>}){
  const router=useRouter();
  const [browser,setBrowser]=useState<Browser>(),[install,setInstall]=useState<number>(),[page,setPage]=useState(1);
  const [slug,setSlug]=useState(''),[reference,setReference]=useState(''),[selection,setSelection]=useState<number>();
  const [query,setQuery]=useState(''),[visibility,setVisibility]=useState('all'),[language,setLanguage]=useState(''),[sort,setSort]=useState('updated');
  const [preview,setPreview]=useState<Preview>(),[selected,setSelected]=useState<{slug:string;installation?:number;reference?:string}>();
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function handle(work:()=>Promise<void>){setBusy(true);setMessage('');try{await work();}catch(error){setMessage(error instanceof Error?error.message:'GitHub request failed.');}finally{setBusy(false);}}
  async function browse(id?:number,next=1){await handle(async()=>{
    const result=await githubBrowse(id,next);
    if(!result.data)throw new Error(result.error);
    setBrowser(result.data);setInstall(id);setPage(next);
  });}
  const rows=browser?.repositories.filter(row=>row.slug.toLowerCase().includes(query.toLowerCase())&&
    (visibility==='all'||(visibility==='private')===row.private)&&(!language||row.language?.toLowerCase().includes(language.toLowerCase())))
    .sort((left,right)=>sort==='name'?left.slug.localeCompare(right.slug):String(right.updated).localeCompare(String(left.updated)));
  return <section>
    <h2>{project?'Select a repository and branch':'Import a repository'}</h2>
    {connected&&<><button disabled={busy} onClick={()=>void browse()}>Load authorized installations</button>
      {browser&&<><label>Installation<select value={install??''} disabled={busy} onChange={event=>void browse(Number(event.target.value)||undefined)}>
        <option value="">Select an installation</option>{browser.installations.map(row=><option key={row.id} value={row.id}>{row.owner}</option>)}
      </select></label>{install&&<>
        <div className="dashboard-views"><label>Search this page<input value={query} onChange={event=>setQuery(event.target.value)}/></label>
          <label>Visibility<select value={visibility} onChange={event=>setVisibility(event.target.value)}><option value="all">All</option><option value="private">Private</option><option value="public">Public</option></select></label>
          <label>Language<input value={language} onChange={event=>setLanguage(event.target.value)}/></label>
          <label>Sort<select value={sort} onChange={event=>setSort(event.target.value)}><option value="updated">Recently updated</option><option value="name">Name</option></select></label></div>
        {!rows?.length&&<p>No repositories match on this page.</p>}
        <ul>{rows?.map(row=><li key={row.slug}><button disabled={busy} onClick={()=>{setSlug(row.slug);setReference(row.branch);setSelection(install);setPreview(undefined);}}>{row.slug}</button>
          {' · '+(row.private?'Private':'Public')+(row.archived?' · Archived':'')+(row.language?' · '+row.language:'')}{row.description&&<p>{row.description}</p>}</li>)}</ul>
        {page>1&&<button disabled={busy} onClick={()=>void browse(install,page-1)}>Previous repositories</button>}
        {browser.more&&<button disabled={busy} onClick={()=>void browse(install,page+1)}>Next repositories</button>}
      </>}</>}
    </>}
    <form className="academic-form" onSubmit={event=>{
      event.preventDefault();setPreview(undefined);
      const source={slug,reference:reference||undefined,installation:selection};
      void handle(async()=>{const response=await githubPreview(source);if(!response.data)throw new Error(response.error);setSelected(source);setPreview(response.data);});
    }}><fieldset disabled={busy}><label>GitHub URL or owner/name<input required maxLength={160} value={slug} onChange={event=>{setSlug(event.target.value);setSelection(undefined);setPreview(undefined);}}/></label>
      <label>{project?'Branch':'Branch, tag or commit (optional)'}<input value={reference} maxLength={120} onChange={event=>{setReference(event.target.value);setPreview(undefined);}}/></label>
      <button>Preview source</button></fieldset></form>
    {preview&&selected&&<article><h3>{preview.slug}</h3><p>{preview.private?'Private':'Public'} · {preview.branch} · <code>{preview.head}</code></p>
      <p>{preview.paths.length} eligible files · {preview.size.toLocaleString()} bytes · License {preview.license??'unavailable'}</p>
      <p>Check the license before redistribution. Unsupported binary content, invalid text or likely credentials can block import.</p>
      <details><summary>File and exclusion lists</summary><ul>{preview.paths.map(path=><li key={path}>{path}</li>)}</ul>
        <h4>Excluded or unsupported Git entries</h4><ul>{preview.excluded.map(path=><li key={path}>{path}</li>)}</ul></details>
      <button disabled={busy||Boolean(project&&!selected.installation)} onClick={()=>{
        if(!window.confirm(project?'Link this revision for comparison while preserving current source?':'Import the reviewed revision into a new private CodeSync project?'))return;
        void handle(async()=>{
          if(onLink)await onLink(selected,preview.head);
          else{const result=await githubImport(selected,preview.head);if(!result.data)throw new Error(result.error);router.push('/projects/'+result.data);}
        });
      }}>{project?'Link branch for comparison':'Import into private project'}</button>
    </article>}
    {busy&&<p role="status">Waiting for GitHub…</p>}{message&&<p role="alert">{message}</p>}
  </section>;
}
export function DisconnectAccount(){
  const router=useRouter();
  const [message,setMessage]=useState('');
  return <><button onClick={async()=>{
    if(!window.confirm('Disconnect GitHub and preserve your CodeSync projects?'))return;
    const response=await githubDisconnect();
    if(response.error)setMessage(response.error);else router.refresh();
  }}>Disconnect GitHub</button>{message&&<p role="alert">{message}</p>}<p><Link href="/settings">Account settings</Link></p></>;
}

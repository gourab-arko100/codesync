'use client';

import dynamic from 'next/dynamic';
import {useState} from 'react';
import {loader} from '@monaco-editor/react';
import {compareProjectVersions,loadHistory,snapshotText,updateHistory} from '../../../../lib/project-work';

loader.config({paths:{vs:'/monaco/vs'}});
const Diff=dynamic(()=>import('@monaco-editor/react').then(module=>module.DiffEditor),{ssr:false,loading:()=> <p>Loading comparison…</p>});
type Listing=NonNullable<Awaited<ReturnType<typeof loadHistory>>['data']>;
type Version=NonNullable<Awaited<ReturnType<typeof snapshotText>>['data']>;
const language:Record<string,string>={ts:'typescript',tsx:'typescript',js:'javascript',jsx:'javascript',py:'python',html:'html',css:'css',json:'json',md:'markdown',sql:'sql',java:'java',cpp:'cpp',c:'c',php:'php',rs:'rust',go:'go'};

export function HistoryPanel({project,initial,activeFile,initialSnapshot}:{project:string;initial:Listing;activeFile?:string;initialSnapshot?:string}){
  const [list,setList]=useState(initial);
  const [changes,setChanges]=useState<NonNullable<Awaited<ReturnType<typeof compareProjectVersions>>['data']>>();
  const [projectTarget,setProjectTarget]=useState('current');
  const [snapshot,setSnapshot]=useState(initialSnapshot??'');
  const [entry,setEntry]=useState('');
  const [target,setTarget]=useState('');
  const [otherEntries,setOtherEntries]=useState<Listing['entries']>([]);
  const [otherEntry,setOtherEntry]=useState('');
  const [preview,setPreview]=useState<Version>();
  const [comparison,setComparison]=useState<Version>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [creating,setCreating]=useState(false);
  const [search,setSearch]=useState('');
  const [source,setSource]=useState('all');
  const [page,setPage]=useState(1);
  const snapshots=list.snapshots.filter(item=>(source==='all'||item.automatic===(source==='automatic'))&&[item.name,item.description,item.creatorName].join(' ').toLowerCase().includes(search.toLowerCase()));
  const pageCount=Math.max(1,Math.ceil(snapshots.length/10));
  const currentPage=Math.min(page,pageCount);
  const selected=list.snapshots.find(item=>item.id===snapshot);
  const file=list.entries.find(row=>row.id===entry);
  const path=(id:string)=>'/api/projects/'+project+'/history-download?snapshot='+snapshot+(id?'&entry='+id:'');
  async function open(id:string){
    setBusy(true);setError('');setPreview(undefined);setComparison(undefined);setEntry('');setTarget('');setOtherEntries([]);setOtherEntry('');setChanges(undefined);setProjectTarget('current');
    const result=await loadHistory(project,id?{snapshot:id}:undefined,activeFile);
    if(result.data){setList(result.data);setSnapshot(id);}
    else setError(result.error);
    setBusy(false);
  }
  async function view(id:string){
    setEntry(id);setPreview(undefined);setComparison(undefined);setError('');
    if(!id)return;
    setBusy(true);
    const result=await snapshotText(project,{snapshot,entry:id});
    if(result.data)setPreview(result.data);else setError(result.error);
    setBusy(false);
  }
  async function targetChanged(value:string){
    setTarget(value);setOtherEntries([]);setOtherEntry('');setComparison(undefined);
    if(!value||value.startsWith('current:'))return;
    setBusy(true);
    const result=await loadHistory(project,{snapshot:value},activeFile);
    if(result.data){
      const entries=result.data.entries.filter(item=>item.kind==='file'&&!item.asset);
      setOtherEntries(entries);
      setOtherEntry(entries.find(item=>file?.original&&item.original===file.original)?.id??entries.find(item=>item.path===file?.path)?.id??'');
    }else setError(result.error);
    setBusy(false);
  }
  async function compare(){
    setBusy(true);setError('');
    const result=await snapshotText(project,target.startsWith('current:')?{current:target.slice(8)}:{snapshot:target,entry:otherEntry});
    if(result.data&&!result.data.binary)setComparison(result.data);
    else setError(result.error??'Binary files cannot be compared as text.');
    setBusy(false);
  }
  async function perform(command:unknown,confirmation:string|undefined,message:string,close=false){
    if(confirmation&&!window.confirm(confirmation))return;
    setBusy(true);setError('');setNotice('');
    const result=await updateHistory(project,command);
    if(result.error){setError(result.error);setBusy(false);return;}
    setNotice(message);setCreating(false);
    await open(close?'':result.data??snapshot);
  }
  return <>
    <p className="muted">Snapshots capture the last server-saved files and folders. Allow live edits to sync before creating one.</p>
    {activeFile&&<p><a href={'/projects/'+project+'/history'}>Show all project files</a> · {list.documents.find(item=>item.id===activeFile)?.path??'File unavailable'}</p>}
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    {list.editable&&<button disabled={busy} onClick={()=>setCreating(!creating)}>{creating?'Cancel':'Create snapshot'}</button>}
    {creating&&<form className="work-form work-card" onSubmit={event=>{
      event.preventDefault();const form=new FormData(event.currentTarget);
      void perform({type:'create',name:form.get('name'),description:form.get('description')},undefined,'Snapshot saved.');
    }}><label>Name <input name="name" required maxLength={100}/></label><label>Description <textarea name="description" maxLength={500}/></label><button disabled={busy}>Save snapshot</button></form>}
    <div className="work-details-grid">
      <section><h2>Snapshots</h2><div className="work-controls"><label>Search snapshots <input type="search" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label><label>Type <select value={source} onChange={event=>{setSource(event.target.value);setPage(1);}}><option value="all">All snapshots</option><option value="manual">Manual</option><option value="automatic">Automatic</option></select></label></div>{snapshots.length?<ul className="plain-list">{snapshots.slice((currentPage-1)*10,currentPage*10).map(item=><li key={item.id}>
        <button aria-pressed={snapshot===item.id} disabled={busy} onClick={()=>void open(item.id)}>{item.name}</button><span className="muted">{item.automatic?'Automatic':'Manual'} · {item.fileCount} files · {item.creatorName} · {new Date(item.createdAt).toLocaleString()}</span>
      </li>)}</ul>:<p className="muted">No matching snapshots.</p>}{pageCount>1&&<div className="work-controls" aria-label="Snapshot pages"><button disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>Previous page</button><span>Page {currentPage} of {pageCount}</span><button disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)}>Next page</button></div>}</section>
      {selected&&<section><h2>{selected.name}</h2><p className="work-body">{selected.description}</p><p className="muted">{selected.creatorName} · {selected.fileCount} files · {(selected.logicalBytes/1024).toFixed(1)} KiB saved state</p>
        <div className="work-controls"><a href={path('')}>Download snapshot ZIP</a><a href={'/projects/'+project+'/replay?snapshot='+selected.id}>Replay snapshot files</a>
          {list.owner&&!activeFile&&<button disabled={busy} onClick={()=>void perform({type:'restore',snapshot},'Replace all active project files and folders with this snapshot? CodeSync saves a recovery checkpoint first.','Project restored.')}>Restore project</button>}
          {list.owner&&<button disabled={busy} onClick={()=>void perform({type:'delete',snapshot},'Permanently delete this snapshot?','Snapshot deleted.',true)}>Delete snapshot</button>}
        </div>
        {!activeFile&&<form className="work-controls" onSubmit={async event=>{
          event.preventDefault();setBusy(true);setError('');
          const result=await compareProjectVersions(project,snapshot,projectTarget);
          if(result.data)setChanges(result.data);else setError(result.error);
          setBusy(false);
        }}>
          <label>Compare project with <select disabled={busy} value={projectTarget} onChange={event=>{setProjectTarget(event.target.value);setChanges(undefined);}}>
            <option value="current">Current saved project</option>{list.snapshots.filter(item=>item.id!==snapshot).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label><button disabled={busy}>Compare project</button>
        </form>}
        {changes&&<section aria-label="Project comparison"><h3>Saved path changes</h3>{changes.length?<ul className="plain-list">{changes.map(item=><li key={item.path}>{item.path}<span>{item.change}</span></li>)}</ul>:<p>No saved path or state changes.</p>}</section>}
        <ul className="plain-list">{list.entries.map(item=><li key={item.id}>{item.kind==='folder'?<span>{item.path}/</span>:<>
          <button aria-pressed={entry===item.id} disabled={busy} onClick={()=>void view(item.id)}>{item.path}</button><a href={path(item.id)}>Download</a>
        </>}</li>)}</ul>
        {list.entries.length===0&&<p className="muted">This snapshot contains no matching entries.</p>}
      </section>}
    </div>
    {file&&<section className="work-detail">
      <h2>{file.path}</h2>
      {list.owner&&<form className="work-controls" onSubmit={event=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        const replace=form.get('replace')==='on';
        void perform({type:'restore',snapshot,entry,path:form.get('path')||undefined,replace},
          replace?'Replace the current file in this lineage? CodeSync saves a recovery checkpoint first.':'Restore a copy to this path? CodeSync saves a recovery checkpoint first.','File restored.');
      }}><label>Restore path <input key={file.id} name="path" defaultValue={file.path} maxLength={240} required/></label><label><input type="checkbox" name="replace"/> Replace existing version of this file</label><button disabled={busy}>Restore file</button></form>}
      {preview?.binary?<p className="muted">Binary file. Download the retained version to inspect it.</p>:preview&&<>
        <div className="work-controls"><label>Compare with <select disabled={busy} value={target} onChange={event=>void targetChanged(event.target.value)}><option value="">Choose a saved version</option>
          <optgroup label="Current files">{list.documents.map(doc=><option key={doc.id} value={'current:'+doc.id}>{doc.path}</option>)}</optgroup>
          <optgroup label="Other snapshots">{list.snapshots.filter(item=>item.id!==snapshot).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>
        </select></label>
        {target&&!target.startsWith('current:')&&<label>File <select disabled={busy} value={otherEntry} onChange={event=>{setOtherEntry(event.target.value);setComparison(undefined);}}><option value="">Choose a file</option>{otherEntries.map(item=><option key={item.id} value={item.id}>{item.path}</option>)}</select></label>}
        <button disabled={busy||!target||(!target.startsWith('current:')&&!otherEntry)} onClick={()=>void compare()}>Compare</button></div>
        {comparison?<><p className="muted">Snapshot {preview.path} → {comparison.path}</p><Diff height="420px" theme="vs-dark" language={language[preview.path.split('.').at(-1)??'']??'plaintext'} original={preview.text} modified={comparison.text} options={{readOnly:true,renderSideBySide:true,renderOverviewRuler:false,minimap:{enabled:false}}}/></>:<pre className="work-version">{preview.text||'(empty file)'}</pre>}
      </>}
    </section>}
  </>;
}

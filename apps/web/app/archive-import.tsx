'use client';
import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';

type Preview = {blobReady:boolean;entries:{path:string;kind:string}[]};
type Summary = {project:string;imported:{from:string;path:string}[];skipped:{path:string;reason:string}[]};

export function ArchiveImport({project}:{project?:string}) {
  const router=useRouter();
  const [file,setFile]=useState<File>();
  const [info,setInfo]=useState<Preview>();
  const [summary,setSummary]=useState<Summary>();
  const [name,setName]=useState('');
  const [policy,setPolicy]=useState('skip');
  const [textOnly,setTextOnly]=useState(false);
  const [progress,setProgress]=useState<number>();
  const [error,setError]=useState('');
  const xhr=useRef<XMLHttpRequest|null>(null);
  function send(preview:boolean) {
    if (!file||xhr.current) return;
    if (!preview&&policy==='replace'&&!window.confirm('Replace conflicting files? Their saved versions will move to Trash.')) return;
    const request=new XMLHttpRequest();
    const query=new URLSearchParams({preview:preview?'1':'0',conflict:policy,textOnly:textOnly?'1':'0',name});
    xhr.current=request;
    setProgress(0);setError('');setSummary(undefined);
    request.open('POST','/api/projects/'+(project?project+'/':'')+'import?'+query);
    request.responseType='json';
    request.upload.onprogress=event=>{if(event.lengthComputable)setProgress(Math.round(event.loaded/event.total*100));};
    request.onload=()=>{
      xhr.current=null;setProgress(undefined);
      if(request.status>=400){setError(request.response?.error??'Archive request failed.');return;}
      if(preview)setInfo(request.response);
      else {
        const result=request.response as Summary;
        setSummary(result);
        if(project)router.refresh();
      }
    };
    request.onerror=()=>{xhr.current=null;setProgress(undefined);setError('Archive request failed.');};
    request.onabort=()=>{xhr.current=null;setProgress(undefined);setError('Request cancelled. Refresh to verify the server result.');};
    request.send(file);
  }
  return <details className="archive-import"><summary>Import ZIP</summary>
    {!project&&<label>Project name<input value={name} maxLength={100} onChange={event=>setName(event.target.value)}/></label>}
    <input aria-label="ZIP archive" type="file" accept=".zip" disabled={progress!==undefined} onChange={event=>{
      const selected=event.target.files?.[0];setInfo(undefined);setSummary(undefined);setError('');
      if(selected&&selected.size>3*1024*1024){setError('ZIP files are limited to 3 MiB compressed.');setFile(undefined);}
      else setFile(selected);
    }}/>
    <button disabled={!file||progress!==undefined} onClick={()=>send(true)}>Inspect archive</button>
    {info&&<><ul className="archive-entries">{info.entries.map(row=><li key={row.path}>{row.kind} · {row.path}{row.kind==='asset'&&!info.blobReady?' · Blob unavailable':''}</li>)}</ul>
      <label>Conflicts <select value={policy} onChange={event=>setPolicy(event.target.value)}><option value="skip">Skip</option><option value="rename">Rename files</option><option value="replace">Replace files</option></select></label>
      <label><input type="checkbox" checked={textOnly} onChange={event=>setTextOnly(event.target.checked)}/> Text and folders only</label>
      <button disabled={progress!==undefined||(!project&&!name.trim())} onClick={()=>send(false)}>Import archive</button>
    </>}
    {progress!==undefined&&<p role="status">{progress<100?'Uploading '+progress+'%':'Processing archive…'} <button onClick={()=>xhr.current?.abort()}>Cancel request</button></p>}
    {error&&<p role="alert">{error}</p>}
    {summary&&<><p role="status">{summary.imported.length} imported, {summary.skipped.length} skipped.</p><ul className="archive-entries">
      {summary.imported.filter(row=>row.from!==row.path).map(row=><li key={row.from}>{row.from} → {row.path}</li>)}
      {summary.skipped.map(row=><li key={row.path}>{row.path} · {row.reason}</li>)}</ul>
      {!project&&<a href={'/workspace/'+summary.project}>Open imported project</a>}
    </>}
  </details>;
}

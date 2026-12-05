'use client';

import {useEffect,useRef,useState} from 'react';
import {previewAi} from '../../lib/ai/actions';
import type {Generation,Scope} from '../../lib/ai/contracts';

export type Draft=Generation extends infer T?T extends Generation?Omit<T,'nonce'|'preview'|'consent'>:never:never;
export type Result={conversation?:string;set?:string;session?:string};

export function ContextPicker({project,files,selection,buffer,diagnostics,value,onChange}:{project?:string;files:{id:string;path:string}[];
  selection?:Scope['selection'];buffer?:Scope['buffer'];diagnostics?:string;value:Scope;onChange:(value:Scope)=>void}){
  return <fieldset className="ai-context"><legend>Context to include</legend>
    {project&&<>
      <label><input type="checkbox" checked={value.structure} onChange={event=>onChange({...value,structure:event.target.checked})}/> Project paths</label>
      <label><input type="checkbox" checked={value.description} onChange={event=>onChange({...value,description:event.target.checked})}/> Project description</label>
      {selection&&<label><input type="checkbox" checked={Boolean(value.selection)} onChange={event=>onChange({...value,selection:event.target.checked?selection:undefined})}/> Captured editor selection</label>}
      {buffer&&<label><input type="checkbox" checked={Boolean(value.buffer)} onChange={event=>onChange({...value,buffer:event.target.checked?buffer:undefined})}/> Captured live editor buffer (up to 12,000 characters)</label>}
      <label>Files <select multiple value={value.files} onChange={event=>onChange({...value,files:[...event.target.selectedOptions].map(item=>item.value).slice(0,8)})}>
        {files.map(item=><option key={item.id} value={item.id}>{item.path}</option>)}
      </select></label>
      <label>Folders (comma-separated paths) <input maxLength={500} value={value.folders.join(',')} onChange={event=>onChange({...value,folders:event.target.value.split(',').slice(0,3)})}/></label>
    </>}
    {diagnostics&&<label><input type="checkbox" checked={Boolean(value.diagnostics)} onChange={event=>onChange({...value,diagnostics:event.target.checked?diagnostics:undefined})}/> Captured diagnostic or execution output</label>}
  </fieldset>;
}

export function ReviewRequest({draft,ready,onDelta,onDone,onStart}:{draft:Draft;ready:boolean;onDelta?:(text:string)=>void;onDone:(result:Result)=>void;onStart?:()=>void}){
  const [review,setReview]=useState<NonNullable<Awaited<ReturnType<typeof previewAi>>['data']>>();
  const [reviewKey,setReviewKey]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [generating,setGenerating]=useState(false);
  const controller=useRef<AbortController|null>(null);
  const key=JSON.stringify(draft);
  const valid=review&&reviewKey===key;
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function preview(){
    setBusy(true);setError('');setReview(undefined);
    try {
      const result=await previewAi({...draft,nonce:crypto.randomUUID()});
      if(result.data){setReview(result.data);setReviewKey(key);}
      else setError(result.error??'Could not review this request.');
    }catch{setError('Could not review this request.');}
    finally{setBusy(false);}
  }
  async function send(){
    if(!valid||controller.current)return;
    const current=new AbortController();
    controller.current=current;
    setGenerating(true);
    setBusy(true);setError('');onStart?.();
    try{
      const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        ...draft,nonce:crypto.randomUUID(),consent:true,preview:review.approval,
      }),signal:current.signal});
      if(!response.ok||!response.body)throw new Error('The request was rejected.');
      const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending='',completed=false;
      try {
        for(;;){
          const {value,done}=await reader.read();
          if(done)break;
          pending+=value;
          const lines=pending.split('\n');
          pending=lines.pop()??'';
          for(const line of lines){
            if(!line.trim())continue;
            const event=JSON.parse(line);
            if(event.type==='delta'&&typeof event.text==='string')onDelta?.(event.text);
            if(event.type==='error')throw new Error(event.message);
            if(event.type==='result'){completed=true;onDone(event.result);}
          }
        }
      }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
      if(!completed)throw new Error('The stream ended before generation completed.');
      setReview(undefined);
    }catch(failure){
      setError(current.signal.aborted?'Generation stopped.':failure instanceof Error?failure.message:'Generation failed.');
    }finally{controller.current=null;setBusy(false);setGenerating(false);}
  }
  return <>
    <div className="work-controls">
      <button type="button" disabled={busy||!ready} onClick={()=>void preview()}>{error?'Review and retry':'Review outgoing request'}</button>
      {busy&&<span role="status">{generating?'Generating…':'Preparing preview…'}</span>}
      {generating&&<button type="button" onClick={()=>controller.current?.abort()}>Stop generation</button>}
    </div>
    {valid&&<section className="work-card" aria-label="Outgoing Gemini request">
      <p>Google Gemini receives the exact text below. Provider retention and use depend on the API service and account tier. Review the content for secrets before sending.</p>
      {review.context.truncated&&<p role="status">Project context was truncated.</p>}
      {review.context.redactions>0&&<p role="status">Likely secrets were redacted in {review.context.redactions} context items.</p>}
      {review.context.excluded>0&&<p role="status">Sensitive or binary selections were excluded.</p>}
      <details><summary>System instructions</summary><pre className="work-version">{review.system}</pre></details>
      <pre className="work-version">{JSON.stringify(JSON.parse(review.content),null,2)}</pre>
      <div className="work-controls"><button disabled={busy} onClick={()=>void send()} type="button">Send reviewed request to Gemini</button>
      <button disabled={busy} onClick={()=>setReview(undefined)} type="button">Cancel preview</button></div>
    </section>}
    {error&&<p role="alert">{error}</p>}
  </>;
}

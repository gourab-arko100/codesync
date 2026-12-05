'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {loader} from '@monaco-editor/react';
import {useEffect,useState} from 'react';
import {compareReplay,loadReplay,loadReplayFrame} from '../../../../lib/collab-work/actions';

loader.config({paths:{vs:'/monaco/vs'}});
const Editor=dynamic(()=>import('@monaco-editor/react').then(module=>module.Editor),{ssr:false,loading:()=> <p role="status">Loading read-only editor…</p>});
const Diff=dynamic(()=>import('@monaco-editor/react').then(module=>module.DiffEditor),{ssr:false});
const languages:Record<string,string>={js:'javascript',jsx:'javascript',ts:'typescript',tsx:'typescript',py:'python',md:'markdown',html:'html',css:'css',json:'json',java:'java'};
type Timeline=NonNullable<Awaited<ReturnType<typeof loadReplay>>['data']>;
type Content=NonNullable<Awaited<ReturnType<typeof loadReplayFrame>>['data']>;
export function ReplayPanel({project,initial}:{project:string;initial:Timeline}){
  const [timeline,setTimeline]=useState(initial);
  const [index,setIndex]=useState(0);
  const [loaded,setLoaded]=useState<{frame:string;content:Content}>();
  const [base,setBase]=useState<{kind:'recorded'|'snapshot';id:string;path:string}>();
  const [comparison,setComparison]=useState<NonNullable<Awaited<ReturnType<typeof compareReplay>>['data']>>();
  const [playing,setPlaying]=useState(false);
  const [speed,setSpeed]=useState(1);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const frame=timeline.frames[index];
  const content=loaded?.frame===frame?.id?loaded?.content:undefined;
  const last=Math.max(0,timeline.frames.length-1);
  const filters=timeline.activeFilter;
  useEffect(()=>{
    if(!frame)return;
    let active=true;
    void loadReplayFrame(project,frame.kind,frame.id).then(result=>{
      if(!active)return;
      if(result.data)setLoaded({frame:frame.id,content:result.data});
      else {setError(result.error??'Checkpoint unavailable.');setPlaying(false);}
    }).catch(()=>{if(active){setError('Checkpoint load failed.');setPlaying(false);}});
    return ()=>{active=false;};
  },[project,frame]);
  useEffect(()=>{
    if(!playing||!content)return;
    const timer=window.setTimeout(()=>{
      if(index>=last)setPlaying(false);else setIndex(index+1);
    },1150/speed);
    return ()=>window.clearTimeout(timer);
  },[playing,index,last,speed,content]);
  async function query(value:unknown){
    setPlaying(false);setBusy(true);setError('');setComparison(undefined);
    try{
      const result=await loadReplay(project,value);
      if(result.data){setTimeline(result.data);setIndex(0);setLoaded(undefined);}
      else setError(result.error??'Replay history unavailable.');
    }catch{setError('Replay history could not be loaded.');}
    finally{setBusy(false);}
  }
  const seek=(next:number)=>{setComparison(undefined);setIndex(next);setPlaying(false);setError('');};
  return <section aria-label="Read-only code replay">
    <p>Playback advances between saved snapshots and recorded file checkpoints. Gaps represent unrecorded edits.</p><p className="muted">{timeline.storage.count} retained recorded checkpoints · {(timeline.storage.bytes/1024).toFixed(1)} KiB, excluding snapshot storage</p>
    <form className="work-controls" key={JSON.stringify(filters)} onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      const value=(key:string)=>String(form.get(key)??'').trim()||undefined;
      void query({lineage:value('lineage'),folder:value('folder'),snapshot:value('snapshot'),kind:value('kind'),from:value('from'),to:value('to'),page:1});
    }}>
      <label>File <select name="lineage" defaultValue={filters.lineage??''}><option value="">All recorded files</option>{timeline.choices.map(item=><option key={item.lineage} value={item.lineage}>{item.path}</option>)}</select></label>
      <label>Folder path <input name="folder" maxLength={240} defaultValue={filters.folder}/></label>
      <label>Checkpoint type <select name="kind" defaultValue={filters.kind??''}><option value="">All types</option><option value="recorded">Recorded save</option><option value="snapshot">Snapshot</option></select></label>
      <label>Snapshot <select name="snapshot" defaultValue={filters.snapshot??''}><option value="">All snapshots</option>{timeline.snapshots.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>From (UTC) <input type="date" name="from" defaultValue={filters.from}/></label><label>Through (UTC) <input type="date" name="to" defaultValue={filters.to}/></label>
      <button disabled={busy}>Load checkpoints</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {!frame&&<p className="muted">No retained checkpoints match these filters.</p>}
    {frame&&<>
      <div className="work-controls"><button onClick={()=>seek(0)} disabled={index===0}>Restart</button><button onClick={()=>seek(index-1)} disabled={index===0}>Previous checkpoint</button>
        <button onClick={()=>{if(!playing&&index===last)setIndex(0);setPlaying(!playing);}} disabled={last===0}>{playing?'Pause':'Play'}</button>
        <button onClick={()=>seek(index+1)} disabled={index>=last}>Next checkpoint</button>
        <label>Playback speed <select value={speed} onChange={event=>setSpeed(Number(event.target.value))}>{[0.5,1,2,4,8].map(value=><option key={value} value={value}>{value}×</option>)}</select></label>
        <label>Seek checkpoint <input aria-valuetext={frame.path+' · '+new Date(frame.at).toLocaleString()} type="range" min={0} max={last} value={index} onChange={event=>seek(Number(event.target.value))}/></label>
      </div>
      <div className="replay-markers" aria-label="Checkpoint markers">{timeline.frames.map((item,i)=><button key={item.kind+item.id} aria-pressed={index===i} onClick={()=>seek(i)}
        aria-label={(item.kind==='snapshot'?'Snapshot':'Recorded save')+' '+item.path+' '+new Date(item.at).toLocaleString()}>{item.kind==='snapshot'?'◆':'●'}</button>)}</div>
      <h2>{frame.path}</h2><p>{frame.kind==='snapshot'?'Snapshot · '+frame.name:'Recorded save'} · <time>{new Date(frame.at).toLocaleString()}</time> · {index+1}/{timeline.frames.length}</p>
      {frame.snapshot&&<Link href={'/projects/'+project+'/history?snapshot='+frame.snapshot}>Review snapshot restoration options</Link>}

      <div className="work-controls">
        <button onClick={()=>{setPlaying(false);setBase({id:frame.id,kind:frame.kind,path:frame.path});setComparison(undefined);}}>Pin as comparison base</button>
        {base&&<span>Base · {base.path} · {base.id.slice(0,8)}</span>}
        <button disabled={busy||!base||base.id===frame.id&&base.kind===frame.kind} onClick={async()=>{
          setPlaying(false);setBusy(true);setError('');setComparison(undefined);
          try{
            const result=await compareReplay(project,{from:base,to:{id:frame.id,kind:frame.kind}});
            if(result.data)setComparison(result.data);else setError(result.error??'Comparison failed.');
          }catch{setError('Comparison failed.');}finally{setBusy(false);}
        }}>Compare selected checkpoint</button>
        {comparison&&<button onClick={()=>setComparison(undefined)}>Close comparison</button>}
      </div>
      {comparison&&<section aria-label="Checkpoint comparison"><p>{comparison.left.path} → {comparison.right.path}</p>
        <Diff original={comparison.left.text} modified={comparison.right.text} height="460px"
          originalLanguage={languages[comparison.left.path.split('.').at(-1)??'']??'plaintext'}
          modifiedLanguage={languages[comparison.right.path.split('.').at(-1)??'']??'plaintext'}
          keepCurrentOriginalModel={false} keepCurrentModifiedModel={false}
          options={{readOnly:true,domReadOnly:true,originalEditable:false,minimap:{enabled:false}}}/></section>}
      {!content&&!error&&<p role="status">Loading checkpoint…</p>}
      {content&&(content.binary?<p>Binary snapshot metadata. Download is available in version history.</p>:
        <Editor key={frame.kind+frame.id} path={'inmemory://codesync/replay/'+frame.id} height="460px" theme="vs-dark" value={content.text}
          language={languages[content.path.split('.').at(-1)??'']??'plaintext'} keepCurrentModel={false}
          options={{readOnly:true,domReadOnly:true,minimap:{enabled:false},scrollBeyondLastLine:false}}/>)}
    </>}
    <div className="work-controls"><button disabled={busy||filters.page===1} onClick={()=>void query({...filters,page:filters.page-1})}>Newer checkpoint page</button>
      <button disabled={busy||!timeline.more} onClick={()=>void query({...filters,page:filters.page+1})}>Older checkpoint page</button></div>
  </section>;
}

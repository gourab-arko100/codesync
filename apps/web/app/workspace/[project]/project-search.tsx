'use client';
import {useEffect,useRef,useState} from 'react';
import {searchSnapshot,type SearchSource,type SearchHit} from './search-core';

export function ProjectSearch({project,onOpen}:{project:string;onOpen:(id:string,line:number)=>void}){
  const [term,setTerm]=useState('');
  const [content,setContent]=useState(true);
  const [matchCase,setCase]=useState(false);
  const [whole,setWhole]=useState(false);
  const [regex,setRegex]=useState(false);
  const [include,setInclude]=useState('');
  const [exclude,setExclude]=useState('');
  const [hits,setHits]=useState<SearchHit[]>([]);
  const [notice,setNotice]=useState('');
  const current=useRef<(()=>void)|undefined>(undefined);
  function cancel(){current.current?.();current.current=undefined;setNotice('Search cancelled.');}
  useEffect(()=>()=>current.current?.(),[]);
  async function start(){
    current.current?.();
    const controller=new AbortController();
    let worker:Worker|undefined;
    let url:string|undefined;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const dispose=()=>{controller.abort();clearTimeout(timer);worker?.terminate();if(url)URL.revokeObjectURL(url);};
    current.current=dispose;
    setHits([]);setNotice('Searching saved files…');
    try{
      const response=await fetch('/api/projects/'+project+'/search'+(content?'':'?names=1'),{signal:controller.signal,cache:'no-store'});
      if(!response.ok)throw new Error('The saved project could not be searched.');
      const data=await response.json() as {files:SearchSource[];limited:boolean};
      if(controller.signal.aborted)return;
      const source="self.onmessage=event=>{try{self.postMessage({value:("+searchSnapshot.toString()+")(event.data)});}catch(error){self.postMessage({error:String(error.message??error)});}};";
      url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
      worker=new Worker(url);
      worker.onmessage=event=>{
        if(controller.signal.aborted)return;
        dispose();current.current=undefined;
        if(event.data.error){setNotice(event.data.error);return;}
        setHits(event.data.value.hits);
        setNotice(event.data.value.hits.length+' matching lines'+(data.limited||event.data.value.truncated?' · limits reached':''));
      };
      worker.onerror=()=>{dispose();current.current=undefined;setNotice('Search could not start.');};
      timer=setTimeout(()=>{dispose();current.current=undefined;setNotice('Search timed out. Narrow the query or disable regex.');},1200);
      worker.postMessage({files:data.files,query:term,content,caseSensitive:matchCase,wholeWord:whole,regex,include,exclude});
    }catch(error){
      if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:'Search failed.');
      dispose();
      if(current.current===dispose)current.current=undefined;
    }
  }
  const grouped=new Map<string,SearchHit[]>();
  for(const hit of hits)grouped.set(hit.path,[...(grouped.get(hit.path)??[]),hit]);
  return <div className="work-panel ide-search"><h1>Project search</h1><p className="muted">Search uses saved text. Binary files, Trash and unsynchronized buffers are excluded.</p>
    <form onSubmit={event=>{event.preventDefault();void start();}}>
      <input aria-label="Search terms" placeholder="Search terms" value={term} maxLength={140} onChange={e=>setTerm(e.target.value)}/>
      <div className="search-options"><label><input type="checkbox" checked={content} onChange={e=>setContent(e.target.checked)}/> File contents</label>
        <label><input type="checkbox" checked={matchCase} onChange={e=>setCase(e.target.checked)}/> Match case</label>
        <label><input type="checkbox" checked={whole} onChange={e=>setWhole(e.target.checked)}/> Whole word</label>
        <label><input type="checkbox" checked={regex} onChange={e=>setRegex(e.target.checked)}/> Regex</label></div>
      <div className="search-options"><input aria-label="Include paths" placeholder="Include path fragments" value={include} maxLength={160} onChange={e=>setInclude(e.target.value)}/>
        <input aria-label="Exclude paths" placeholder="Exclude path fragments" value={exclude} maxLength={160} onChange={e=>setExclude(e.target.value)}/></div>
      <div className="dashboard-views"><button className="button small" disabled={!term.trim()}>Search</button><button className="button secondary small" type="button" onClick={cancel}>Cancel search</button></div>
    </form><p role="status">{notice}</p>
    {[...grouped].map(([path,results])=><section key={path}><h2>{path}</h2>{results.map(hit=><button key={hit.id+':'+hit.line} title={path+':'+hit.line} className="search-hit" onClick={()=>onOpen(hit.id,hit.line)}>
      <span>{hit.line}:{hit.column}</span><code>{hit.preview.slice(0,hit.start)}<mark>{hit.preview.slice(hit.start,hit.start+hit.length)}</mark>{hit.preview.slice(hit.start+hit.length)}</code>
    </button>)}</section>)}
  </div>;
}

'use client';

import dynamic from 'next/dynamic';
import {loader} from '@monaco-editor/react';
import {useState} from 'react';

loader.config({paths:{vs:'/monaco/vs'}});
const Diff=dynamic(()=>import('@monaco-editor/react').then(module=>module.DiffEditor),{ssr:false});
export type EditTarget={original:string;language:string;apply:(code:string,replace:boolean)=>string|undefined};
export function Suggestion({code,target}:{code:string;target:EditTarget}){
  const [mode,setMode]=useState<'insert'|'replace'>();
  const [error,setError]=useState('');
  if(!mode)return <div className="work-controls"><button onClick={()=>setMode('insert')}>Preview insertion</button>
    {target.original&&<button onClick={()=>setMode('replace')}>Preview replacement</button>}</div>;
  return <section className="work-card" aria-label="Suggested change">
    <p>{mode==='replace'?'Replace the captured selection':'Insert at the captured cursor'}</p>
    <Diff theme="vs-dark" height="240px" language={target.language} original={mode==='replace'?target.original:''} modified={code}
      options={{readOnly:true,originalEditable:false,renderSideBySide:false,minimap:{enabled:false}}}/>
    <div className="work-controls"><button onClick={()=>{
      if(!window.confirm('Apply this exact preview to the collaborative editor?'))return;
      const failure=target.apply(code,mode==='replace');
      if(failure)setError(failure);else{setError('');setMode(undefined);}
    }}>Confirm and apply</button><button onClick={()=>{setMode(undefined);setError('');}}>Cancel change</button></div>
    {error&&<p role="alert">{error}</p>}
  </section>;
}

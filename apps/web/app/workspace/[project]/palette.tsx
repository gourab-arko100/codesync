'use client';
import {useEffect,useRef,useState} from 'react';

export type PaletteItem={id:string;label:string;description?:string;shortcut?:string;run:()=>void};
export function Palette({title,items,close}:{title:string;items:PaletteItem[];close:()=>void}){
  const [query,setQuery]=useState('');
  const [index,setIndex]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const matches=items.filter(item=>(item.label+' '+(item.description??'')).toLowerCase().includes(query.trim().toLowerCase())).slice(0,50);
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    dialog.current?.showModal();input.current?.focus();
    return()=>previous?.focus();
  },[]);
  function invoke(item:PaletteItem){close();queueMicrotask(item.run);}
  return <dialog ref={dialog} className="ide-palette" onCancel={close} aria-label={title}>
    <header><strong>{title}</strong><button type="button" onClick={close}>Close</button></header>
    <input ref={input} aria-label={title} value={query} placeholder="Type to search…" onChange={event=>{setQuery(event.target.value);setIndex(0);}}
      onKeyDown={event=>{
        if(!matches.length)return;
        if(event.key==='ArrowDown'){event.preventDefault();setIndex(i=>Math.min(matches.length-1,i+1));}
        if(event.key==='ArrowUp'){event.preventDefault();setIndex(i=>Math.max(0,i-1));}
        if(event.key==='Enter'){event.preventDefault();invoke(matches[Math.min(matches.length-1,index)]);}
      }}/>
    <ul>{matches.map((item,i)=><li key={item.id}><button className={i===index?'current':''} onClick={()=>invoke(item)}>
      <span><strong>{item.label}</strong>{item.description&&<small>{item.description}</small>}</span>
      {item.shortcut&&<kbd>{item.shortcut}</kbd>}</button></li>)}</ul>
    {!matches.length&&<p className="muted">No matches.</p>}
  </dialog>;
}

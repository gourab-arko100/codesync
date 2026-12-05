'use client';

import {useState} from 'react';
import {ChevronDown,ChevronRight,FileCode2,FileImage,Folder,MoreHorizontal} from 'lucide-react';
import {within} from '@codesync/shared';

export type Entry={id:string;path:string;kind:'file'|'folder';mime?:string|null};
const parent=(path:string)=>path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';
const basename=(path:string)=>path.split('/').at(-1)??path;

export function Explorer({entries,query,editable,selected,onSelect,mutate,exportZip,onFolder}:{
  entries:Entry[];query:string;editable:boolean;selected?:string;
  onSelect:(id:string)=>void;mutate:(op:unknown,done?:()=>void)=>void;
  exportZip:(folder?:string,selected?:string[])=>void;onFolder:(path:string)=>void;
}) {
  const [expanded,setExpanded]=useState<string[]>([]);
  const [menu,setMenu]=useState<string>();
  const [checked,setChecked]=useState<string[]>([]);
  const visible=entries.filter(entry=>!query||entry.path.toLowerCase().includes(query.toLowerCase()));
  const files=entries.filter(entry=>entry.kind==='file'&&checked.includes(entry.id));
  function move(node:Entry,target:string) {
    if (!editable || (node.kind==='folder'&&within(target,node.path))) return;
    const path=(target?target+'/':'')+basename(node.path);
    if(path!==node.path) mutate(node.kind==='folder'?{type:'folder.move',id:node.id,path}:{type:'file.rename',file:node.id,path});
  }
  const drop=(event:React.DragEvent,target:string)=>{
    event.preventDefault();event.stopPropagation();
    const node=entries.find(item=>item.id===event.dataTransfer.getData('application/x-codesync-entry'));
    if(node) move(node,target);
  };
  function render(node:Entry):React.ReactNode {
    const folder=node.kind==='folder';
    const open=expanded.includes(node.id);
    const Icon=folder?Folder:node.mime?.startsWith('image/')?FileImage:FileCode2;
    const activate=()=>{
      if(!folder){onSelect(node.id);return;}
      setExpanded(value=>open?value.filter(id=>id!==node.id):[...value,node.id]);
      onFolder(node.path);
    };
    const action=(kind:'move'|'duplicate')=>{
      const path=window.prompt(kind==='move'?'New path':'Copy to path',node.path);
      if(!path||path===node.path)return;
      mutate(folder?{type:'folder.'+kind,id:node.id,path}:{type:kind==='move'?'file.rename':'file.duplicate',file:node.id,path});
      setMenu(undefined);
    };
    return <li key={node.id} onContextMenu={event=>{event.preventDefault();event.stopPropagation();setMenu(node.id);}}
      onDragOver={folder&&editable?event=>event.preventDefault():undefined}
      onDrop={folder&&editable?event=>drop(event,node.path):undefined}>
      <div className="explorer-row">
        {!folder&&editable&&<input aria-label={'Select '+node.path} type="checkbox" checked={checked.includes(node.id)} onChange={e=>{
          const checkedNow=e.target.checked;
          setChecked(list=>checkedNow?[...list,node.id]:list.filter(id=>id!==node.id));
        }}/>}
        <button type="button" draggable={editable} onDragStart={event=>event.dataTransfer.setData('application/x-codesync-entry',node.id)}
          aria-expanded={folder?open:undefined} aria-pressed={folder?undefined:selected===node.id} onClick={activate}>
          {folder&&(open?<ChevronDown size={13}/>:<ChevronRight size={13}/>)}<Icon size={15}/>{query?node.path:basename(node.path)}
        </button>
        {(folder||editable)&&<button type="button" aria-label={'Actions for '+node.path} aria-expanded={menu===node.id} onClick={()=>setMenu(menu===node.id?undefined:node.id)}><MoreHorizontal size={15}/></button>}
      </div>
      {menu===node.id&&<div className="explorer-menu">
        {editable&&<><button onClick={()=>action('move')}>Rename / move</button><button onClick={()=>action('duplicate')}>Duplicate</button>
          <button onClick={()=>{if(window.confirm('Move '+node.path+' to Trash?'))mutate(folder?{type:'folder.delete',id:node.id}:{type:'file.delete',file:node.id});setMenu(undefined);}}>Move to Trash</button></>}
        {folder&&<button onClick={()=>exportZip(node.id)}>Download folder ZIP</button>}
      </div>}
      {folder&&open&&!query&&<ul>{entries.filter(child=>parent(child.path)===node.path).map(render)}</ul>}
    </li>;
  }
  function organize(operation:'move'|'duplicate') {
    const destination=window.prompt('Destination folder path, or leave blank for project root','');
    if(destination!==null)mutate({type:'file.bulkOrganize',operation,ids:files.map(file=>file.id),destination},()=>setChecked([]));
  }
  return <>
    {files.length>0&&editable&&<div className="explorer-row"><button onClick={()=>organize('move')}>Move selected</button><button onClick={()=>organize('duplicate')}>Copy selected</button></div>}
    {files.length>0&&<button onClick={()=>exportZip(undefined,files.map(file=>file.id))}>Download selected ZIP</button>}
    {files.length>0&&editable&&<button onClick={()=>{if(window.confirm('Move '+files.length+' files to Trash?'))mutate({type:'file.bulkDelete',ids:files.map(file=>file.id)},()=>setChecked([]));}}>Trash selected ({files.length})</button>}
    {editable&&<button type="button" className="explorer-root" onClick={()=>onFolder('')} onDragOver={event=>event.preventDefault()} onDrop={event=>drop(event,'')}>Project root</button>}
    <ul className="nested-explorer">{visible.filter(node=>query||!parent(node.path)).map(render)}</ul>
  </>;
}

'use client';
import {useState,useTransition} from 'react';
import {defaultEditorPreferences,type EditorPreferences} from '@codesync/shared';
import {saveEditorSettings} from '../../lib/project-management';

export function EditorSettings({value,onChange}:{value:EditorPreferences;onChange:(settings:EditorPreferences)=>void}) {
  const [notice,setNotice]=useState('');
  const [pending,start]=useTransition();
  function set<K extends keyof EditorPreferences>(key:K,data:EditorPreferences[K]){onChange({...value,[key]:data});}
  function option<K extends keyof EditorPreferences>(key:K,label:string,choices:EditorPreferences[K][]){
    return <label key={key}>{label}<div className="setting-row"><select value={String(value[key])} onChange={e=>set(key,e.target.value as EditorPreferences[K])}>
      {choices.map(item=><option key={String(item)} value={String(item)}>{String(item)}</option>)}</select>
      <button type="button" className="button secondary small" onClick={()=>set(key,defaultEditorPreferences[key])}>Reset</button></div></label>;
  }
  function number(key:'fontSize'|'lineHeight'|'tabSize',label:string,min:number,max:number){
    return <label>{label}<div className="setting-row"><input type="range" min={min} max={max} value={value[key]} onChange={e=>set(key,Number(e.target.value))}/>
      <output>{value[key]}</output><button type="button" className="button secondary small" onClick={()=>set(key,defaultEditorPreferences[key])}>Reset</button></div></label>;
  }
  return <div className="editor-settings">
    {option('theme','Theme',['dark','light','system','hc-black','hc-light'])}{option('font','Font',['monospace','Consolas','Cascadia Code','JetBrains Mono'])}
    {number('fontSize','Font size',10,30)}{number('lineHeight','Line height',15,46)}{number('tabSize','Tab size',1,8)}
    {option('indent','Indentation',['spaces','tabs'])}{option('wrap','Word wrap',['off','on'])}{option('numbers','Line numbers',['on','off','relative'])}
    {option('whitespace','Whitespace',['none','boundary','selection','all'])}{option('brackets','Auto-closing brackets',['languageDefined','always','beforeWhitespace','never'])}
    {option('cursor','Cursor',['line','block','underline'])}<label className="setting-check"><input type="checkbox" checked={value.minimap} onChange={e=>set('minimap',e.target.checked)}/> Minimap</label>
    <pre aria-label="Editor typography preview" style={{fontFamily:value.font+' , monospace',fontSize:value.fontSize,lineHeight:value.lineHeight,whiteSpace:value.wrap==='on'?'pre-wrap':'pre',overflow:'auto'}}>{'function greet(name) {\n'+(value.indent==='spaces'?' '.repeat(value.tabSize):'\t')+'return "Hello, " + name;\n}'}</pre>
    <div className="dashboard-views"><button className="button small" disabled={pending} onClick={()=>start(async()=>{
      try{const result=await saveEditorSettings(value);setNotice(result.error??'Editor settings saved.');}
      catch{setNotice('Editor settings could not be saved.');}
    })}>Save across devices</button><button className="button secondary small" onClick={()=>onChange({...defaultEditorPreferences})}>Restore defaults</button></div>
    <p role="status">{notice}</p>
  </div>;
}

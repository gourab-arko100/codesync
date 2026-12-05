'use client';

import dynamic from 'next/dynamic';
import {loader} from '@monaco-editor/react';

loader.config({paths:{vs:'/monaco/vs'}});
const Editor=dynamic(()=>import('@monaco-editor/react').then(module=>module.Editor),{ssr:false,loading:()=> <p>Loading submitted source…</p>});
export function SubmittedSource({path,text,line}:{path:string;text:string;line:number}){
  const extension=path.split('.').at(-1);
  const languages:Record<string,string>={ts:'typescript',tsx:'typescript',js:'javascript',jsx:'javascript',md:'markdown',json:'json',css:'css',html:'html',py:'python',sql:'sql'};
  return <Editor height="380px" defaultLanguage={languages[extension??'']??'plaintext'} value={text} onMount={editor=>{editor.setPosition({lineNumber:line,column:1});editor.revealLineInCenter(line);}}
    options={{readOnly:true,domReadOnly:true,automaticLayout:true,minimap:{enabled:false},wordWrap:'on',ariaLabel:'Submitted source file'}}/>;
}

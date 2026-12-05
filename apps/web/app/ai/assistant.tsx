'use client';

import Link from 'next/link';
import {useEffect,useState} from 'react';
import {listAi,readConversation,updateAi} from '../../lib/ai/actions';
import {actions,type Scope} from '../../lib/ai/contracts';
import {ContextPicker,ReviewRequest} from './review';
import {Suggestion,type EditTarget} from './suggestion';

type Listing=NonNullable<Awaited<ReturnType<typeof listAi>>['data']>;
type Message={role:'user'|'assistant';body:string};
export type AssistantSeed={action?:typeof actions[number];file?:string;selection?:Scope['selection'];buffer?:Scope['buffer'];diagnostics?:string;target?:EditTarget};
const copy=(value:string)=>void navigator.clipboard.writeText(value).catch(()=>{});
function ResponseText({body,target}:{body:string;target?:EditTarget}){
  const sections=body.split(/(```[^\n]*\n[\s\S]*?```)/g);
  return <>{sections.map((section,index)=>{
    if(!section.startsWith('```'))return <p className="work-body" key={index}>{section}</p>;
    const newline=section.indexOf('\n');
    const code=section.slice(newline+1,-3);
    const tokens=code.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:const|let|async|await|class|function|def|return|if|else|for|while|import|export|new|throw|null|true|false)\b)/g);
    return <section className="work-card" key={index}><p>{section.slice(3,newline)||'Code'} <button onClick={()=>copy(code)}>Copy code</button></p>
      <pre className="work-version"><code>{tokens.map((token,i)=>i%2?<span className="ai-token" key={i}>{token}</span>:token)}</code></pre>
      {target&&<Suggestion code={code} target={target}/>}
    </section>;
  })}</>;
}
export function Assistant({project,initial,seed={},compact=false}:{project?:string;initial?:Listing;seed?:AssistantSeed;compact?:boolean}){
  const [list,setList]=useState(initial);
  const [page,setPage]=useState(1);
  const [conversation,setConversation]=useState('');
  const [turnPage,setTurnPage]=useState(1);
  const [olderTurns,setOlderTurns]=useState(false);
  const [messages,setMessages]=useState<Message[]>([]);
  const [reply,setReply]=useState('');
  const [complete,setComplete]=useState(false);
  const [issue,setIssue]=useState('');
  const [action,setAction]=useState<(typeof actions)[number]>(seed.action??actions[0]);
  const [prompt,setPrompt]=useState(seed.action?seed.action+' and explain your reasoning briefly.':'');
  const [context,setContext]=useState<Scope>({project,files:seed.file&&seed.action==='Explain file'&&!seed.buffer?[seed.file]:[],folders:[],structure:false,description:false,
    selection:seed.action==='Explain file'?undefined:seed.selection,buffer:seed.action==='Explain file'?seed.buffer:undefined,diagnostics:seed.diagnostics});
  const onChange=(value:Scope)=>setContext(value);
  async function refresh(next=page){
    const result=await listAi(project,next);
    if(result.data){setList(result.data);setPage(next);}
    else setIssue(result.error??'AI history unavailable.');
  }
  useEffect(()=>{
    if(initial)return;
    let active=true;
    void listAi(project).then(result=>{if(active){if(result.data)setList(result.data);else setIssue(result.error??'AI unavailable.');}});
    return ()=>{active=false;};
  },[project,initial]);
  async function open(id:string,turns=1){
    const result=await readConversation(id,turns);
    if(result.data){setConversation(id);setMessages(result.data.messages);setTurnPage(turns);setOlderTurns(result.data.more);setReply('');}
    else setIssue(result.error??'Conversation unavailable.');
  }
  const eligible=list?.usage.settings.enabled&&list.usage.settings.configured;
  return <section aria-label="AI coding assistant">
    {compact?<div className="work-controls"><Link href={'/ai'+(project?'?project='+project:'')}>Open full assistant</Link><Link href={'/viva'+(project?'?project='+project:'')}>Viva practice</Link></div>:
      <div className="work-controls"><ProjectChooser path="/ai" choices={list?.choices??[]} project={project}/><Link href={'/viva'+(project?'?project='+project:'')}>Viva practice</Link><Link href="/ai/settings">AI privacy</Link></div>}
    {issue&&<p role="alert">{issue}</p>}
    {!list&&!issue&&<p role="status">Loading AI workspace…</p>}
    {list&&<>
      <p className="muted">Your requests used today {list.usage.total.daily}/{list.usage.settings.daily} · This month {list.usage.total.monthly}/{list.usage.settings.monthly}</p>
      {!eligible&&<p role="status">Gemini is disabled, restricted, or unconfigured. Saved history remains available.</p>}
      <details open={!compact}><summary>Private conversations</summary>
        <button onClick={()=>{setConversation('');setReply('');setMessages([]);setPrompt('');}}>New conversation</button>
        <ul className="plain-list">{list.conversations.map(row=><li key={row.id}><button aria-pressed={conversation===row.id} onClick={()=>void open(row.id)}>{row.title}</button></li>)}</ul>
        <div className="work-controls"><button disabled={page===1} onClick={()=>void refresh(page-1)}>Previous</button><button disabled={!list.more} onClick={()=>void refresh(page+1)}>Next</button></div>
      </details>
      {conversation&&<form className="work-controls" onSubmit={async event=>{
        event.preventDefault();
        const result=await updateAi({type:'rename-conversation',id:conversation,title:new FormData(event.currentTarget).get('title')});
        if(result.error)setIssue(result.error);else await refresh();
      }}>
        <label>Conversation title <input name="title" required maxLength={100} defaultValue={list.conversations.find(row=>row.id===conversation)?.title} key={conversation}/></label>
        <button>Rename</button><button type="button" onClick={async()=>{
          if(!window.confirm('Delete this private conversation?'))return;
          const result=await updateAi({type:'delete-conversation',id:conversation});
          if(result.error)setIssue(result.error);else{setConversation('');setMessages([]);setReply('');await refresh();}
        }}>Delete conversation</button>
      </form>}
      {conversation&&(olderTurns||turnPage>1)&&<div className="work-controls" aria-label="Conversation pages"><button disabled={turnPage===1} onClick={()=>void open(conversation,turnPage-1)}>Newer messages</button><button disabled={!olderTurns} onClick={()=>void open(conversation,turnPage+1)}>Older messages</button></div>}
      <div className="ai-history" aria-label="Conversation messages">
        {messages.map((message,i)=><article className="work-card" key={i}><strong>{message.role==='user'?'You':'Gemini'}</strong><button onClick={()=>copy(message.body)}>Copy response</button><ResponseText body={message.body} target={message.role==='assistant'?seed.target:undefined}/></article>)}
        {reply&&<article className="work-card" aria-label="Streaming response"><strong>Gemini</strong><button onClick={()=>copy(reply)}>Copy response</button><ResponseText body={reply} target={complete?seed.target:undefined}/></article>}
      </div>
      <div className="work-form">
        <label>Action <select value={action} onChange={event=>setAction(event.target.value as typeof action)}>{actions.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Request <textarea maxLength={4000} value={prompt} onChange={event=>setPrompt(event.target.value)}/></label>
        <ContextPicker project={project} files={list.files} value={context} onChange={onChange} selection={seed.selection} buffer={seed.buffer} diagnostics={seed.diagnostics}/>
      </div>
      <ReviewRequest draft={{feature:'coding',scope:context,conversation:conversation||undefined,action,prompt}} ready={Boolean(eligible&&prompt.trim())}
        onStart={()=>{setReply('');setComplete(false);}} onDelta={text=>setReply(last=>last+text)} onDone={result=>{
          if(result.conversation)void open(result.conversation);
          else setComplete(true);
          void refresh();
        }}/>
    </>}
  </section>;
}

export function ProjectChooser({path,choices,project}:{path:string;choices:{id:string;name:string}[];project?:string}){
  return <form action={path} className="work-controls"><label>Project <select name="project" defaultValue={project??''}><option value="">General practice</option>
    {choices.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button>Open</button></form>;
}

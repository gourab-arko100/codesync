'use client';
import {memo,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { messageEmojis,messageLanguages } from '@codesync/shared';
import type {ChatCommand} from '@codesync/db';
import { MessagingHttpError,messagingFetch,useConversation,type ChatInfo,type ChatMessage,type ChatPage,type SendDraft,type SharedDraft } from './client';

type Attachment=ChatMessage['attachments'][number];
const attachUrl=(conversation:string,id:string,preview=false)=>'/api/messaging/attachments?'+new URLSearchParams({conversation,id,...(preview?{preview:'1'}:{})});
const imageTypes=['image/png','image/jpeg','image/webp','image/gif'];
const Snippet=memo(function Snippet({text,language}:{text:string;language?:string|null}) {
  const segments=language&&language!=='plain' ? text.split(/(\/\/[^\n]*|#[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:const|let|function|return|class|async|await|if|else|try|import|from|def|for|while|print|select|where|true|false|null)\b|\b\d+(?:\.\d+)?\b)/g):[text];
  return <div className="chat-snippet"><div><span>{language??'plain'}</span><button onClick={()=>void navigator.clipboard.writeText(text).catch(()=>{})}>Copy code</button></div>
    <pre><code>{segments.map((part,i)=><span key={i} className={i%2?'chat-token':undefined}>{part}</span>)}</code></pre></div>;
});
function Mentions({text,participants}:{text:string;participants:ChatInfo['participants']}) {
  const names=new Set(participants.map(participant=>participant.username).filter(Boolean));
  return <p className="chat-body">{text.split(/(@[a-z][a-z0-9_]{2,23}\b|`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part,i)=>{
    if(part.startsWith('@')&&names.has(part.slice(1)))return <mark key={i}>{part}</mark>;
    if(i%2&&part.startsWith('`'))return <code key={i}>{part.slice(1,-1)}</code>;
    if(i%2&&part.startsWith('**'))return <strong key={i}>{part.slice(2,-2)}</strong>;
    return part;
  })}</p>;
}
function Avatar({name,url}:{name:string;url?:string|null}) {
  return url&&/^https:\/\//i.test(url)?<Image className="chat-avatar" unoptimized width={30} height={30} alt="" src={url}/>:
    <span className="chat-avatar chat-initial" aria-hidden="true">{name.slice(0,1).toUpperCase()}</span>;
}

export function ChatPanel({conversation,user,compact=false,shared,onChange,panelWidth,onPanelWidth}:{
  conversation:string; user:string; compact?:boolean; shared?:SharedDraft; onChange?:()=>void; panelWidth?:number; onPanelWidth?:(width:number)=>void;
}) {
  const [info,setInfo]=useState<ChatInfo>();
  const [formError,setFormError]=useState('');
  const [body,setBody]=useState('');
  const [snippet,setSnippet]=useState('');
  const [snippetOpen,setSnippetOpen]=useState(false);
  const [language,setLanguage]=useState<NonNullable<SendDraft['language']>>('plain');
  const [reference,setReference]=useState<{id:string;line?:number;label:string}>();
  const [attached,setAttached]=useState<Attachment[]>([]);
  const [progress,setProgress]=useState<number>();
  const [reply,setReply]=useState<ChatMessage>();
  const [editing,setEditing]=useState<string>();
  const [emoji,setEmoji]=useState(false);
  const [menu,setMenu]=useState<string>();
  const [search,setSearch]=useState('');
  const [searchSize,setSearchSize]=useState(30);
  const [filtered,setFiltered]=useState<ChatPage>();
  const [details,setDetails]=useState<'members'|'pins'|'attachments'>('members');
  const [detailRows,setDetailRows]=useState<ChatMessage[]>([]);
  const [historyBusy,setHistoryBusy]=useState(false);
  const [width,setWidth]=useState(380);
  const uploader=useRef<XMLHttpRequest|undefined>(undefined);
  const composer=useRef<HTMLTextAreaElement>(null);
  const log=useRef<HTMLDivElement>(null);
  const olderAnchor=useRef<{id:string;top:number}|undefined>(undefined);
  function scrollLatest(){if(log.current)log.current.scrollTop=log.current.scrollHeight;}
  const lastReceipt=useRef(0);
  const shareTag=useRef<string|undefined>(undefined);
  const live=useConversation(conversation,info?.request==='accepted');
  const {reload}=live;
  const loadInfo=useCallback(async(signal?:AbortSignal)=>{
    try{setInfo(await messagingFetch<ChatInfo>({conversation,info:'1'},undefined,signal));}
    catch(error){
      if(signal?.aborted)return;
      if(error instanceof MessagingHttpError&&[401,403,404].includes(error.status))setInfo(undefined);
      setFormError(error instanceof Error?error.message:'Could not open conversation.');
    }
  },[conversation]);
  useEffect(()=>{
    const controller=new AbortController();
    const initial=setTimeout(()=>void loadInfo(controller.signal),0);
    const timer=setInterval(()=>{if(!document.hidden)void loadInfo(controller.signal);},15000);
    return ()=>{controller.abort();clearTimeout(initial);clearInterval(timer);uploader.current?.abort();};
  },[loadInfo]);
  useEffect(()=>{
    if(!shared?.tag||shared.tag===shareTag.current)return;
    shareTag.current=shared.tag;
    const timer=setTimeout(()=>{
      if(shared.body)setBody(value=>value?value+'\n'+shared.body:shared.body??'');
      if(shared.snippet){setSnippet(shared.snippet);setSnippetOpen(true);setLanguage(shared.language??'plain');}
      if(shared.reference)setReference({id:shared.reference,label:shared.body??'Project file',line:shared.referenceLine});
      composer.current?.focus();
    },0);
    return()=>clearTimeout(timer);
  },[shared]);
  const latest=live.page?.messages.at(-1)?.sequence??0;
  useEffect(()=>{
    if(!latest||latest<=lastReceipt.current||search.trim())return;
    const timer=setTimeout(()=>{
      if(document.hidden)return;
      lastReceipt.current=latest;
      void messagingFetch({}, {type:'read',conversation,sequence:latest}).then(()=>onChange?.(),()=>{lastReceipt.current=0;});
    },550);
    return ()=>clearTimeout(timer);
  },[conversation,latest,onChange,search]);
  useEffect(()=>{
    const controller=new AbortController();
    const value=search.trim();
    if(value.length<2)return;
    const timer=setTimeout(()=>{
      void messagingFetch<ChatPage>({conversation,search:value,windowSize:String(searchSize)},undefined,controller.signal).then(setFiltered,
        error=>{if(!controller.signal.aborted)setFormError(String(error));});
    },300);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[conversation,search,searchSize,live.page?.revision]);
  useEffect(()=>{
    if(details==='members')return;
    const controller=new AbortController();
    void messagingFetch<ChatPage>({conversation,view:details},undefined,controller.signal).then(page=>setDetailRows(page.messages),
      error=>{if(!controller.signal.aborted)setFormError(String(error));});
    return ()=>controller.abort();
  },[details,conversation,live.page?.revision]);
  const action=async(command:ChatCommand)=>{
    setFormError('');
    try{await messagingFetch({},command);await Promise.all([reload(),loadInfo()]);onChange?.();return true;}
    catch(error){setFormError(error instanceof Error?error.message:'Could not update conversation.');return false;}
  };
  function selectAttachment(file:File) {
    if(uploader.current||attached.length>=4){setFormError('Wait for the upload or remove an attachment.');return;}
    if(file.size>3*1024*1024){setFormError('Attachments are limited to 3 MiB.');return;}
    const request=new XMLHttpRequest();
    uploader.current=request;setProgress(0);setFormError('');
    request.open('POST','/api/messaging/attachments?'+new URLSearchParams({conversation,name:file.name}));
    request.responseType='json';
    request.upload.onprogress=event=>{if(event.lengthComputable)setProgress(Math.round(event.loaded*100/event.total));};
    const finish=()=>{uploader.current=undefined;setProgress(undefined);};
    request.onload=()=>{finish();if(request.status>=400)setFormError(request.response?.error??'Upload failed.');else setAttached(items=>[...items,request.response]);};
    request.onabort=()=>{finish();setFormError('Upload cancelled.');};
    request.onerror=()=>{finish();setFormError('Upload failed.');};request.send(file);
  }
  async function removeAttachment(id:string) {
    try{
      const response=await fetch(attachUrl(conversation,id),{method:'DELETE'});
      if(!response.ok)throw new Error('Attachment could not be removed.');
      setAttached(items=>items.filter(item=>item.id!==id));
    }catch(error){setFormError(String(error));}
  }
  async function submit() {
    if(progress!==undefined||body.length>4000||snippet.length>6000)return;
    if(editing){
      if(body.trim()&&await action({type:'edit',conversation,message:editing,body})){setEditing(undefined);setBody('');}
      return;
    }
    if(!body.trim()&&!snippet&&!reference&&!attached.length)return;
    const draft:SendDraft={conversation,nonce:crypto.randomUUID(),body,reply:reply?.id,snippet:snippet||undefined,language,
      reference:reference?.id,referenceLine:reference?.line,attachments:attached.map(item=>item.id)};
    setBody('');setSnippet('');setSnippetOpen(false);setReply(undefined);setReference(undefined);setAttached([]);
    await live.submit(draft);
    scrollLatest();
    onChange?.();
  }
  function attachment(item:Attachment) {
    return <div className="chat-attachment" key={item.id}>
      {imageTypes.includes(item.mime)&&<Image unoptimized width={176} height={120} loading="lazy" src={attachUrl(conversation,item.id,true)} alt={item.name}/>}
      <a href={attachUrl(conversation,item.id)} download>{item.name}</a><small>{Math.ceil(item.size/1024)} KiB</small>
    </div>;
  }
  function renderMessage(message:ChatMessage,index:number,messages:ChatMessage[]) {
    const prior=messages[index-1];
    const day=new Date(message.createdAt).toLocaleDateString();
    const newDay=!prior||new Date(prior.createdAt).toLocaleDateString()!==day;
    const grouped=prior?.author===message.author&&!newDay;
    const mine=message.author===user;
    const seen=live.page?.receipts.filter(receipt=>receipt.sequence>=message.sequence).length??0;
    return <div key={message.id} data-chat-message={message.id}>
      {newDay&&<div className="chat-date">{day}</div>}
      <article className={'chat-message'+(grouped?' grouped':'')}>
        {grouped?<span/>:<Avatar name={message.displayName} url={message.avatar}/>}
        <div>
          <header>{!grouped&&<strong>{message.displayName}{message.username&&<small> @{message.username}</small>}</strong>}
            <time>{new Date(message.createdAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time>
            {message.editedAt&&!message.deletedAt&&<small>edited</small>}{message.pinnedAt&&<small>Pinned</small>}
          </header>
          {message.deletedAt?<p className="muted">Message deleted</p>:<>
            {message.replyId&&<blockquote>{message.replyBody||'Original message unavailable'}</blockquote>}
            {message.body&&(info?.project&&(message.body.startsWith('/projects/'+info.project+'/tasks?task=')&&/^[0-9a-f-]{36}$/i.test(message.body.split('=').at(-1)??'')||message.body.startsWith('/projects/'+info.project+'/reviews?review=')&&/^[0-9a-f-]{36}(?:&thread=[0-9a-f-]{36})?$/i.test(message.body.split('?review=')[1]??''))
              ?<Link className="chat-reference" href={message.body}>{message.body.includes('/reviews?review=')?'Open code review':'Open project task'}</Link>
              :<Mentions text={message.body} participants={info?.participants??[]}/>)}
            {message.snippet&&<Snippet text={message.snippet} language={message.language}/>}
            {message.reference&&info?.project&&<Link className="chat-reference" href={'/workspace/'+info.project+'?file='+message.reference+(message.referenceLine?'&line='+message.referenceLine:'')}>
              {message.referencePath}{message.referenceLine?':'+message.referenceLine:''}</Link>}
            {message.attachments.map(attachment)}
            <div className="chat-reactions">{messageEmojis.filter(e=>message.reactions.some(r=>r.emoji===e)).map(e=>
              <button key={e} onClick={()=>void action({type:'react',conversation,message:message.id,emoji:e,enabled:!message.reactions.some(r=>r.user===user&&r.emoji===e)})}>
                {e} {message.reactions.filter(r=>r.emoji===e).length}</button>)}</div>
            <div className="chat-message-actions">
              <button onClick={()=>{setReply(message);composer.current?.focus();}}>Reply</button>
              <button aria-expanded={menu===message.id} aria-label={'Actions for message '+message.sequence} onClick={()=>setMenu(menu===message.id?undefined:message.id)}>More</button>
              {mine&&seen>0&&<small>{seen===1?'Read':'Read by '+seen}</small>}
            </div>
            {menu===message.id&&<div className="chat-message-menu">
              {messageEmojis.map(e=><button key={e} aria-label={'React '+e} onClick={()=>void action({type:'react',conversation,message:message.id,emoji:e,enabled:!message.reactions.some(r=>r.user===user&&r.emoji===e)})}>{e}</button>)}
              {mine&&<><button onClick={()=>{setEditing(message.id);setBody(message.body);setMenu(undefined);composer.current?.focus();}}>Edit</button>
              <button onClick={()=>{if(window.confirm('Delete this message?'))void action({type:'delete',conversation,message:message.id});}}>Delete</button></>}
              {info?.role!=='viewer'&&<button onClick={()=>void action({type:'pin',conversation,message:message.id,enabled:!message.pinnedAt})}>{message.pinnedAt?'Unpin':'Pin'}</button>}
              {!mine&&<button onClick={()=>{const reason=window.prompt('Reason for reporting this message');if(reason&&reason.trim().length>=3)void action({type:'report',conversation,message:message.id,reason});}}>Report</button>}
            </div>}
          </>}
        </div>
      </article>
    </div>;
  }
  const messages=useMemo(()=>search.trim().length>=2?filtered?.messages??[]:live.page?.messages??[],[search,filtered?.messages,live.page?.messages]);
  useLayoutEffect(()=>{
    const anchor=olderAnchor.current;
    const container=log.current;
    if(!anchor||!container||historyBusy)return;
    const node=container.querySelector<HTMLElement>('[data-chat-message="'+CSS.escape(anchor.id)+'"]');
    if(node)container.scrollTop+=node.getBoundingClientRect().top-anchor.top;
    olderAnchor.current=undefined;
  },[messages,historyBusy]);
  async function loadOlder(){
    const container=log.current;
    if(historyBusy||!container)return;
    const firstVisible=Array.from(container.querySelectorAll<HTMLElement>('[data-chat-message]')).find(node=>node.getBoundingClientRect().bottom>container.getBoundingClientRect().top);
    if(firstVisible?.dataset.chatMessage)olderAnchor.current={id:firstVisible.dataset.chatMessage,top:firstVisible.getBoundingClientRect().top};
    setHistoryBusy(true);
    try{await live.older();}finally{setHistoryBusy(false);}
  }
  const typists=info?.participants.filter(person=>person.id!==user&&live.signals.typing.includes(person.id)).map(person=>person.name)??[];
  return <section aria-label={compact?'Project chat':'Conversation'} className={'chat-shell'+(compact?' compact':'')} style={compact?{width:panelWidth??width}:undefined}>
    <div className="chat-main">
      <header className="chat-heading"><div><strong>{compact?'Project chat':info?.name??'Conversation'}</strong><small>{info?.request==='accepted'?live.status:info?.request??'Loading'}</small></div>
        {compact&&<><input aria-label="Chat panel width" type="range" min="290" max="560" value={panelWidth??width} onChange={e=>{const next=Number(e.target.value);setWidth(next);onPanelWidth?.(next);}}/>
          <Link href={'/messages?conversation='+conversation}>Open full chat</Link></>}
      </header>
      {formError||live.error?<p className="chat-error" role="alert">{formError||live.error}</p>:null}
      {!info?<div className="chat-empty">{formError?'Conversation unavailable.':'Loading conversation…'}</div>:info.request!=='accepted'?<div className="chat-empty">
        <p>{info.request==='pending'?'Message request pending.':'This request was '+info.request+'.'}</p>
        {info.request==='pending'&&(info.requester===user?<button onClick={()=>void action({type:'respond',conversation,decision:'cancelled'})}>Cancel request</button>:
          <><button onClick={()=>void action({type:'respond',conversation,decision:'accepted'})}>Accept request</button>
          <button onClick={()=>void action({type:'respond',conversation,decision:'declined'})}>Decline request</button></>)}
      </div>:<>
        <label className="chat-search"><input aria-label="Search messages" placeholder="Search messages" value={search} onChange={e=>{setSearch(e.target.value);setSearchSize(30);setFiltered(undefined);}}/></label>
        <div ref={log} className="chat-log" role="log" aria-label="Message history" aria-relevant="additions text" aria-busy={historyBusy} tabIndex={0}>
          {filtered?.more&&search.trim().length>=2&&searchSize<200&&<button onClick={()=>setSearchSize(size=>Math.min(200,size+30))}>Show older matches</button>}
          {live.hasOlder&&!search.trim()&&<button disabled={historyBusy} onClick={()=>void loadOlder()}>Load older messages</button>}
          {!messages.length&&<p className="chat-empty">{search.trim().length>=2?'No matching messages.':live.page?'Start the conversation.':'Loading messages…'}</p>}
          {messages.map(renderMessage)}
          {!search.trim()&&live.pending.map(item=><article key={item.draft.nonce} className="chat-message pending">
            <span/><div><p className="chat-body">{item.draft.body||item.draft.snippet||'Attachment or project reference'}</p>
            <small>{item.failed?'Delivery failed':'Sending…'}</small>
            {item.failed&&<button onClick={()=>void live.submit(item.draft)}>Retry</button>}</div></article>)}
        </div>
        <div className="chat-composer" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file)selectAttachment(file);}}>
          {typists.length>0&&<p className="muted">{typists.join(', ')} typing…</p>}
          {reply&&<div className="chat-composer-context">Replying to {reply.displayName}<button onClick={()=>setReply(undefined)}>Cancel reply</button></div>}
          {editing&&<div className="chat-composer-context">Editing message<button onClick={()=>{setEditing(undefined);setBody('');}}>Cancel edit</button></div>}
          {reference&&<div className="chat-composer-context">{reference.label}<button onClick={()=>setReference(undefined)}>Remove reference</button></div>}
          {attached.map(item=><div key={item.id} className="chat-composer-context">{item.name}<button onClick={()=>void removeAttachment(item.id)}>Remove attachment</button></div>)}
          {progress!==undefined&&<div className="chat-composer-context">{progress===100?'Storing attachment…':'Uploading '+progress+'%'}<button onClick={()=>uploader.current?.abort()}>Cancel upload</button></div>}
          <textarea ref={composer} aria-label={compact?'Project message':'Message'} placeholder="Write a message…" value={body} maxLength={4000}
            onChange={event=>{setBody(event.target.value);live.typing();}}
            onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void submit();}}}/>
          {snippetOpen&&<div className="chat-compose-snippet">
            <label>Language <select value={language} onChange={e=>setLanguage(e.target.value as NonNullable<SendDraft['language']>)}>{messageLanguages.map(value=><option key={value}>{value}</option>)}</select></label>
            <textarea aria-label="Code snippet" maxLength={6000} value={snippet} onChange={e=>setSnippet(e.target.value)}/>
            <button onClick={()=>{setSnippet('');setSnippetOpen(false);}}>Remove snippet</button>
          </div>}
          {emoji&&<div className="chat-message-menu">{messageEmojis.map(e=><button aria-label={'Insert '+e} key={e} onClick={()=>{setBody(value=>(value+e).slice(0,4000));setEmoji(false);composer.current?.focus();}}>{e}</button>)}</div>}
          <div className="chat-composer-tools"><button aria-expanded={emoji} onClick={()=>setEmoji(!emoji)}>Emoji</button>
            <button disabled={Boolean(editing)} onClick={()=>setSnippetOpen(!snippetOpen)}>Code</button>
            <label className="chat-upload">Attach<input disabled={progress!==undefined||Boolean(editing)} type="file" aria-label="Attach file" onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)selectAttachment(file);}}/></label>
            <button onClick={()=>{setSearch('');void reload().then(scrollLatest);}}>Latest</button>
            <button className="button small" disabled={progress!==undefined||(!body.trim()&&!snippet&&!attached.length&&!reference)} onClick={()=>void submit()}>{editing?'Save edit':'Send'}</button>
          </div>
        </div>
      </>}
    </div>
    {!compact&&info&&<aside className="chat-detail"><h2>Conversation information</h2>
      <button onClick={()=>void action({type:'settings',conversation,muted:!info.muted})}>{info.muted?'Unmute':'Mute'}</button>
      <button onClick={()=>void action({type:'settings',conversation,archived:!info.archived})}>{info.archived?'Unarchive':'Archive'}</button>
      {!info.project&&info.participants.find(p=>p.id!==user)&&<button onClick={()=>{
        const peer=info.participants.find(p=>p.id!==user);
        if(peer&&window.confirm('Block this user?'))void action({type:'block',target:peer.id,enabled:true});
      }}>Block user</button>}
      {info.request==='accepted'&&<div className="chat-tabs">{(['members','pins','attachments'] as const).map(value=>
        <button key={value} aria-pressed={value===details} onClick={()=>{setDetails(value);setDetailRows([]);}}>{value==='pins'?'Pinned':value==='attachments'?'Shared files':'Members'}</button>)}</div>}
      {details==='members'?<ul>{info.participants.map(person=><li key={person.id}><Avatar name={person.name} url={person.image}/>
        <div>{person.name}{person.username&&<small>@{person.username}</small>}{person.presence&&<small>{live.signals.active.includes(person.id)?'Online in chat':'Offline in chat'}</small>}</div></li>)}</ul>:
        details==='pins'?detailRows.map(message=><div key={message.id} className="chat-pinned"><strong>{message.displayName}</strong><p>{message.body||message.snippet||'Attachment'}</p></div>):
        detailRows.flatMap(message=>message.attachments.map(attachment))}
      {details!=='members'&&!detailRows.length&&<p className="muted">Nothing to show yet.</p>}
    </aside>}
  </section>;
}

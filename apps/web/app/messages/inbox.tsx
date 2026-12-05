'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useState} from 'react';
import {ChatPanel} from './chat-panel';
import {messagingFetch,type ChatList} from './client';

type Profile={id:string;name:string;username:string|null;allowRequests:boolean;showPresence:boolean;blocked:{id:string;name:string;username:string|null}[]};
type Discovery={users:{id:string;name:string;username:string|null;allowRequests:boolean}[];cursor:string|null};
const filters=['All','Projects','Direct','Requests','Unread','Archived'] as const;
export function Inbox({user,selected,initial}:{user:string;selected?:string;initial:ChatList}) {
  const router=useRouter();
  const [items,setItems]=useState(initial);
  const [filter,setFilter]=useState<typeof filters[number]>('All');
  const [query,setQuery]=useState('');
  const [discover,setDiscover]=useState('');
  const [discovery,setDiscovery]=useState<Discovery>();
  const [error,setError]=useState('');
  const [settings,setSettings]=useState(false);
  const [light,setLight]=useState(false);
  const [profile,setProfile]=useState<Profile>();
  const refresh=useCallback(async()=>{
    try{setItems((await messagingFetch<{conversations:ChatList}>()).conversations);}
    catch(e){setError(String(e));}
  },[]);
  const loadProfile=useCallback(async()=>{
    try{setProfile(await messagingFetch<Profile>({profile:'1'}));}catch(e){setError(String(e));}
  },[]);
  useEffect(()=>{
    const timer=setInterval(()=>{if(!document.hidden)void refresh();},15000);
    return()=>clearInterval(timer);
  },[refresh]);
  useEffect(()=>{
    const q=discover.trim();
    if(q.length<2)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      void messagingFetch<Discovery>({discover:q},undefined,controller.signal).then(setDiscovery,e=>{if(!controller.signal.aborted)setError(String(e));});
    },400);
    return()=>{clearTimeout(timer);controller.abort();};
  },[discover]);
  const matching=items.filter(item=>item.name?.toLowerCase().includes(query.toLowerCase())&&
    (filter==='Archived'?item.archived:!item.archived)&&
    (filter==='Projects'?Boolean(item.project):filter==='Direct'?!item.project&&item.request==='accepted':
      filter==='Requests'?item.request==='pending':filter==='Unread'?item.unread>0:true));
  const current=selected??matching[0]?.id;
  return <div className={'inbox-layout'+(light?' light':'')}>
    <aside className="inbox-list">
      <div className="inbox-title"><div><Link className="muted" href="/dashboard">Projects</Link><h1>Messages</h1></div>
        <div className="chat-tabs"><button onClick={()=>setLight(!light)}>{light?'Dark theme':'Light theme'}</button><button aria-expanded={settings} onClick={()=>{setSettings(!settings);if(!settings)void loadProfile();}}>Settings</button></div></div>
      {error&&<p className="chat-error" role="alert">{error}</p>}
      {settings&&<div className="inbox-settings">{profile?<form onSubmit={async e=>{
        e.preventDefault();setError('');
        try{await messagingFetch({}, {type:'profile',username:profile.username??'',allowRequests:profile.allowRequests,showPresence:profile.showPresence});await loadProfile();}
        catch(e){setError(String(e));}
      }}>
        <label>Username<input value={profile.username??''} onChange={e=>setProfile({...profile,username:e.target.value})} required minLength={3} maxLength={24}/></label>
        <label><input type="checkbox" checked={profile.allowRequests} onChange={e=>setProfile({...profile,allowRequests:e.target.checked})}/> Allow message requests</label>
        <label><input type="checkbox" checked={profile.showPresence} onChange={e=>setProfile({...profile,showPresence:e.target.checked})}/> Show online presence</label>
        <button>Save messaging settings</button>
        <h2>Blocked accounts</h2>{profile.blocked.length?profile.blocked.map(person=><div key={person.id}>{person.name} <button type="button" onClick={async()=>{
          try{await messagingFetch({}, {type:'block',target:person.id,enabled:false});await Promise.all([loadProfile(),refresh()]);}catch(e){setError(String(e));}
        }}>Unblock</button></div>):<p className="muted">No blocked accounts.</p>}
      </form>:<p>Loading settings…</p>}</div>}
      <label><input aria-label="Search conversations" placeholder="Search conversations" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className="chat-tabs">{filters.map(value=><button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value}</button>)}</div>
      <ul className="inbox-conversations">{matching.map(item=><li key={item.id}>
        <Link href={'/messages?conversation='+item.id} aria-current={current===item.id?'page':undefined}>
          <span><strong>{item.name}</strong><small>{item.project?'Project chat':item.request==='accepted'?'Direct message':'Request · '+item.request}{item.muted?' · muted':''}</small></span>
          {item.unread>0&&<span className="chat-badge">{item.unread>=100?'99+':item.unread}</span>}</Link></li>)}</ul>
      {!matching.length&&<p className="chat-empty">No conversations match this view.</p>}
      <div className="chat-discovery"><h2>Find a teammate</h2><input value={discover} placeholder="Username or display name" aria-label="Find users" onChange={e=>{setDiscover(e.target.value);setDiscovery(undefined);}}/>
        {discover.trim().length>=2&&discovery&&<><ul>{discovery.users.map(person=><li key={person.id}><span>{person.name}{person.username&&<small>@{person.username}</small>}</span>
          <button disabled={!person.allowRequests} onClick={async()=>{
            try{const result=await messagingFetch<{conversation:string}>({}, {type:'request',target:person.id});await refresh();router.push('/messages?conversation='+result.conversation);}
            catch(e){setError(String(e));}
          }}>{person.allowRequests?'Message':'Requests off'}</button></li>)}</ul>
          {!discovery.users.length&&<p className="muted">No matching users.</p>}
          {discovery.cursor&&<button onClick={async()=>{
            try{const next=await messagingFetch<Discovery>({discover:discover.trim(),cursor:discovery.cursor!});
              setDiscovery({users:[...discovery.users,...next.users].slice(0,100),cursor:discovery.users.length>=80?null:next.cursor});}
            catch(e){setError(String(e));}
          }}>More users</button>}</>}
      </div>
    </aside>
    {current?<ChatPanel key={current} conversation={current} user={user} onChange={refresh}/>:<div className="chat-empty inbox-empty">Choose a conversation or find a teammate.</div>}
  </div>;
}

'use client';

import Link from 'next/link';
import {useAuth} from '@clerk/nextjs';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useEffectEvent,useRef,useState} from 'react';
import {Bell} from 'lucide-react';
import {changeNotice,loadNotices,noticePreferences} from '../../lib/platform-actions';

type Feed=NonNullable<Awaited<ReturnType<typeof loadNotices>>['data']>;
const names:Record<string,string>={
  'github.pushed':'GitHub branch update confirmed','github.pulled':'GitHub changes applied','github.remote-updated':'Linked GitHub branch changed',
  'classroom.extension':'Your classroom deadline was extended','classroom.deadline':'A classroom assignment is due soon','classroom.feedback':'New classroom submission feedback','classroom.team-invite':'You have an assignment team invitation','classroom.enrolled':'Classroom enrollment approved','classroom.assignment':'A classroom assignment was published',
  'classroom.submitted':'Classroom submission received','classroom.grade-published':'A classroom grade was published',
  'classroom.grade-revised':'A classroom grade was revised','classroom.announcement':'New classroom announcement',
  'review.open':'A code review was requested','review.assign':'You were assigned a review','review.comment':'New review comment','review.reply':'Reply to a code review','review.mention':'You were mentioned in a code review','review.changes-requested':'Changes requested in a code review','review.approved':'A review revision was approved','review.closed':'A code review was closed','review.reopened':'A review discussion was reopened',
  'message.direct':'New direct message','message.request':'New message request','message.accepted':'Message request accepted',
  'message.mention':'You were mentioned in project chat','message.reply':'A message received a reply',
  'project.joined':'You joined a project','project.invite-accepted':'A project invitation was accepted','project.role':'Your project role changed','project.removed':'Project membership ended',
  'project.archive':'A project was archived','project.restore':'A project was restored','member.transfer':'Project ownership changed',
  'project.upcoming':'Project deadline approaching','task.upcoming':'Task deadline approaching','task.overdue':'Task deadline passed',
  'task.assigned':'A task was assigned to you','task.comment':'A task received a comment','task.complete':'A task was completed',
  'task.review':'A task moved to review','task.move':'Task status changed','task.dependency':'A task prerequisite was completed',
  'contribution.create':'A contribution was logged','contribution.edit':'A contribution was updated','snapshot.restore':'A project snapshot was restored','snapshot.restore-file':'A file version was restored','task.mention':'You were mentioned in a task comment','system.announcement':'A platform announcement was published','security.alert':'Your account access settings changed','security.warning':'The moderation team issued an account warning',
};

export function BellMenu(){
  const [open,setOpen]=useState(false);
  return <aside className="notification-bell">
    <NotificationCenter compact open={open} toggle={()=>setOpen(value=>!value)}/>
  </aside>;
}
export function SignedInBell(){
  const {isSignedIn}=useAuth();
  return isSignedIn?<BellMenu/>:null;
}

export function NotificationCenter({compact=false,open=true,toggle}:{compact?:boolean;open?:boolean;toggle?:()=>void}){
  const {getToken}=useAuth();
  const router=useRouter();
  const [feed,setFeed]=useState<Feed>();
  const [page,setPage]=useState(1);
  const [category,setCategory]=useState('');
  const [onlyUnread,setOnlyUnread]=useState(false);
  const [issue,setIssue]=useState('');
  const [selected,setSelected]=useState<string[]>([]);
  const latest=useRef<string|null|undefined>(undefined);
  const [news,setNews]=useState<NonNullable<Awaited<ReturnType<typeof noticePreferences>>['data']>['announcements']>([]);
  const refresh=useCallback(async()=>{
    try {
      const result=await loadNotices(page,category,onlyUnread);
      if(result.data){
        setFeed(result.data);
        if(compact){
          const first=result.data.rows[0];
          if(first) {
            const previous=latest.current;
            latest.current=first.id;
            if(previous!==undefined&&previous!==first.id&&!first.readAt&&'Notification' in window&&Notification.permission==='granted'&&document.visibilityState==='hidden'){
              const preferences=(await noticePreferences()).data?.settings;
              const hour=new Date().getUTCHours();
              const start=preferences?.quietStart,end=preferences?.quietEnd;
              const quiet=start!=null&&end!=null&&(start<=end?hour>=start&&hour<end:hour>=start||hour<end);
              if(preferences?.desktop&&!quiet)new Notification('CodeSync',{body:names[first.event]??'Platform notification',tag:first.id});
            }
          }else latest.current=null;
        }
      }
      else setIssue(result.error);
    }catch{setIssue('Notifications could not be loaded.');}
  },[page,category,onlyUnread,compact]);
  useEffect(()=>{const timer=window.setTimeout(()=>void refresh(),0);return ()=>window.clearTimeout(timer);},[refresh]);
  useEffect(()=>{
    if(compact)return;
    void noticePreferences().then(result=>{if(result.data)setNews(result.data.announcements);});
  },[compact]);
  const onSocket=useEffectEvent(()=>{void refresh();});
  useEffect(()=>{
    const endpoint=process.env.NEXT_PUBLIC_WS_URL;
    if(!endpoint||!compact)return;
    let socket:WebSocket|undefined,closed=false,delay=1000,timer:ReturnType<typeof setTimeout>|undefined;
    function connect(){
      if(closed||!endpoint)return;
      socket=new WebSocket(new URL('/notifications',endpoint));
      const current=socket;
      current.onopen=()=>{void getToken().then(token=>{if(token&&current.readyState===WebSocket.OPEN)current.send(JSON.stringify({token}));}).catch(()=>current.close());};
      current.onmessage=()=>{delay=1000;onSocket();window.dispatchEvent(new Event('codesync-notification-refresh'));};
      current.onclose=()=>{if(!closed){timer=setTimeout(connect,delay);delay=Math.min(delay*2,15000);}};
    }
    connect();
    return ()=>{closed=true;clearTimeout(timer);socket?.close();};
  },[getToken,compact]);
  useEffect(()=>{
    const receive=()=>{void refresh();};
    window.addEventListener('codesync-notification-refresh',receive);
    window.addEventListener('focus',receive);
    return ()=>{window.removeEventListener('codesync-notification-refresh',receive);window.removeEventListener('focus',receive);};
  },[refresh]);
  async function act(command:unknown){
    setIssue('');
    try{
      const result=await changeNotice(command);
      if(result.error){setIssue(result.error);return;}
      setSelected([]);
      await refresh();
      window.dispatchEvent(new Event('codesync-notification-refresh'));
      if(result.data?.startsWith('/')&&!result.data.startsWith('//'))router.push(result.data);
    }catch{setIssue('The notification update failed.');}
  }
  return <>
    {compact&&<button className="button small secondary" type="button" onClick={toggle} aria-expanded={open} aria-label={'Notifications, '+(feed?.unread??0)+' unread'}><Bell size={16}/>{feed?.unread??0}</button>}
    {open&&<section className={compact?'notification-menu':'notification-center'} aria-label="Notifications">
      <div className="work-controls"><Link href="/notifications">Notification center</Link><Link href="/notifications/settings">Preferences</Link>{compact&&<button onClick={toggle}>Close</button>}</div>
      {!compact&&news.length>0&&<section aria-label="Platform announcements">{news.map(item=><article className="work-card" key={item.id}><strong>{item.title}</strong><span className="muted"> · {item.severity}</span><p className="work-body">{item.body}</p></article>)}</section>}
      {!compact&&<div className="work-controls"><label>Category <select value={category} onChange={event=>{setCategory(event.target.value);setPage(1);setSelected([]);}}>
        <option value="">All categories</option>{['project','message','task','deadline','mention','contribution','version','system','security'].map(value=><option key={value}>{value}</option>)}
      </select></label><label><input type="checkbox" checked={onlyUnread} onChange={event=>{setOnlyUnread(event.target.checked);setPage(1);setSelected([]);}}/> Unread only</label>
        <button disabled={!selected.length} onClick={()=>void act({type:'state',ids:selected,action:'dismiss'})}>Dismiss selected</button>
      </div>}
      <button className="button small secondary" disabled={!feed?.unread} onClick={()=>void act({type:'read-all'})}>Mark all as read</button>
      {issue&&<p role="alert">{issue}</p>}{!feed&&!issue&&<p role="status">Loading notifications…</p>}
      {feed?.rows.length===0&&<p className="muted">No notifications in this view.</p>}
      <ul className="plain-list">{feed?.rows.slice(0,compact?6:25).map(item=><li key={item.id} className="notification-row">
        {!compact&&<input type="checkbox" aria-label={'Select notification '+item.id} checked={selected.includes(item.id)} onChange={event=>setSelected(current=>event.target.checked?[...current,item.id]:current.filter(value=>value!==item.id))}/>}
        <div><button className="work-card-title" onClick={()=>void act({type:'open',notice:item.id})}>{names[item.event]??'Platform notification'}</button>
        <p className="muted">{item.category} · <time>{new Date(item.createdAt).toLocaleString()}</time>{!item.readAt?' · Unread':''}</p></div>
        {!compact&&<div className="work-controls"><button onClick={()=>void act({type:'state',ids:[item.id],action:item.readAt?'unread':'read'})}>{item.readAt?'Mark unread':'Mark read'}</button>
          <button onClick={()=>void act({type:'state',ids:[item.id],action:'dismiss'})}>Dismiss</button></div>}
      </li>)}</ul>
      {!compact&&<div className="work-controls"><button disabled={page===1} onClick={()=>{setPage(page-1);setSelected([]);}}>Previous</button><span>Page {page}</span><button disabled={!feed?.more} onClick={()=>{setPage(page+1);setSelected([]);}}>Next</button></div>}
    </section>}
  </>;
}

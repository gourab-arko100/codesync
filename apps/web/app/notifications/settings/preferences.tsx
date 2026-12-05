'use client';

import {useState} from 'react';
import {changeNotice,noticePreferences} from '../../../lib/platform-actions';
type Values=NonNullable<Awaited<ReturnType<typeof noticePreferences>>['data']>;
const categories=['project','message','task','deadline','mention','contribution','version','system'];
export function Preferences({initial}:{initial:Values}){
  const [muted,setMuted]=useState(initial.muted);
  const [status,setStatus]=useState('');
  const [desktop,setDesktop]=useState(initial.settings?.desktop??false);
  async function permission(){
    if(!('Notification' in window)){setStatus('Desktop notifications are unavailable in this browser.');return;}
    if(Notification.permission==='denied'){setStatus('Change notification permission in your browser settings.');return;}
    const result=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    setDesktop(result==='granted');
    setStatus(result==='granted'?'Permission granted. Save preferences to enable desktop alerts.':'Desktop permission was not granted.');
  }
  return <>
    <form className="work-form" onSubmit={async event=>{
      event.preventDefault();
      const fields=new FormData(event.currentTarget);
      const hour=(field:string)=>fields.get(field)===''?null:Number(fields.get(field));
      const result=await changeNotice({type:'preferences',disabled:categories.filter(value=>!fields.has(value)),
        reminderDays:Number(fields.get('days')),desktop,quietStart:hour('start'),quietEnd:hour('end')});
      setStatus(result.error??'Preferences saved.');
    }}>
      <fieldset><legend>Categories</legend>{categories.map(value=><label key={value} className="notification-check"><input type="checkbox" name={value} defaultChecked={!initial.settings?.disabled.includes(value)}/> {value}</label>)}</fieldset>
      <label>Upcoming reminders (days) <input name="days" type="number" min={1} max={30} defaultValue={initial.settings?.reminderDays??3}/></label>
      <fieldset><legend>Desktop quiet hours (UTC)</legend><div className="work-controls">
        <label>Start hour <input name="start" type="number" min={0} max={23} defaultValue={initial.settings?.quietStart??''}/></label>
        <label>End hour <input name="end" type="number" min={0} max={23} defaultValue={initial.settings?.quietEnd??''}/></label>
      </div></fieldset>
      <label className="notification-check"><input type="checkbox" checked={desktop} onChange={event=>{if(event.target.checked)void permission();else setDesktop(false);}}/> Desktop alerts while CodeSync is open</label>
      <button>Save preferences</button>
    </form>
    <h2>Muted projects</h2>
    <ul className="plain-list">{initial.projects.map(project=><li key={project.id}>{project.name}<button className="button small secondary" onClick={async()=>{
      const enabled=!muted.includes(project.id);
      const result=await changeNotice({type:'mute',project:project.id,enabled});
      if(result.error)setStatus(result.error);
      else setMuted(current=>enabled?[...current,project.id]:current.filter(item=>item!==project.id));
    }}>{muted.includes(project.id)?'Unmute':'Mute'}</button></li>)}</ul>
    <p role="status">{status}</p>
  </>;
}

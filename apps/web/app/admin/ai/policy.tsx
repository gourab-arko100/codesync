'use client';
import {useState} from 'react';
import {saveAiPolicy} from '../../../lib/ai/actions';
export function AiPolicyPanel({initial}:{initial:{enabled:boolean;daily:number;monthly:number;globalDaily:number}}){
  const [status,setStatus]=useState('');
  const reason=<label>Administrative reason <input name="reason" required minLength={5} maxLength={500}/></label>;
  return <>
    <h2>Request limits</h2>
    <form className="work-form" onSubmit={async event=>{
      event.preventDefault();if(!window.confirm('Apply these audited AI limits?'))return;
      const data=new FormData(event.currentTarget);
      const result=await saveAiPolicy({type:'policy',enabled:data.has('enabled'),daily:Number(data.get('daily')),monthly:Number(data.get('monthly')),
        globalDaily:Number(data.get('global')),reason:data.get('reason')});
      setStatus(result.error??'AI limits saved.');
    }}>
      <label className="notification-check"><input name="enabled" type="checkbox" defaultChecked={initial.enabled}/> Allow AI within deployment settings</label>
      <div className="work-controls"><label>Daily per user <input name="daily" type="number" min={1} max={200} defaultValue={initial.daily}/></label>
      <label>Monthly per user <input name="monthly" type="number" min={1} max={2000} defaultValue={initial.monthly}/></label>
      <label>Global daily <input name="global" type="number" min={1} max={2000} defaultValue={initial.globalDaily}/></label></div>
      {reason}<button>Apply limits</button>
    </form>
    <h2>Account AI restrictions</h2>
    <form className="work-form" onSubmit={async event=>{
      event.preventDefault();if(!window.confirm('Change this account’s AI access?'))return;
      const data=new FormData(event.currentTarget);
      const result=await saveAiPolicy({type:'account',target:data.get('target'),restricted:data.has('restricted'),reason:data.get('reason')});
      setStatus(result.error??'Account AI access updated.');
    }}>
      <label>Clerk user ID <input name="target" required maxLength={128}/></label>
      <label className="notification-check"><input name="restricted" type="checkbox" defaultChecked/> Restrict AI requests</label>
      {reason}<button>Apply account rule</button>
    </form><p role="status">{status}</p>
  </>;
}

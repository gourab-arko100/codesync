'use client';

import {useState} from 'react';
import {updateAi} from '../../../lib/ai/actions';

export function AiPrivacy({initial}:{initial:{disabled:boolean;history:boolean}}){
  const [status,setStatus]=useState('');
  return <>
    <p>Reviewed requests are sent to Google Gemini. Project material, written answers and earlier messages shown in the preview may be processed by Google. Its terms depend on the API service and account tier.</p>
    <p>Context previews always require confirmation. CodeSync keeps private saved questions and practice feedback until you delete them. Turning off conversation history prevents saving new chat turns.</p>
    <form className="work-form" onSubmit={async event=>{
      event.preventDefault();const form=new FormData(event.currentTarget);
      const result=await updateAi({type:'preferences',disabled:form.has('disabled'),history:form.has('history')});
      setStatus(result.error??'Privacy preferences saved.');
    }}>
      <label className="notification-check"><input type="checkbox" name="disabled" defaultChecked={initial.disabled}/> Disable Gemini for my account</label>
      <label className="notification-check"><input type="checkbox" name="history" defaultChecked={initial.history}/> Save private coding conversations</label>
      <button>Save privacy preferences</button>
    </form>
    <section className="work-detail"><h2>Clear private AI history</h2>
      <p>Deletes coding conversations, question sets and mock viva sessions. Usage counts remain for quota enforcement. Deleting CodeSync records does not control copies held by the external provider.</p>
      <form className="work-controls" onSubmit={async event=>{
        event.preventDefault();
        if(!window.confirm('Permanently clear your AI and viva history?'))return;
        const result=await updateAi({type:'clear',confirmation:new FormData(event.currentTarget).get('confirmation')});
        setStatus(result.error??'Private AI and viva history cleared.');
      }}>
        <label>Type DELETE PRIVATE AI HISTORY <input name="confirmation" required maxLength={25}/></label><button>Clear history</button>
      </form>
    </section>
    <p role="status">{status}</p>
  </>;
}

'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {updateGithubPolicy} from '../../../lib/github/actions';
export function GithubPolicyForm({enabled}:{enabled:boolean}){
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const router=useRouter();
  return <form className="academic-form" onSubmit={async event=>{
    event.preventDefault();
    const reason=String(new FormData(event.currentTarget).get('reason')??'');
    if(!window.confirm(enabled?'Pause GitHub operations for this deployment?':'Allow GitHub operations when configured?'))return;
    setBusy(true);
    try{
      const result=await updateGithubPolicy({enabled:!enabled,reason});
      if(result.error)setStatus(result.error);else{setStatus('Policy saved.');router.refresh();}
    }catch{setStatus('Could not update GitHub policy.');}
    finally{setBusy(false);}
  }}><fieldset disabled={busy}><label>Audit reason<input name="reason" required minLength={5} maxLength={500}/></label>
    <button>{enabled?'Pause GitHub operations':'Resume GitHub operations'}</button></fieldset>{status&&<p role="status">{status}</p>}</form>;
}

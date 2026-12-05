'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {deleteOwnAccount} from '../../../lib/account-deletion';
export function DeletionForm(){
  const router=useRouter();
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  return <form className="work-form" onSubmit={async event=>{
    event.preventDefault();
    if(!window.confirm('Permanently delete your CodeSync account?'))return;
    const form=new FormData(event.currentTarget);
    setBusy(true);
    try{const result=await deleteOwnAccount(form.get('confirmation'));if(result.ok)router.replace('/');else setStatus(result.error??'Deletion failed.');}
    catch{setStatus('Account deletion could not be completed.');}
    finally{setBusy(false);}
  }}><label>Type DELETE MY ACCOUNT <input name="confirmation" required autoComplete="off"/></label><button disabled={busy}>Delete account</button><p role="status">{status}</p></form>;
}

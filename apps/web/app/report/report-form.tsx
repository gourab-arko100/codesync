'use client';
import {useState} from 'react';
import {submitReport} from '../../lib/platform-report';
export function ReportForm({kind,target}:{kind?:string;target?:string}){
  const [status,setStatus]=useState('');
  return <form className="work-form" onSubmit={async event=>{
    event.preventDefault();const form=new FormData(event.currentTarget);
    try{const result=await submitReport(Object.fromEntries(form));setStatus(result.error??'Report received.');}
    catch{setStatus('The report could not be submitted.');}
  }}><label>Resource <select name="kind" defaultValue={kind??'project'}><option>project</option><option>profile</option><option>attachment</option></select></label>
    <label>Resource identifier <input name="target" maxLength={128} required defaultValue={target??''}/></label>
    <label>Category <select name="category">{['harassment','spam','impersonation','abusive-content','malicious-file','other'].map(value=><option key={value}>{value}</option>)}</select></label>
    <label>Explanation <textarea name="description" maxLength={1000}/></label><button>Send report</button><p role="status">{status}</p>
  </form>;
}

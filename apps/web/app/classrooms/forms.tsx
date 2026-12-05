'use client';

import {useRouter} from 'next/navigation';
import {useState,type ReactNode} from 'react';
import {changeClassroom} from '../../lib/classrooms/actions';

export function AcademicForm({children,label,build,reveal,confirm,onSuccess}:{children?:ReactNode;label:string;build:(form:FormData)=>unknown;reveal?:boolean;confirm?:string;onSuccess?:()=>void}){
  const router=useRouter();
  const [message,setMessage]=useState('');
  const [code,setCode]=useState('');
  const [busy,setBusy]=useState(false);
  return <form className="academic-form" onSubmit={async event=>{
    event.preventDefault();
    if(busy||confirm&&!window.confirm(confirm))return;
    const data=new FormData(event.currentTarget);
    setBusy(true);setMessage('');setCode('');
    try{
      const result=await changeClassroom(build(data));
      if(result.error){setMessage(result.error);return;}
      if(reveal&&typeof result.data==='string')setCode(result.data);
      setMessage('Saved.');onSuccess?.();router.refresh();
    }catch(error){setMessage(error instanceof Error?error.message:'The request failed.');}
    finally{setBusy(false);}
  }}><fieldset disabled={busy}>{children}<button type="submit">{busy?'Saving…':label}</button></fieldset>
    {message&&<p role="status">{message}</p>}
    {code&&<p>Share this code or link with the intended student. <code>{code}</code>{' '}
      <a href={'/classrooms?code='+encodeURIComponent(code)}>Enrollment link</a></p>}
  </form>;
}
export const value=(form:FormData,key:string)=>String(form.get(key)??'').trim();
export const optional=(form:FormData,key:string)=>value(form,key)||undefined;
export const number=(form:FormData,key:string)=>Number(value(form,key));
export const iso=(form:FormData,key:string)=>{const input=value(form,key);if(!input)return undefined;const date=new Date(input);
  if(!Number.isFinite(date.getTime())||!/(Z|[+-]\d\d:\d\d)$/.test(input))throw new Error('Enter a date and time with Z or an explicit UTC offset.');return date.toISOString();};
export function Field({name,label,type='text',defaultValue='',required=false,maxLength=120}:{name:string;label:string;type?:string;defaultValue?:string;required?:boolean;maxLength?:number}){
  return <label>{label}<input name={name} type={type} defaultValue={defaultValue} maxLength={maxLength} required={required}/></label>;
}
const classroomFields=[['institution','Institution'],['department','Department'],['courseCode','Course code'],['courseTitle','Course title'],
  ['semester','Semester'],['year','Academic year'],['section','Section'],['description','Description']];
export function ClassroomForm({room}:{room?:{id:string;name:string;timezone:string;capacity:number;profile:Record<string,string>}}){
  return <AcademicForm label={room?'Save classroom':'Create classroom'} build={form=>({op:'classroom',id:room?.id,profile:{
    name:value(form,'name'),timezone:value(form,'timezone'),capacity:number(form,'capacity'),
    ...Object.fromEntries(classroomFields.map(([name])=>[name,value(form,name)])),
  }})}><Field name="name" label="Classroom name" defaultValue={room?.name} required/>
  <Field name="timezone" label="IANA timezone" defaultValue={room?.timezone??'Asia/Dhaka'} required/>
  <Field name="capacity" label="Enrollment capacity" type="number" defaultValue={String(room?.capacity??40)} required/>
  {classroomFields.map(([name,label])=><Field key={name} name={name} label={label} defaultValue={room?.profile[name]}/>)}</AcademicForm>;
}
export function DashboardForms({approved,canApply,code}:{approved:boolean;canApply:boolean;code:string}){
  return <>{canApply&&<section><h2>Request faculty access</h2><p>A CodeSync administrator reviews applications. Approval records platform authorization.</p>
    <AcademicForm label="Request faculty access" build={form=>({op:'application',profile:Object.fromEntries(['institution','department','designation','email','reference','reason'].map(key=>[key,value(form,key)]))})}>
      <Field name="institution" label="Institution"/><Field name="department" label="Department"/><Field name="designation" label="Academic designation"/>
      <Field name="email" label="Institutional email" type="email"/><Field name="reference" label="Optional faculty reference"/>
      <label>Reason<textarea name="reason" maxLength={1200}/></label>
    </AcademicForm></section>}
    <section><h2>Join a classroom</h2><AcademicForm label="Request enrollment" build={form=>({op:'join',code:value(form,'code')})}>
      <Field name="code" label="Enrollment code" defaultValue={code} required maxLength={32}/>
    </AcademicForm></section>
    {approved&&<section><h2>Create classroom</h2><ClassroomForm/></section>}
  </>;
}
export function FacultyDecision({user,status}:{user:string;status:string}){
  return <AcademicForm label="Record faculty decision" confirm="Record this faculty capability decision?" build={form=>({op:'decision',user,status:value(form,'status'),reason:value(form,'reason')})}>
    <label>Decision<select name="status">{status==='approved'?<option value="revoked">Revoke faculty access</option>:<><option value="approved">Approve faculty access</option><option value="rejected">Reject application</option></>}</select></label>
    <Field name="reason" label="Decision reason" maxLength={1200} required/>
  </AcademicForm>;
}

export function QuarantineForm({room,quarantined}:{room:string;quarantined:boolean}){
  return <AcademicForm label={quarantined?'Restore classroom access':'Quarantine classroom'} confirm="Change access for this classroom?" build={form=>({op:'quarantine',room,on:!quarantined,reason:value(form,'reason')})}>
    <Field name="reason" label="Access decision reason" maxLength={1200} required/>
  </AcademicForm>;
}

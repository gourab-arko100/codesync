'use client';
import {useState,useTransition} from 'react';
import Link from 'next/link';
import {UserButton} from '@clerk/nextjs';
import type {EditorPreferences} from '@codesync/shared';
import {refreshProfileImage,saveProfile} from '../../lib/project-management';
import {EditorSettings} from './editor-settings';

export function AccountSettings({user,preferences}:{user:{name:string;username:string|null;biography:string;github:string|null;portfolio:string|null};preferences:EditorPreferences}){
  const [value,setValue]=useState(preferences);
  const [notice,setNotice]=useState('');
  const [pending,start]=useTransition();
  return <main className="dashboard"><nav className="dashboard-views"><Link href="/dashboard">Projects</Link><Link href="/messages">Messaging privacy</Link><UserButton/></nav>
    <h1>Account settings</h1><div className="overview-columns"><section className="project-settings"><h2>Profile</h2><form action={data=>start(async()=>{
      const values=Object.fromEntries(data);
      try{const result=await saveProfile({...values,username:values.username||undefined});setNotice(result.error??'Profile saved.');}
      catch{setNotice('Profile update failed.');}
    })}>
      <label>Display name<input name="name" required maxLength={80} defaultValue={user.name}/></label>
      <label>Username<input name="username" maxLength={24} defaultValue={user.username??''}/></label>
      <label>Biography<textarea name="biography" maxLength={300} defaultValue={user.biography}/></label>
      <label>GitHub profile<input type="url" name="github" defaultValue={user.github??''}/></label>
      <label>Portfolio<input type="url" name="portfolio" defaultValue={user.portfolio??''}/></label>
      <button className="button small" disabled={pending}>Save profile</button>
    </form><p className="muted">Use the account menu to manage your Clerk profile picture and sign-in settings.</p><button className="button secondary small" disabled={pending} onClick={()=>start(async()=>{try{const result=await refreshProfileImage();setNotice(result.error??'Profile picture refreshed.');}catch{setNotice('Could not refresh your picture.');}})}>Refresh profile picture</button><p role="status">{notice}</p></section>
    <section><h2>Editor preferences</h2><EditorSettings value={value} onChange={setValue}/></section></div><Link href="/settings/delete">Delete your account</Link>
  </main>;
}

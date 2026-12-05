'use client';
import {useState,useTransition} from 'react';
import {Star} from 'lucide-react';
import {favoriteProject} from '../../lib/project-management';

export function FavoriteButton({project,value}:{project:string;value:boolean}){
  const [error,setError]=useState('');
  const [pending,start]=useTransition();
  return <><button type="button" aria-label={value?'Remove favorite':'Add favorite'} aria-pressed={value} disabled={pending} onClick={()=>start(async()=>{
    try{setError('');await favoriteProject(project,!value);}
    catch{setError('Favorite update failed.');}
  })}><Star size={16} fill={value?'currentColor':'none'}/></button>{error&&<span role="alert">{error}</span>}</>;
}

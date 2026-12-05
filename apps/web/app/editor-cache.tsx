'use client';
import {useAuth} from '@clerk/nextjs';
import {useEffect} from 'react';

const registry='codesync:editor-cache-names';
function names():string[] {
  const value=JSON.parse(localStorage.getItem(registry)??'[]');
  return Array.isArray(value)?value.filter(item=>typeof item==='string'&&item.startsWith('codesync:')):[];
}
export function rememberCache(name:string) {
  try {localStorage.setItem(registry,JSON.stringify([...new Set([...names(),name])]));return true;}
  catch{return false;}
}
export function removeCache(name:string) {
  try {
    const attempt=indexedDB.deleteDatabase(name);
    attempt.onsuccess=()=>{
      try{localStorage.setItem(registry,JSON.stringify(names().filter(item=>item!==name)));}catch{}
    };
  } catch {}
}

export function localAccountKey(name:string){
  const match=/^codesync:(?:layout|execution):([^:]+):/.exec(name);
  return match?.[1];
}
export function reconcileBrowserStorage(userId:string|null|undefined){
  for(const name of names())if(!userId||!name.startsWith('codesync:'+userId+':'))removeCache(name);
  for(let index=localStorage.length-1;index>=0;index--){
    const key=localStorage.key(index);
    if(!key)continue;
    const owner=localAccountKey(key);
    if(owner&&owner!==userId)localStorage.removeItem(key);
  }
}

export function EditorCacheCleanup() {
  const {isLoaded,userId}=useAuth();
  useEffect(()=>{
    if (!isLoaded) return;
    const refresh=()=>{try{reconcileBrowserStorage(userId);}catch{}};
    refresh();
    window.addEventListener('focus',refresh);
    return ()=>window.removeEventListener('focus',refresh);
  },[isLoaded,userId]);
  return null;
}

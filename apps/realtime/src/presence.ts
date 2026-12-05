import * as Y from 'yjs';

function cursorPart(value:unknown) {
  if (!value||typeof value!=='object') return null;
  try {
    if (JSON.stringify(value).length>400) return null;
    const raw=value as Record<string,unknown>;
    const id=(part:unknown)=>part===null||(part&&typeof part==='object'&&
      Number.isSafeInteger((part as {client?:number}).client)&&Number.isSafeInteger((part as {clock?:number}).clock));
    if (!id(raw.type??null)||!id(raw.item??null)||(raw.tname!==undefined&&raw.tname!==null&&raw.tname!=='content') ||
      (raw.assoc!==undefined&&!Number.isSafeInteger(raw.assoc))) return null;
    return Y.createRelativePositionFromJSON(raw);
  } catch {return null;}
}

export function verifiedAwareness(state:Record<string,unknown>,identity:{id:string;name:string;file:string}) {
  const selection=state.selection&&typeof state.selection==='object'?state.selection as Record<string,unknown>:null;
  const anchor=cursorPart(selection?.anchor);
  const head=cursorPart(selection?.head);
  return {user:{...identity,verified:true},...(anchor&&head?{selection:{anchor,head}}:{})};
}

export function bindAwareness(states:Map<number,Record<string,unknown>>,removed:Set<number>,owners:Map<number,string>,socket:string,current:number|undefined,
  identity:{id:string;name:string;file:string}) {
  if (states.size+removed.size>1) {states.clear();removed.clear();return current;}
  for(const id of removed) if(id!==current||owners.get(id)!==socket) removed.delete(id);
  for(const [id,value] of states) {
    if (!Number.isSafeInteger(id)||id<0||id>0xffffffff||(current!==undefined&&id!==current)||
      (owners.has(id)&&owners.get(id)!==socket)) {states.delete(id);continue;}
    owners.set(id,socket);current=id;
    states.set(id,verifiedAwareness(value,identity));
  }
  return current;
}

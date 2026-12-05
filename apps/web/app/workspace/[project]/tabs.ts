export const MAX_DOCUMENTS=6;
export type Tab={id:string;pinned:boolean};
export type Tabs={tabs:Tab[];active:string|null;recent:string[]};

export function openTab(state:Tabs,id:string):Tabs {
  if(state.tabs.some(tab=>tab.id===id))return {...state,active:id};
  if(state.tabs.length>=MAX_DOCUMENTS)return state;
  return {tabs:[...state.tabs,{id,pinned:false}],active:id,recent:state.recent.filter(value=>value!==id)};
}
export function closeTabs(state:Tabs,requested:string[],pending:ReadonlySet<string>):Tabs {
  const drop=new Set(requested);
  const removed=state.tabs.filter(tab=>drop.has(tab.id)&&!pending.has(tab.id));
  const removedIds=new Set(removed.map(tab=>tab.id));
  const tabs=state.tabs.filter(tab=>!removedIds.has(tab.id));
  const index=state.tabs.findIndex(tab=>tab.id===state.active);
  return {tabs,active:state.active&&!removedIds.has(state.active)?state.active:tabs[Math.min(index,tabs.length-1)]?.id??tabs[0]?.id??null,
    recent:[...removed.map(tab=>tab.id).reverse(),...state.recent.filter(id=>!removedIds.has(id))].slice(0,15)};
}
export function moveTab(state:Tabs,id:string,target:string):Tabs {
  const from=state.tabs.findIndex(tab=>tab.id===id);
  const to=state.tabs.findIndex(tab=>tab.id===target);
  if(from<0||to<0||from===to)return state;
  const tabs=[...state.tabs];
  const [item]=tabs.splice(from,1);
  tabs.splice(to,0,item);
  return {...state,tabs};
}
export function nextTab(state:Tabs,delta:number) {
  if(!state.tabs.length)return null;
  const index=state.tabs.findIndex(tab=>tab.id===state.active);
  return state.tabs[(Math.max(0,index)+delta+state.tabs.length)%state.tabs.length].id;
}

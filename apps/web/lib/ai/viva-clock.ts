type Clock={createdAt:Date;activeSince:Date|null;activeMillis:number;status:string};
export function activeMillis(clock:Clock, now:Date){
  const active=clock.status==='active'?Math.max(0,now.getTime()-(clock.activeSince??clock.createdAt).getTime()):0;
  return Math.min(2147483647,Math.max(0,clock.activeMillis)+active);
}
export function updateClock(clock:Clock,status:'active'|'paused'|'complete',now:Date){
  if(clock.status===status)return {status,activeSince:clock.activeSince,activeMillis:clock.activeMillis};
  return {status,activeSince:status==='active'?now:null,activeMillis:activeMillis(clock,now)};
}

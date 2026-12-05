const loopback=new Set(['localhost','127.0.0.1','[::1]']);

export function validWebsocketUrl(value:string):boolean {
  try{
    const url=new URL(value);
    if(url.username||url.password||url.search||url.hash||url.pathname!=='/documents')return false;
    return url.protocol==='wss:'||url.protocol==='ws:'&&loopback.has(url.hostname);
  }catch{return false;}
}

export function allowedWebOrigins(value:string):string[] {
  const origins=value.split(',').map(item=>item.trim());
  for(const origin of origins){
    try{
      const url=new URL(origin);
      if(url.origin!==origin||url.username||url.password||
        (url.protocol!=='https:'&&(url.protocol!=='http:'||!loopback.has(url.hostname))))throw Error();
    }catch{throw new Error('ALLOWED_ORIGINS must contain exact HTTPS origins or loopback HTTP origins.');}
  }
  return [...new Set(origins)];
}
type StagingEnvironment=Record<string,string|undefined>;

export function stagingRestricted(env:StagingEnvironment):boolean {
  return env.CODESYNC_STAGING_MODE!==undefined&&env.CODESYNC_STAGING_MODE!=='false';
}

export function stagingAllows(user:string|null|undefined,env:StagingEnvironment):boolean {
  if(!stagingRestricted(env))return true;
  if(env.CODESYNC_STAGING_MODE!=='true'||!user)return false;
  return (env.CODESYNC_STAGING_USER_IDS??'').split(',').some(id=>id.trim()===user);
}

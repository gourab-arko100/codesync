export function siteOrigin(){
  const candidate=process.env.CODESYNC_SITE_URL??(process.env.VERCEL_URL?'https://'+process.env.VERCEL_URL:'http://localhost:3000');
  let url:URL;
  try{url=new URL(candidate);}catch{throw new Error('CODESYNC_SITE_URL must be a valid web origin.');}
  if(url.username||url.password||url.pathname!=='/'||url.search||url.hash||
    (url.protocol!=='https:'&&(url.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))))
    throw new Error('CODESYNC_SITE_URL must be an HTTPS origin or loopback HTTP origin.');
  return url;
}

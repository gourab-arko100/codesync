import type {MetadataRoute} from 'next';

export default function manifest():MetadataRoute.Manifest {
  return {
    name:'CodeSync — Collaborative Coding & Academic Workspace',
    short_name:'CodeSync',start_url:'/',display:'standalone',
    background_color:'#101116',theme_color:'#22254a',
    icons:[192,512].map(size=>({src:'/brand/codesync-'+size+'.png',sizes:size+'x'+size,type:'image/png',purpose:'any'})),
  };
}

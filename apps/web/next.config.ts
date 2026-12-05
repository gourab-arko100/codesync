import type { NextConfig } from 'next';
import {validWebsocketUrl} from '../../packages/shared/src/deployment';

const websocketUrl=process.env.NEXT_PUBLIC_WS_URL;
if(websocketUrl&&!validWebsocketUrl(websocketUrl))throw new Error('NEXT_PUBLIC_WS_URL must use wss:// with /documents, or ws:// for loopback development.');
const config: NextConfig = {
  transpilePackages: ['@codesync/shared', '@codesync/db'],
  poweredByHeader: false,
  serverExternalPackages: ['yjs','pdfkit'],
  outputFileTracingIncludes: {'/api/projects/**/academic':['../../node_modules/@fontsource/noto-sans/files/*400-normal.woff','../../node_modules/@fontsource/noto-sans/files/*700-normal.woff','../../node_modules/@fontsource/noto-sans-bengali/files/*400-normal.woff']},
  async headers(){
    return [{source:'/:path*',headers:[
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=(), payment=()'},
      {key:'Content-Security-Policy',value:"base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src-attr 'none'"},
      ...(process.env.NODE_ENV==='production'?[{key:'Strict-Transport-Security',value:'max-age=31536000'}]:[]),
    ]},{
      source:'/api/:path*',headers:[{key:'Cross-Origin-Resource-Policy',value:'same-origin'},{key:'X-Robots-Tag',value:'noindex, nofollow'}],
    },{
      source:'/:area(dashboard|classrooms|workspace|messages|projects|settings|notifications|admin|report|ai|viva|invite|sign-in|sign-up)/:path*',
      headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}],
    }];
  },
};
export default config;

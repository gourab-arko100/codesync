import {afterEach,expect,test,vi} from 'vitest';
import {type NextFetchEvent,NextRequest} from 'next/server';

const identity=vi.hoisted(()=>({id:'user_allowed'}));
vi.mock('@clerk/nextjs/server',async load=>{
  const actual=await load<typeof import('@clerk/nextjs/server')>();
  return {...actual,clerkMiddleware:(handler:(auth:unknown,request:NextRequest)=>Promise<Response|undefined>)=>
    (request:NextRequest)=>handler({protect:async()=>({userId:identity.id})},request)};
});
import proxy from '../apps/web/proxy';

afterEach(()=>vi.unstubAllEnvs());
const request=(path:string)=>proxy(new NextRequest('https://staging.example.com'+path), {} as NextFetchEvent);

test('restricted staging gates private web routes and APIs before application handlers',async()=>{
  vi.stubEnv('CODESYNC_STAGING_MODE','true');
  vi.stubEnv('CODESYNC_STAGING_USER_IDS','user_allowed');
  vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY','fixture-present');
  identity.id='user_unlisted';
  for(const path of ['/dashboard','/workspace/example','/classrooms','/admin','/invite/example','/api/messaging','/api/projects/example/export']){
    const denied=await request(path);
    expect(denied?.status).toBe(403);
    expect(denied?.headers.get('cache-control')).toBe('private, no-store');
  }
  for(const path of ['/','/api/health','/api/clerk','/api/github/webhook'])expect(await request(path)).toBeUndefined();
  identity.id='user_allowed';
  expect(await request('/workspace/example')).toBeUndefined();
  vi.stubEnv('CODESYNC_STAGING_USER_IDS','');
  expect((await request('/workspace/example'))?.status).toBe(403);
  vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY','');
  expect((await request('/api/messaging'))?.status).toBe(503);
});

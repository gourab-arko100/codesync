import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import {stagingAllows,stagingRestricted} from '@codesync/shared';
const protectedRoute = createRouteMatcher(['/dashboard(.*)', '/classrooms(.*)', '/workspace(.*)', '/messages(.*)', '/projects(.*)', '/settings(.*)', '/notifications(.*)', '/admin(.*)', '/report(.*)', '/ai(.*)', '/viva(.*)']);
const publicEndpoints=new Set(['/api/health','/api/clerk','/api/github/webhook']);
const stagingGate=(request:Parameters<typeof protectedRoute>[0])=>{
  const path=new URL(request.url).pathname;
  return stagingRestricted(process.env)&&(protectedRoute(request)||path.startsWith('/invite/')||
    path.startsWith('/api/')&&!publicEndpoints.has(path));
};
const configured = clerkMiddleware(async (auth, request) => {
  if(stagingGate(request)){
    const {userId}=await auth.protect();
    if(!stagingAllows(userId,process.env))
      return new NextResponse('This CodeSync staging workspace is restricted.',{status:403,headers:{'Cache-Control':'private, no-store'}});
  }else if(protectedRoute(request))await auth.protect();
});
export default function proxy(...args: Parameters<typeof configured>) {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    if(stagingGate(args[0]))return new NextResponse('Staging authentication is unavailable.',{status:503,headers:{'Cache-Control':'no-store'}});
    if (protectedRoute(args[0])) return NextResponse.redirect(new URL('/setup', args[0].url));
    return NextResponse.next();
  }
  return configured(...args);
}
export const config = {matcher: ['/((?!_next|.*\\..*).*)', '/api/(.*)']};

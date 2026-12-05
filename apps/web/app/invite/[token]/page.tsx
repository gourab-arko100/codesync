import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { Header } from '../../site';
import { Join } from './join';
export default async function Page({params}: {params: Promise<{token: string}>}) {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) redirect('/setup');
  const {token} = await params;
  const session = await auth();
  if (!session.userId) return session.redirectToSignIn({returnBackUrl: '/invite/' + token});
  return <><Header/><main id="main-content" tabIndex={-1} className="readable"><h1>Project invitation</h1><Join token={token}/></main></>;
}

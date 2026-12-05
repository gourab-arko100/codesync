import { SignIn } from '@clerk/nextjs';
import { redirect } from 'next/navigation';
import { Header } from '../../site';
export default function Page() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) redirect('/setup');
  return <><Header/><main id="main-content" tabIndex={-1} className="auth-page"><SignIn path="/sign-in" routing="path" signUpUrl="/sign-up"/></main></>;
}

export const metadata={title:"Sign in"};

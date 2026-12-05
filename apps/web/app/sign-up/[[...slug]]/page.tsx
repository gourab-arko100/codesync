import { SignUp } from '@clerk/nextjs';
import { redirect } from 'next/navigation';
import { Header } from '../../site';
export default function Page() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) redirect('/setup');
  return <><Header/><main id="main-content" tabIndex={-1} className="auth-page"><SignUp path="/sign-up" routing="path" signInUrl="/sign-in"/></main></>;
}

export const metadata={title:"Sign up"};

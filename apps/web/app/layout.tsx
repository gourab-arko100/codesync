import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import {EditorCacheCleanup} from './editor-cache';
import {SignedInBell} from './notifications/center';
import './globals.css';
import {siteOrigin} from '../lib/site-origin';

const title='CodeSync — Collaborative Coding & Academic Workspace';
const description='CodeSync brings collaborative coding, project management, AI-assisted learning and academic submissions together in one professional workspace.';

export const metadata: Metadata = {
  metadataBase: siteOrigin(),
  title:{default:title,template:'%s · CodeSync'},
  description,
  icons:{icon:[{url:'/brand/codesync.svg',type:'image/svg+xml'},{url:'/brand/codesync-32.png',sizes:'32x32',type:'image/png'},{url:'/brand/codesync-16.png',sizes:'16x16',type:'image/png'}]},
  manifest:'/manifest.webmanifest',
  openGraph:{siteName:'CodeSync',title,type:'website',description},
  twitter:{card:'summary_large_image',title,description,images:['/opengraph-image.png']},
};
export default function Layout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
    ? <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" signInFallbackRedirectUrl="/dashboard" signUpFallbackRedirectUrl="/dashboard"><EditorCacheCleanup/><SignedInBell/>{children}</ClerkProvider>
    : children}</body></html>;
}

import Link from 'next/link';
import type {ReactNode} from 'react';
import {ArrowUpRight} from 'lucide-react';

export function Brand() {
  return <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true"/>CodeSync</Link>;
}
export function Header({navigation}:{navigation?:ReactNode}={}) {
  return <header className="site-header"><a className="skip-link" href="#main-content">Skip to content</a><div className="head-inner"><Brand/>{navigation??<nav aria-label="Main navigation">
    <Link href="/guide#features">Features</Link><Link href="/guide#how-it-works">How it works</Link><Link href="/guide#docs">Docs</Link>
  </nav>}<div className="head-actions"><Link href="/sign-in">Sign in</Link><Link className="button small" href="/dashboard">Open workspace <ArrowUpRight size={15}/></Link></div></div></header>;
}
export function Footer() {
  return <footer className="footer"><Brand/><nav aria-label="Footer navigation"><Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></footer>;
}

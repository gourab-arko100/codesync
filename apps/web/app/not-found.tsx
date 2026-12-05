import Link from 'next/link';
import { Header, Footer } from './site';
export default function NotFound() {
  return <><Header/><main id="main-content" tabIndex={-1} className="readable"><h1>Page missing</h1><p>The page may have moved or you may need access to the project.</p><Link className="button" href="/">Back to CodeSync</Link></main><Footer/></>;
}

import Link from 'next/link';
import { ArrowRight, Braces, FileCode2, Folder, GitBranch, GitPullRequest, ListTodo, MessagesSquare, Radio, Terminal } from 'lucide-react';
import { Header, Footer } from './site';

const tabs = [{icon: Braces, name: 'Collaborative editing'}, {icon: ListTodo, name: 'Project planning'}, {icon: MessagesSquare, name: 'Project chat'}];
const example = [
  ['comment', '// Keep each project milestone in one place.'],
  ['purple', 'type Milestone = {'],
  ['plain', '  title: string;'],
  ['plain', '  complete: boolean;'],
  ['purple', '};'],
  ['', ''],
  ['purple', 'export function progress(items: Milestone[]) {'],
  ['plain', '  if (!items.length) return 0;'],
  ['plain', '  const done = items.filter(item => item.complete);'],
  ['plain', '  return Math.round((done.length / items.length) * 100);'],
  ['purple', '}'],
];
export const metadata={alternates:{canonical:'/'}};

export default function Home() {
  return <><Header/><main id="main-content" tabIndex={-1}>
    <section className="hero">
      <div className="eyebrow"><span/> THE ACADEMIC DEVELOPMENT WORKSPACE</div>
      <h1>Build together.<br/><em>Ship with confidence.</em></h1>
      <p>From the first line of code to the final submission.<br className="desktop"/> One workspace for team coding, reviews, and academic submissions.</p>
      <div className="hero-actions"><Link href="/dashboard" className="button">Open workspace <ArrowRight size={17}/></Link><Link href="/guide#how-it-works" className="button secondary">See how it works</Link></div>
    </section>
    <section className="preview-wrap" aria-label="Illustrative workspace preview">
      <div className="preview-caption"><span><Radio size={14}/> WORKSPACE PREVIEW</span><span>Example project</span></div>
      <div className="preview">
        <div className="preview-top"><i/><i/><i/><strong><GitBranch size={14}/> Campus Planner</strong><span>Project workspace</span></div>
        <div className="preview-body">
          <aside><h3>EXPLORER</h3><p><Folder size={14}/> campus-planner</p><p className="indent"><Folder size={14}/> src</p><p className="selected"><FileCode2 size={14}/> milestones.ts</p><p className="indent"><FileCode2 size={14}/> README.md</p></aside>
          <div className="preview-editor"><div className="mock-tab"><FileCode2 size={14}/> milestones.ts</div><pre>{example.map(([style, line], i) => <span key={i} className={'code-line ' + style}><b>{i + 1}</b>{line || ' '}</span>)}</pre></div>
          <aside className="preview-chat"><h3><MessagesSquare size={14}/> PROJECT CHAT</h3><div><strong>Sam</strong><small>10:42</small><p>I added the milestone model.</p></div><div><strong>Alex</strong><small>10:45</small><p>I’ll check how empty projects render.</p></div></aside>
        </div>
        <div className="preview-status"><span><GitPullRequest size={13}/> Project files</span><span><Terminal size={13}/> TypeScript</span></div>
      </div>
      <div className="capabilities">{tabs.map(({icon: Icon,name}) => <span key={name}><Icon size={17}/>{name}</span>)}</div>
    </section>
    <section className="home-details"><h2>Give group projects a shared home.</h2><div className="feature-grid">
      <article><Braces/><h3>Edit side by side</h3><p>Open the same source file, see collaborator cursors, and merge edits in a shared document.</p></article>
      <article><ListTodo/><h3>See what’s next</h3><p>Move work from To do to Done on the project board and review the recorded activity.</p></article>
      <article><MessagesSquare/><h3>Keep project context close</h3><p>Discuss decisions in a private project thread alongside the files your team is editing.</p></article>
    </div></section>
  </main><Footer/></>;
}

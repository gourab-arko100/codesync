import type {Metadata} from 'next';
import Link from 'next/link';
import {ArrowDown,ArrowRight,ArrowUp,BookOpen,CodeXml,FileCheck2,GitPullRequest,ShieldCheck,Users} from 'lucide-react';
import type {ReactNode} from 'react';
import {editingOnly,runtimes} from '../../lib/execution/registry';
import {Footer,Header} from '../site';
import {audiences,documentation,faq,features,workflow} from './content';
import {GuideAnchor,GuideNavigation,GuideNavigationState} from './navigation';
import './guide.css';

const title='Features, Documentation & FAQ | CodeSync';
const description="Explore CodeSync's collaborative coding tools, project management, AI assistance, academic workflows, documentation and frequently asked questions.";
export const metadata:Metadata={
  title:{absolute:title},description,alternates:{canonical:'/guide'},
  openGraph:{title,description,url:'/guide',type:'website',siteName:'CodeSync',images:[{url:'/opengraph-image.png',alt:'CodeSync — Collaborative coding. Academic workspace.'}]},
  twitter:{card:'summary_large_image',title,description,images:['/opengraph-image.png']},
};

const journey=[
  {icon:Users,label:'Start a project',detail:'Workspace, roles and invitations'},
  {icon:CodeXml,label:'Build together',detail:'Shared editor, tasks and project chat'},
  {icon:GitPullRequest,label:'Review the work',detail:'Feedback, debugging and saved revisions'},
  {icon:FileCheck2,label:'Prepare your submission',detail:'Reports, a verified ZIP or a classroom attempt'},
];
const runtimeNotes:Record<(typeof runtimes)[number]['id'],[string,string,string]>={
  javascript:['Browser execution','Relative project modules','Standard input through prompt(); no npm installs.'],
  typescript:['Browser execution','Relative project modules','WASM transpilation; no full type checking.'],
  python:['Browser execution','Selected project files','Pyodide standard library; no package installs.'],
  sqlite:['Browser execution','Single SQL script','In-memory SQLite resets each run; no stdin.'],
  preview:['Website preview','Relative HTML, styles and scripts','Isolated preview with limited DOM support.'],
};

function Section({id,title,intro,children}:{id:string;title:string;intro?:string;children:ReactNode}){
  return <section className="guide-section" id={id} aria-labelledby={id+'-heading'} tabIndex={-1}>
    <h2 id={id+'-heading'}>{title}</h2>
    {intro&&<p className="guide-intro">{intro}</p>}
    {children}
  </section>;
}

export default function GuidePage(){
  return <div className="guide-shell" id="top" tabIndex={-1}>
    <GuideNavigationState>
      <Header navigation={<GuideNavigation variant="header"/>}/>
      <main id="main-content" tabIndex={-1} className="guide-main">
        <section className="guide-hero" aria-labelledby="guide-title">
          <div className="guide-hero-copy">
            <p className="guide-eyebrow">Explore CodeSync</p>
            <h1 id="guide-title">Everything your team needs to <span>build together.</span></h1>
            <p className="guide-lede">CodeSync brings collaborative coding, team communication, project management, AI-assisted learning and academic workflows into one connected workspace.</p>
            <p className="guide-tagline">From the first line of code to the final submission.</p>
            <div className="guide-actions">
              <Link href="/dashboard" className="button">Open workspace <ArrowRight size={17} aria-hidden="true"/></Link>
              <GuideAnchor id="features" className="button secondary">Explore features <ArrowDown size={17} aria-hidden="true"/></GuideAnchor>
            </div>
          </div>
          <GuideNavigation variant="mobile"/>
          <figure className="guide-diagram">
            <figcaption><BookOpen size={17} aria-hidden="true"/> A project in CodeSync</figcaption>
            <ol>{journey.map(({icon:Icon,label,detail})=><li key={label}>
              <span className="guide-diagram-icon"><Icon size={20} aria-hidden="true"/></span>
              <div><strong>{label}</strong><span>{detail}</span></div>
            </li>)}</ol>
          </figure>
        </section>
        <div className="guide-layout">
          <GuideNavigation variant="desktop"/>
          <div className="guide-content">
            <Section id="overview" title="What is CodeSync?">
              <p>CodeSync gives students, developers, project teams and educators a browser-based place to develop and organize a project. A team can edit a shared file, discuss changes, assign work and request a review in the same project.</p>
              <p>As the project develops, the team can use configured AI assistance, document technical decisions, generate reports and prepare a submission package. Educators can manage classrooms and receive official assignment attempts. Dedicated tools still serve workflows outside this shared project lifecycle.</p>
            </Section>
            <Section id="features" title="Features" intro="Explore what the workspace supports, from the first shared file to the version you submit.">
              <div className="guide-feature-list">{features.map(({icon:Icon,title,description,capabilities,example,...rest})=>
                <article key={title} className="guide-feature">
                  <div className="guide-feature-title"><Icon size={21} aria-hidden="true"/><h3>{title}</h3></div>
                  <div className="guide-feature-copy"><p>{description}</p>
                    <ul>{capabilities.map(capability=><li key={capability}>{capability}</li>)}</ul>
                    <p className="guide-example"><strong>In practice</strong> {example}</p>
                    {'limit'in rest&&<p className="guide-feature-note">{rest.limit}</p>}
                  </div>
                </article>)}</div>
            </Section>
            <Section id="how-it-works" title="How it works" intro="Follow one project from account setup through preparation for your viva.">
              <ol className="guide-timeline">{workflow.map(([step,detail],index)=><li key={step}>
                <span className="guide-step" aria-hidden="true">{index+1}</span>
                <div><h3>{step}</h3><p>{detail}</p></div>
              </li>)}</ol>
            </Section>
            <Section id="who-its-for" title="Who is CodeSync for?">
              <div className="guide-audiences">{audiences.map(([name,use])=><article key={name}><h3>{name}</h3><p>{use}</p></article>)}</div>
            </Section>
            <Section id="docs" title="Documentation" intro="Find the controls you’ll use in the dashboard, workspace and classroom.">
              <nav aria-label="Documentation topics" className="guide-doc-nav">{documentation.map(topic=><GuideAnchor key={topic.id} id={topic.id}>{topic.title}</GuideAnchor>)}</nav>
              {documentation.map(topic=><article className="guide-doc" key={topic.id} id={topic.id} tabIndex={-1}>
                <h3>{topic.title}</h3>
                <ol>{topic.steps.map(step=><li key={step}>{step}</li>)}</ol>
              </article>)}
            </Section>
            <Section id="languages" title="Supported programming languages" intro="The editor accepts all the languages below. Running code or opening a preview depends on the file type.">
              <div className="guide-table-wrap" tabIndex={0} role="region" aria-label="Scrollable language support table">
                <table className="guide-table">
                  <caption>Editor and browser runtime support</caption>
                  <thead><tr><th scope="col">Language</th><th scope="col">Editing</th><th scope="col">Execution</th><th scope="col">Multi-file</th><th scope="col">Limits</th></tr></thead>
                  <tbody>
                    {runtimes.flatMap(runtime=>{
                      const [execution,multi,limit]=runtimeNotes[runtime.id];
                      return (runtime.id==='preview'?['HTML','CSS']:[runtime.name]).map(name=><tr key={name}>
                        <th scope="row">{name}</th><td>Yes</td><td><span className="guide-support">{execution}</span></td><td>{multi}</td><td>{limit}</td>
                      </tr>);
                    })}
                    {editingOnly.map(language=><tr key={language.name}><th scope="row">{language.name}</th><td>Yes</td><td>Editing only</td><td>—</td><td>No browser runner.</td></tr>)}
                  </tbody>
                </table>
              </div>
            </Section>
            <Section id="security" title="Security and privacy">
              <div className="guide-privacy"><ShieldCheck size={23} aria-hidden="true"/>
                <div><h3>Account and project access</h3><p>CodeSync uses Clerk to authenticate accounts and checks project roles for private source, messaging and supported attachment access. Invite only the people who should have access. Review memberships and remove access when it is no longer needed.</p>
                <h3>AI context and academic records</h3><p>Review the context preview before sending material to Gemini. Classroom staff get scoped access to class records and submitted work. Published grades are available through the classroom workflow, while private conversations and AI practice remain separate.</p>
                <h3>Execution and recovery</h3><p>Supported code runs inside browser isolation. Snapshots capture saved data, and editor acknowledgments track the saved revision for an individual document. Download an available local draft before closing if a save cannot finish.</p>
                <Link href="/privacy">Read the privacy information <ArrowRight size={15} aria-hidden="true"/></Link></div>
              </div>
            </Section>
            <Section id="faq" title="Frequently asked questions">
              {faq.map(({category,items})=><div className="guide-faq-group" key={category}>
                <h3>{category}</h3>
                {items.map(([question,answer])=><details className="guide-faq" key={question}><summary>{question}</summary><p>{answer}</p></details>)}
              </div>)}
            </Section>
            <section className="guide-close" aria-labelledby="guide-close-title">
              <h2 id="guide-close-title">Your next project starts here.</h2>
              <p>Bring your code, teammates, tasks and academic work together in one connected workspace.</p>
              <div className="guide-actions"><Link className="button" href="/dashboard">Open workspace <ArrowRight size={17} aria-hidden="true"/></Link>
                <GuideAnchor id="top" className="button secondary">Back to top <ArrowUp size={17} aria-hidden="true"/></GuideAnchor></div>
            </section>
          </div>
        </div>
      </main>
      <Footer/>
    </GuideNavigationState>
  </div>;
}

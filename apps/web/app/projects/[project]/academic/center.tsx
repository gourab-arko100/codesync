'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import {useState} from 'react';
import {academicHome,changeDocumentation,changePackage,previewReport,readDocumentation,readPackage,readReport,saveAcademicProfile,saveReport,shareReport} from '../../../../lib/academic/actions';
import {categories,reportInput,reportKinds,sections,submissionInput,type ReportData,type ReportInput,type SubmissionInput} from '../../../../lib/academic/contracts';
import type {PackageValidation} from '../../../../lib/academic/package';
import {templateNames} from '../../../../lib/academic/templates';
import {mutateProject} from '../../../../lib/actions';

const Assistant=dynamic(()=>import('../../../ai/assistant').then(module=>module.Assistant),{ssr:false});
type Data=NonNullable<Awaited<ReturnType<typeof academicHome>>['data']>;
type Doc=NonNullable<Awaited<ReturnType<typeof readDocumentation>>['data']>;
const projectFields=['institution','department','courseCode','courseTitle','semester','year','section','title','description','objectives','supervisor','team','deadline','type'];
const personalFields=['name','studentId','department','role','responsibility','institution'];
const defaults:Record<string,ReportInput['sections']>={
  team:['Team','Tasks','Editing','Contributions','Reviews','Milestones','Activity'],
  individual:['Team','Tasks','Editing','Contributions','Reviews','Milestones','Activity'],
  progress:['Team','Tasks','Reviews','Milestones','Activity'],tasks:['Tasks','Activity'],reviews:['Reviews'],debugging:['Debugging'],activity:['Activity','Milestones'],
  technical:['Documentation','Team','Tasks','Contributions'],custom:['Team'],
};
const display=(key:string)=>key.replace(/([A-Z])/g,' $1').replace(/^./,value=>value.toUpperCase());
const getIds=(node:HTMLSelectElement)=>Array.from(node.selectedOptions,item=>item.value);

function Preview({report}:{report:ReportData}){
  return <article className="academic-preview" aria-label="Report preview"><h2>{report.title}</h2><p>{report.project} · {report.period}</p>
    {report.contents&&<details open><summary>Contents</summary><ol>{report.groups.map((group,i)=><li key={i}>{group.title}</li>)}</ol></details>}
    {report.groups.map((group,i)=><section key={i}><h3>{group.title}</h3>{group.note&&<p>{group.note}</p>}
      {group.bars?.map(item=><label key={item.label} className="work-metric">{item.label} · {item.value}<meter min={0} max={Math.max(1,...group.bars!.map(bar=>bar.value))} value={item.value}/></label>)}
      {group.columns&&<div className="academic-table"><table><thead><tr>{group.columns.map((column,j)=><th key={j}>{column}</th>)}</tr></thead>
        <tbody>{group.rows?.map((row,j)=><tr key={j}>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table>
        {!group.rows?.length&&<p>No matching records.</p>}</div>}
      {group.paragraphs?.map((value,j)=><p className="work-body" key={j}>{value}</p>)}
    </section>)}
  </article>;
}

export function SafeMarkdown({text}:{text:string}){
  return <div className="academic-markdown">{text.split('\n').map((line,index)=>{
    const title=/^(#{1,6})\s+(.+)$/.exec(line);
    if(title)return title[1].length<=2?<h3 key={index}>{title[2]}</h3>:<h4 key={index}>{title[2]}</h4>;
    if(/^[-*]\s/.test(line))return <div key={index}>• {line.slice(2)}</div>;
    return line?<p key={index}>{line}</p>:<br key={index}/>;
  })}</div>;
}

export function AcademicCenter({project,initial,initialTab}:{project:string;initial:Data;initialTab:string}){
  const [data,setData]=useState(initial);
  const [tab,setTab]=useState(initialTab);
  const [page,setPage]=useState(1);
  const [err,setErr]=useState('');
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  const [report,setReport]=useState<ReportInput>(()=>reportInput.parse({title:(initial.name+' team report').slice(0,140),kind:'team',sections:defaults.team}));
  const [preview,setPreview]=useState<ReportData>();
  const [selectedReport,setSelectedReport]=useState('');
  const [doc,setDoc]=useState<Doc>();
  const [docId,setDocId]=useState('');
  const [ai,setAi]=useState(false);
  const [aiAction,setAiAction]=useState<'Draft README'|'Draft documentation'|'Explain architecture'|'Explain file'>('Draft documentation');
  const [config,setConfig]=useState<SubmissionInput>(()=>submissionInput.parse({title:(initial.name+' submission').slice(0,120)}));
  const [draft,setDraft]=useState('');
  const [validation,setValidation]=useState<PackageValidation>();
  const [packageState,setPackageState]=useState('');
  const [manifest,setManifest]=useState<unknown>();
  const base='/projects/'+project;
  const endpoint='/api/projects/'+project+'/academic';
  const download=(id:string,format:string)=>endpoint+'?id='+id+'&format='+format;
  async function refresh(next=page){
    const result=await academicHome(project,next);
    if(result.data){setData(result.data);setPage(next);}else setErr(result.error??'Academic workspace unavailable.');
  }
  async function operate(action:()=>Promise<void>){
    setErr('');setNote('');setBusy(true);
    try{await action();}catch(error){setErr(error instanceof Error?error.message:'The operation failed.');}
    finally{setBusy(false);}
  }
  async function loadDoc(id:string){
    await operate(async()=>{const result=await readDocumentation(project,id);if(!result.data)throw new Error(result.error);setDoc(result.data);setDocId(id);});
  }
  function updateReport(patch:Partial<ReportInput>){
    setReport(old=>({...old,...patch}));setPreview(undefined);setSelectedReport('');
  }
  function updatePackage(patch:Partial<SubmissionInput>){setConfig(old=>({...old,...patch}));setValidation(undefined);setManifest(undefined);}
  function checkReport(generate:boolean){
    return operate(async()=>{
      const result=await saveReport(project,report,generate);
      if(!result.data)throw new Error(result.error);
      setSelectedReport(generate?result.data:'');
      if(generate){
        const value=await readReport(project,result.data);
        if(value.data?.data)setPreview(value.data.data as ReportData);
      }
      setNote(generate?'Generated report saved.':'Private report configuration saved.');
      await refresh();
    });
  }
  async function openReport(id:string){
    await operate(async()=>{
      const result=await readReport(project,id);
      if(!result.data)throw new Error(result.error);
      setReport(reportInput.parse(result.data.configuration));setPreview(result.data.data as ReportData|undefined);setSelectedReport(result.data.data?id:'');
    });
  }
  async function openDraft(id:string){
    const result=await readPackage(project,id);
    if(!result.data)throw new Error(result.error);
    setConfig(submissionInput.parse(result.data.configuration));setDraft(id);setPackageState(result.data.status);setValidation(result.data.validation as PackageValidation|undefined);setManifest(result.data.manifest);
  }
  const tabNames=[['reports','Report Center'],['documentation','Documentation'],['submission','Submission preparation'],['profiles','Academic profiles']];
  return <>
    <nav className="dashboard-views academic-controls" aria-label="Academic workspace sections">{tabNames.map(([id,label])=><button aria-pressed={tab===id} key={id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {err&&<p role="alert">{err}</p>}{note&&<p role="status">{note}</p>}{busy&&<p role="status">Working…</p>}
    {tab==='profiles'&&<div className="work-details-grid">
      <section><h2>Project profile</h2><form className="work-form" onSubmit={event=>{
        event.preventDefault();const values=Object.fromEntries(new FormData(event.currentTarget));
        void operate(async()=>{const result=await saveAcademicProfile(project,values,false);if(result.error)throw new Error(result.error);await refresh();setNote('Academic project profile saved.');});
      }}><fieldset disabled={!data.owner||busy}>{projectFields.map(key=><label key={key}>{display(key)} {key==='description'||key==='objectives'?<textarea name={key} maxLength={1500} defaultValue={data.profile[key]}/>:<input name={key} maxLength={160} defaultValue={data.profile[key]}/>}</label>)}</fieldset>
      {data.owner&&<button disabled={busy}>Save project profile</button>}</form></section>
      <section><h2>My report profile</h2><p>Preview your optional information here. Your student ID appears only in reports that request identifiers and while you have explicitly permitted inclusion at generation time.</p>
      <form className="work-form" onSubmit={event=>{
        event.preventDefault();const fields=new FormData(event.currentTarget);
        void operate(async()=>{const result=await saveAcademicProfile(project,Object.fromEntries(personalFields.map(key=>[key,fields.get(key)])),true,fields.has('allow'));if(result.error)throw new Error(result.error);await refresh();setNote('Your academic profile was saved.');});
      }}>
        {personalFields.map(key=><label key={key}>{display(key)} <input name={key} maxLength={key==='responsibility'?200:key==='studentId'?80:100} defaultValue={data.personal?.profile[key]}/></label>)}
        <label><input name="allow" type="checkbox" defaultChecked={data.personal?.shareId}/> Permit project reports to include my student ID</label>
        <button disabled={busy||!data.active}>Save my profile</button>
      </form></section>
    </div>}
    {tab==='reports'&&<>
      <h2>Report Center</h2><p>Build a report from saved project records. Saved exports are private to their creator.</p>
      <div className="work-form academic-controls">
        <label>Report title <input value={report.title} maxLength={140} onChange={event=>updateReport({title:event.target.value})}/></label>
        <label>Report type <select value={report.kind} onChange={event=>{const kind=event.target.value as ReportInput['kind'];updateReport({kind,sections:defaults[kind]});}}>{reportKinds.map(kind=><option value={kind} key={kind}>{display(kind)}</option>)}</select></label>
        <div className="work-controls"><label>From (UTC) <input type="date" value={report.from??''} onChange={event=>updateReport({from:event.target.value||undefined})}/></label><label>Through (UTC) <input type="date" value={report.to??''} onChange={event=>updateReport({to:event.target.value||undefined})}/></label></div>
        <label>Contributors <select multiple value={report.contributors} onChange={event=>updateReport({contributors:getIds(event.currentTarget)})}>{data.team.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        {report.kind==='individual'&&<p className="muted">Choose one current project member.</p>}
        <label>Task status <select value={report.status??''} onChange={event=>updateReport({status:(event.target.value||undefined) as ReportInput['status']})}><option value="">All statuses</option>{['todo','doing','review','done'].map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Task priority <select value={report.priority??''} onChange={event=>updateReport({priority:(event.target.value||undefined) as ReportInput['priority']})}><option value="">All priorities</option>{['Low','Medium','High','Urgent'].map(value=><option key={value}>{value}</option>)}</select></label>
        <fieldset><legend>Included sections</legend>{sections.map(section=><label key={section}><input type="checkbox" checked={report.sections.includes(section)} onChange={event=>updateReport({sections:event.target.checked?[...report.sections,section]:report.sections.filter(item=>item!==section)})}/> {section}</label>)}</fieldset>
        <fieldset><legend>Export options</legend>{(['cover','contents','charts','identifiers'] as const).map(key=><label key={key}><input type="checkbox" checked={report[key]} onChange={event=>updateReport({[key]:event.target.checked})}/> {key==='identifiers'?'Include consented student IDs':display(key)}</label>)}</fieldset>
        <label>Paper <select value={report.size} onChange={event=>updateReport({size:event.target.value as ReportInput['size']})}><option value="A4">A4</option><option value="LETTER">US Letter</option></select></label>
        <label>Theme <select value={report.theme} onChange={event=>updateReport({theme:event.target.value as ReportInput['theme']})}><option value="blue">Blue</option><option value="ink">Ink</option></select></label>
        {report.sections.includes('Documentation')&&<details open><summary>Technical report sections</summary>
          <label>Import saved documentation <select multiple value={report.docs} onChange={event=>updateReport({docs:getIds(event.currentTarget).slice(0,12)})}>{data.docs.map(item=><option key={item.id} value={item.id}>{item.path}</option>)}</select></label>
          {report.technical.map((section,index)=><fieldset key={index}><legend>Section {index+1}</legend>
            <label>Heading <input value={section.title} maxLength={100} onChange={event=>updateReport({technical:report.technical.map((item,i)=>i===index?{...item,title:event.target.value}:item)})}/></label>
            <label>Text <textarea value={section.body} maxLength={6000} onChange={event=>updateReport({technical:report.technical.map((item,i)=>i===index?{...item,body:event.target.value}:item)})}/></label>
            <label>Origin <select value={section.origin} onChange={event=>updateReport({technical:report.technical.map((item,i)=>i===index?{...item,origin:event.target.value as typeof section.origin}:item)})}><option>User-written</option><option>Reviewed AI draft</option></select></label>
            <button disabled={index===0} onClick={()=>{const next=[...report.technical];[next[index-1],next[index]]=[next[index],next[index-1]];updateReport({technical:next});}}>Move up</button>
            <button onClick={()=>updateReport({technical:report.technical.filter((_,i)=>i!==index)})}>Remove section</button>
          </fieldset>)}
          <button disabled={report.technical.length>=18} onClick={()=>updateReport({technical:[...report.technical,{title:'New section',body:'',origin:'User-written'}]})}>Add section</button>
          <button onClick={()=>{setAiAction('Draft documentation');setAi(value=>!value);}}>Open private drafting assistant</button>
        </details>}
        <label>Additional notes <textarea value={report.notes} maxLength={3000} onChange={event=>updateReport({notes:event.target.value})}/></label>
      </div>
      <div className="work-controls academic-controls">
        <button disabled={busy} onClick={()=>void operate(async()=>{const result=await previewReport(project,report);if(!result.data)throw new Error(result.error);setPreview(result.data);setSelectedReport('');})}>Preview report</button>
        <button disabled={busy||!data.active} onClick={()=>void checkReport(false)}>Save configuration</button><button disabled={busy||!data.active} onClick={()=>void checkReport(true)}>Generate and retain report</button>
        {preview&&<button onClick={()=>window.print()}>Print preview</button>}
        {selectedReport&&(['pdf','csv','json'] as const).map(format=><a key={format} href={download(selectedReport,format)}>Download {format.toUpperCase()}</a>)}
      </div>
      {preview&&<Preview report={preview}/>}

      <section className="academic-controls"><h3>Reports shared with you</h3>{data.shared.length?<ul>{data.shared.map(row=><li key={row.id}>{row.title}{' '}
        <a href={'/api/projects/'+project+'/academic?format=pdf&id='+row.id}>PDF</a>{' '}
        <a href={'/api/projects/'+project+'/academic?format=csv&id='+row.id}>CSV</a>{' '}
        <a href={'/api/projects/'+project+'/academic?format=json&id='+row.id}>JSON</a></li>)}</ul>:<p>No active report grants.</p>}</section>
      {data.canRevoke&&<details className="academic-controls"><summary>Manage report download access</summary>
        <p>Use reports without identifiers, private debugging, document text or notes. Recipients must be current project members.</p>
        {data.owner&&<form className="academic-form" onSubmit={event=>{
          event.preventDefault();const values=new FormData(event.currentTarget);
          if(!window.confirm('Grant this member seven days of access to download the generated report?'))return;
          void operate(async()=>{const result=await shareReport(project,String(values.get('report')),String(values.get('recipient')));
            if(result.error)throw new Error(result.error);await refresh();});
        }}><fieldset disabled={busy}><label>Generated report<select name="report" required><option value="">Choose…</option>
          {data.reports.filter(row=>row.generatedAt).map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
          <label>Recipient<select name="recipient" required><option value="">Choose…</option>{data.team.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
          <button>Grant download access</button></fieldset></form>}
        <ul>{data.outgoing.map(grant=><li key={grant.report+':'+grant.recipient}>{data.reports.find(row=>row.id===grant.report)?.title??'Generated report'} · {data.team.find(row=>row.id===grant.recipient)?.name??'Member'}
          {' · Expires '+new Date(grant.expires).toLocaleDateString()}{' '}
          <button disabled={busy} onClick={()=>void operate(async()=>{const result=await shareReport(project,grant.report,grant.recipient,true);if(result.error)throw new Error(result.error);await refresh();})}>Revoke</button></li>)}</ul>
      </details>}
      <section className="academic-controls"><h3>Private report history</h3>{data.reports.length?<ul className="plain-list">{data.reports.map(row=><li key={row.id}><button onClick={()=>void openReport(row.id)}>{row.title} · {row.generatedAt?'Generated':'Configuration'}</button>
        <button disabled={busy||!data.active} onClick={()=>{if(window.confirm('Delete this owned report record?'))void operate(async()=>{const result=await readReport(project,row.id,true);if(result.error)throw new Error(result.error);if(selectedReport===row.id){setSelectedReport('');setPreview(undefined);}await refresh();});}}>Delete</button></li>)}</ul>:<p>No saved reports.</p>}</section>
    </>}
    {tab==='documentation'&&<>
      <h2>Documentation center</h2><p>These entries use project Markdown files. Edit and rename the source in the workspace.</p>
      {data.writable&&<form className="work-controls" onSubmit={event=>{
        event.preventDefault();const fields=new FormData(event.currentTarget);
        void operate(async()=>{const result=await changeDocumentation(project,{type:'create',...Object.fromEntries(fields)});if(!result.data)throw new Error(result.error);await refresh();await loadDoc(result.data.id);});
      }}><label>Filename <input name="name" required maxLength={80}/></label>
        <label>Category <select name="category">{categories.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Template <select name="template">{templateNames.map(value=><option key={value}>{value}</option>)}</select></label>
        <button disabled={busy}>Create Markdown document</button></form>}
      <ul className="plain-list">{data.docs.map(item=><li key={item.id}><button onClick={()=>void loadDoc(item.id)}>{item.path}</button><span>{item.category}</span></li>)}</ul>
      {!data.docs.length&&<p>No registered documentation.</p>}
      {doc&&<section className="work-detail"><h3>{doc.path}</h3><Link href={'/workspace/'+project+'?file='+doc.file}>Open collaborative Markdown editor</Link>
        <SafeMarkdown text={doc.text}/>
        {data.writable&&<form className="work-controls" key={docId} onSubmit={event=>{
          event.preventDefault();const fields=new FormData(event.currentTarget);
          void operate(async()=>{const result=await changeDocumentation(project,{type:'organize',id:docId,category:fields.get('category'),position:Number(fields.get('position'))});if(result.error)throw new Error(result.error);await refresh();});
        }}><label>Category <select name="category" defaultValue={doc.category}>{categories.map(value=><option key={value}>{value}</option>)}</select></label>
          <label>Display order <input type="number" name="position" min={0} max={100} defaultValue={doc.position}/></label><button disabled={busy}>Save organization</button>
          <button type="button" disabled={busy} onClick={()=>{if(window.confirm('Move this Markdown file to project Trash?'))void operate(async()=>{const result=await mutateProject(project,{type:'file.delete',file:doc.file});if(result.error)throw new Error(result.error);setDoc(undefined);await refresh();});}}>Move to Trash</button>
        </form>}
      </section>}
      <div className="work-controls"><label>Private AI drafting action <select value={aiAction} onChange={event=>setAiAction(event.target.value as typeof aiAction)}>
        <option>Draft documentation</option><option>Draft README</option><option>Explain architecture</option><option>Explain file</option>
      </select></label><button onClick={()=>setAi(value=>!value)}>{ai?'Close drafting assistant':'Open drafting assistant'}</button></div>
    </>}
    {ai&&(tab==='documentation'||tab==='reports')&&<section className="work-detail"><h2>Private documentation drafts</h2><p>Verify claims, tests, and references before copying a draft into your documentation. Existing collaborative files stay under your control.</p>
      <Assistant key={aiAction+docId} project={project} seed={{action:aiAction,file:doc?.file}} compact/></section>}
    {tab==='submission'&&<>
      <h2>Submission preparation</h2><p>Prepare a package from saved source and your explicitly chosen supporting items. Check local sync before export.</p>
      <fieldset className="work-form" disabled={!data.writable||busy}>
        <label>Package name <input value={config.title} maxLength={120} onChange={event=>updatePackage({title:event.target.value})}/></label>
        <label><input type="checkbox" checked={config.source} onChange={event=>updatePackage({source:event.target.checked})}/> Include source</label>
        {config.source&&<><label>Source revision <select value={config.snapshot??''} onChange={event=>updatePackage({snapshot:event.target.value||undefined,sourceFiles:[]})}><option value="">Currently saved source</option>
          {data.snapshots.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          {!config.snapshot&&<label>Specific source files (empty means current tree) <select multiple value={config.sourceFiles} onChange={event=>updatePackage({sourceFiles:getIds(event.currentTarget)})}>{data.source.map(item=><option key={item.id} value={item.id}>{item.path}</option>)}</select></label>}</>}
        <label>Documentation <select multiple value={config.docs} onChange={event=>updatePackage({docs:getIds(event.currentTarget).slice(0,16)})}>{data.docs.map(item=><option key={item.id} value={item.id}>{item.path}</option>)}</select></label>
        <label>Owned generated reports <select multiple value={config.reports} onChange={event=>updatePackage({reports:getIds(event.currentTarget).slice(0,10)})}>{data.reports.filter(item=>item.generatedAt).map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label>Supporting files <select multiple value={config.support} onChange={event=>updatePackage({support:getIds(event.currentTarget).slice(0,12)})}>{data.source.map(item=><option key={item.id} value={item.id}>{item.path}</option>)}</select></label>
        <label><input type="checkbox" checked={config.requireAcademic} onChange={event=>updatePackage({requireAcademic:event.target.checked})}/> Require institution and course code</label>
        <label><input type="checkbox" checked={config.requireReadme} onChange={event=>updatePackage({requireReadme:event.target.checked})}/> Require source README</label>
        <label><input type="checkbox" checked={config.retain} onChange={event=>updatePackage({retain:event.target.checked})}/> Retain small ZIP in private Blob storage</label>
      </fieldset>
      <div className="work-controls">
        <button disabled={busy||!data.writable} onClick={()=>void operate(async()=>{
          const result=await changePackage(project,{type:draft&&!['generated','archived'].includes(packageState)?'update':'save',id:draft,configuration:config});
          if(!result.data)throw new Error(result.error);await openDraft(result.data.id);await refresh();setNote('Draft saved.');
        })}>{draft&&!['generated','archived'].includes(packageState)?'Save changes':'Save new draft'}</button>
        {draft&&<button disabled={busy||!data.writable} onClick={()=>void operate(async()=>{const result=await changePackage(project,{type:'save',configuration:config});if(!result.data)throw new Error(result.error);await openDraft(result.data.id);await refresh();})}>Duplicate configuration</button>}
        <button disabled={busy||!draft||!data.writable||['generated','archived'].includes(packageState)} onClick={()=>void operate(async()=>{
          const revised=await changePackage(project,{type:'update',id:draft,configuration:config});if(!revised.data)throw new Error(revised.error);
          const result=await changePackage(project,{type:'validate',id:draft});if(!result.data)throw new Error(result.error);await openDraft(draft);await refresh();
        })}>Validate draft</button>
        <button disabled={busy||!data.writable||!validation||validation.errors.length>0||packageState!=='prepared'} onClick={()=>void operate(async()=>{
          if(!window.confirm('Generate the validated package with these selected files and reports?'))return;
          const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:draft})});
          if(!response.ok)throw new Error((await response.json()).error??'Export failed.');
          const url=URL.createObjectURL(await response.blob());
          const element=document.createElement('a');element.href=url;element.download='CodeSync-Submission.zip';element.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
          await openDraft(draft);await refresh();setNote('ZIP generated.');
        })}>Generate and download ZIP</button>
      </div>
      {validation&&<section className="work-detail"><h3>Validation</h3><p>{validation.errors.length} blocking issues · {validation.warnings.length} warnings · {(validation.bytes/1024).toFixed(1)} KiB before compression</p>
        {validation.errors.length>0&&<ul>{validation.errors.map((item,i)=><li key={i}>{item}</li>)}</ul>}
        <details open><summary>Warnings</summary><ul>{validation.warnings.map((item,i)=><li key={i}>{item}</li>)}</ul></details>
        <details><summary>Included paths</summary><ul>{validation.included.map(item=><li key={item}>{item}</li>)}</ul></details>
        <details><summary>Excluded paths</summary><ul>{validation.excluded.map((item,i)=><li key={i}>{item}</li>)}</ul></details>
      </section>}
      {manifest!=null&&<details><summary>Generated manifest</summary><pre className="work-version">{JSON.stringify(manifest,null,2)}</pre></details>}
      <h3>Submission history</h3><ul className="plain-list">{data.packages.map(row=><li key={row.id}>
        <button onClick={()=>void operate(()=>openDraft(row.id))}>{row.title} · {row.status}</button><div className="work-controls">
        {row.asset&&<a href={download(row.id,'zip')}>Download retained ZIP</a>}
        {data.writable&&row.status!=='archived'&&<button disabled={busy} onClick={()=>void operate(async()=>{const result=await changePackage(project,{type:'archive',id:row.id});if(result.error)throw new Error(result.error);if(row.id===draft)await openDraft(row.id);await refresh();})}>Archive</button>}
        {data.writable&&<button disabled={busy} onClick={()=>{if(window.confirm('Delete this submission history record?'))void operate(async()=>{const result=await changePackage(project,{type:'delete',id:row.id});if(result.error)throw new Error(result.error);if(row.id===draft){setDraft('');setManifest(undefined);setValidation(undefined);}await refresh();});}}>Delete</button>}
        </div></li>)}</ul>{!data.packages.length&&<p>No submission records yet.</p>}
    </>}
    {(tab==='reports'||tab==='submission')&&<div className="work-controls academic-controls"><button disabled={busy||page===1} onClick={()=>void refresh(page-1)}>Previous records</button><button disabled={busy||!data.more} onClick={()=>void refresh(page+1)}>Next records</button></div>}
    <nav className="work-controls academic-controls"><Link href={base+'/history'}>Create or select a named snapshot</Link><Link href={base+'/contributions'}>Contribution dashboard</Link></nav>
  </>;
}

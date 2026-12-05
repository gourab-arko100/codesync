'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useState} from 'react';
import {changePlatform,loadPlatform} from '../../lib/platform-actions';

type Data=NonNullable<Awaited<ReturnType<typeof loadPlatform>>['data']>;
const metrics:Record<string,string>={registered:'Registered accounts',active30:'Recorded project actors in 30 days',projects:'Projects',
  activeProjects:'Active projects',archived:'Archived projects',files:'Recorded files (including Trash)',folders:'Recorded folders (including Trash)',
  tasks:'Tasks outside Trash',completed:'Completed tasks outside Trash',messages:'Visible messages',snapshots:'Retained snapshots',bytes:'Recorded Blob bytes',
  openReports:'Open or in review',resolvedReports:'Resolved reports',activeAssets:'Active file assets',trashAssets:'Trashed file assets',snapshotAssets:'Snapshot asset references',taskAttachments:'Task attachments',messageAttachments:'Message upload records',failedStorageCleanup:'Blob cleanup retries with failures'};
export function AdminConsole({data,page,search}:{data:Data;page:number;search:string}){
  const router=useRouter();
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [evidence,setEvidence]=useState<{id:string;text:string}>();
  const url=(page:number)=>'/admin?'+new URLSearchParams({area:data.section,page:String(page),q:search});
  async function perform(input:unknown,confirmed=true){
    if(confirmed&&!window.confirm('Apply this administrative action? The operation is audited.'))return;
    setBusy(true);setStatus('');
    try {
      const result=await changePlatform(input);
      if(result.data===undefined){setStatus(result.error??'Access unavailable.');return;}
      if(input&&typeof input==='object'&&'type' in input&&input.type==='evidence'&&'report' in input)setEvidence({id:String(input.report),text:result.data});
      else {setEvidence(undefined);setStatus('Administrative action recorded.');router.refresh();}
    }catch{setStatus('The operation could not be completed.');}
    finally{setBusy(false);}
  }
  const length=data.users?.length??data.projects?.length??data.reports?.length??data.audit?.length??data.announcements?.length??0;
  return <>
    <h2>{data.section[0].toUpperCase()+data.section.slice(1)}</h2>
    {data.section!=='overview'&&data.section!=='announcements'&&<form className="work-controls">
      <input type="hidden" name="area" value={data.section}/><label>Search <input type="search" name="q" defaultValue={search} maxLength={70}/></label><button>Search</button>
    </form>}
    <p role="status">{status}</p>
    {data.metrics&&data.diagnostics&&<><dl className="project-stats">{Object.entries(data.metrics).map(([name,total])=><div key={name}><dt>{metrics[name]}</dt><dd>{Number(total).toLocaleString()}</dd></div>)}</dl>
      <p className="muted">Activity reflects recorded project actions. Blob totals represent database metadata.</p>
      <h3>System health</h3><ul className="plain-list"><li>Application version <span>{data.diagnostics.version}</span></li><li>Database <span>{data.diagnostics.database}</span></li><li>Realtime <span>{data.diagnostics.realtime}</span></li><li>Private Blob <span>{data.diagnostics.blob?'Configured':'Unconfigured'}</span></li><li>Most recent maintenance <span>{data.diagnostics.maintenance?data.diagnostics.maintenance.kind+' · '+data.diagnostics.maintenance.outcome:'No completed run'}</span></li><li>Web uptime <span>{data.diagnostics.uptime} seconds</span></li></ul>
      <p>Run bounded integrity, reminder, and retention jobs with the restricted platform maintenance CLI.</p></>}
    {data.users?.slice(0,25).map(row=><article className="work-card" key={row.id}>
      <h3>{row.name}</h3><p className="muted">{row.username?'@'+row.username+' · ':''}{row.role} · {row.disabled?'Suspended or deleted':'Enabled'} · {row.joined?new Date(row.joined).toLocaleDateString():'Registration date unavailable'}</p><p>{row.memberships} project memberships · {row.authored} visible messages</p>
      <form className="work-controls" onSubmit={event=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        const operation=String(form.get('operation'));
        void perform(operation.startsWith('role:')?{type:'role',target:row.id,role:operation.slice(5),reason:form.get('reason')}:
          {type:'account',target:row.id,operation,reason:form.get('reason'),hours:Number(form.get('hours'))});
      }}><label>Action <select name="operation"><option value={row.disabled?'restore':'suspend'}>{row.disabled?'Restore account':'Suspend account'}</option>
        <option value="restrict">Restrict messaging</option><option value="unrestrict">Clear messaging restriction</option>
        {data.role==='super'&&['user','moderator','administrator'].map(role=><option key={role} value={'role:'+role}>Set role to {role}</option>)}
      </select></label><label>Restriction hours <input type="number" name="hours" min={1} max={720} defaultValue={24}/></label>
      <label>Reason <input name="reason" minLength={5} maxLength={500} required/></label><button disabled={busy}>Apply</button></form>
    </article>)}
    {data.projects?.slice(0,25).map(row=><article className="work-card" key={row.id}>
      <h3>{row.name}</h3><p className="muted">{row.owner??'Owner unavailable'} · {new Date(row.createdAt).toLocaleDateString()} · {row.quarantined?'Quarantined':row.archived?'Archived':'Active'}</p>
      <p>{row.members} members · {row.files} active files · {row.snapshots} snapshots · {Number(row.storage).toLocaleString()} recorded bytes</p>
      <form className="work-controls" onSubmit={event=>{event.preventDefault();void perform({type:'project',project:row.id,quarantine:!row.quarantined,reason:new FormData(event.currentTarget).get('reason')});}}>
        <label>Reason <input name="reason" minLength={5} maxLength={500} required/></label><button disabled={busy}>{row.quarantined?'Lift quarantine':'Quarantine project'}</button>
      </form>
      {row.quarantined&&!row.ownerAvailable&&data.role==='super'&&<form className="work-controls" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);void perform({type:'recover-owner',project:row.id,target:form.get('target'),reason:form.get('reason')});}}>
        <label>Existing member ID <input name="target" maxLength={128} required/></label><label>Recovery reason <input name="reason" minLength={5} maxLength={500} required/></label><button disabled={busy}>Assign a new owner</button>
      </form>}
    </article>)}
    {data.reports?.slice(0,25).map(row=><article className="work-card" key={row.id}>
      <h3>{row.kind} · {row.category}</h3><p className="muted">{row.status} · {row.priority} · {row.assigned?'Assigned':'Unassigned'} · {new Date(row.createdAt).toLocaleString()}</p>
      <p className="work-body">{row.description}</p>{row.resolution&&<p className="muted">{row.resolution}</p>}
      <form className="work-controls" onSubmit={event=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        const submitting=event.nativeEvent as SubmitEvent;
        const action=(submitting.submitter as HTMLButtonElement|null)?.value;
        void perform(action==='evidence'?{type:'evidence',report:row.id,reason:form.get('reason')}:action==='warn'||action==='restrict'?{type:'report-measure',report:row.id,action,reason:form.get('reason')}:
          {type:'report',report:row.id,status:form.get('state'),priority:form.get('priority'),assign:form.has('assign'),reason:form.get('reason')},action!=='evidence');
      }}>
        <label>Status <select name="state" defaultValue={row.status}>{['open','review','resolved','dismissed'].map(state=><option key={state}>{state}</option>)}</select></label>
        <label>Priority <select name="priority" defaultValue={row.priority}><option>normal</option><option>high</option></select></label>
        <label><input type="checkbox" name="assign"/> Assign to me</label><label>Reason <input name="reason" minLength={5} maxLength={500} required/></label>
        <button disabled={busy} value="update">Update report</button><button disabled={busy} value="evidence">View reported evidence</button>
        {row.kind!=='project'&&<><button disabled={busy} value="warn">Issue warning</button><button disabled={busy} value="restrict">Restrict messaging for 24 hours</button></>}
      </form>
      {evidence?.id===row.id&&<section aria-label="Reported evidence"><button onClick={()=>setEvidence(undefined)}>Hide evidence</button><p className="work-body">{evidence.text}</p></section>}
    </article>)}
    {data.audit&&<ul className="plain-list">{data.audit.slice(0,25).map(row=><li key={row.id}><div><strong>{row.action}</strong> · {row.actor} · {row.targetType} {row.target}<p className="work-body">{row.reason}</p></div><time>{new Date(row.createdAt).toLocaleString()}</time></li>)}</ul>}
    {data.announcements&&<>
      <form className="work-form" onSubmit={event=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        void perform({type:'announcement',title:form.get('title'),body:form.get('body'),severity:form.get('severity'),publish:form.has('publish'),expiry:form.get('expiry')||null});
      }}><label>Title <input name="title" maxLength={120} required/></label><label>Announcement <textarea name="body" maxLength={2000} required/></label>
      <label>Severity <select name="severity"><option>info</option><option>warning</option><option>critical</option></select></label>
      <label>Expires on (UTC) <input type="date" name="expiry"/></label><label><input type="checkbox" name="publish"/> Publish now</label><button disabled={busy}>Save announcement</button></form>
      {data.announcements.slice(0,25).map(row=><article className="work-card" key={row.id}><strong>{row.title}</strong> · {row.status}<p className="work-body">{row.body}</p>
        <form className="work-controls" onSubmit={event=>{event.preventDefault();void perform({type:'announcement-state',announcement:row.id,status:row.status==='published'?'archived':'published',reason:new FormData(event.currentTarget).get('reason')});}}>
          <label>Reason <input name="reason" minLength={5} maxLength={500} required/></label><button disabled={busy}>{row.status==='published'?'Archive':'Publish'}</button>
        </form>
      </article>)}
    </>}
    {length===0&&!data.metrics&&<p className="muted">No records match this view.</p>}
    {data.section!=='overview'&&<nav className="work-controls" aria-label="Administration pages">{page>1&&<Link href={url(page-1)}>Previous</Link>}<span>Page {page}</span>{length>25&&<Link href={url(page+1)}>Next</Link>}</nav>}
  </>;
}

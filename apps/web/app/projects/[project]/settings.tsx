'use client';
import {useState,useTransition} from 'react';
import {unstable_rethrow} from 'next/navigation';
import {projectLanguages,projectStatuses} from '@codesync/shared';
import {archiveProject,deleteProject,duplicateProject,updateProject} from '../../../lib/project-management';

export function ProjectSettings({project}:{project:{id:string;name:string;description:string;language:string;status:string;tags:string[];deadline:string|null;archivedAt:Date|null}}){
  const [pending,start]=useTransition();
  const [notice,setNotice]=useState('');
  function run(action:()=>Promise<{error?:string}>,success:string) {
    setNotice('');
    start(async()=>{
      try{const result=await action();setNotice(result.error??success);}
      catch(error){unstable_rethrow(error);setNotice('Project operation failed.');}
    });
  }
  return <section className="project-settings">
    <form action={data=>run(()=>updateProject(project.id,Object.fromEntries(data)),'Project settings saved.')}>
      <label>Project name<input required name="name" defaultValue={project.name} maxLength={100}/></label>
      <label>Description<textarea name="description" defaultValue={project.description} maxLength={600}/></label>
      <label>Primary language<select name="language" defaultValue={project.language}>{projectLanguages.map(item=><option key={item}>{item}</option>)}</select></label>
      <label>Status<select name="status" defaultValue={project.status}>{projectStatuses.map(item=><option key={item}>{item}</option>)}</select></label>
      <label>Deadline<input type="date" name="deadline" defaultValue={project.deadline??''}/></label>
      <label>Tags<input name="tags" defaultValue={project.tags.join(', ')} placeholder="Comma-separated tags" maxLength={210}/></label>
      <button className="button small" disabled={pending}>Save settings</button>
    </form>
    <h2>Project lifecycle</h2>
    <div className="dashboard-views"><button className="button secondary small" disabled={pending} onClick={()=>{
      if(project.archivedAt||window.confirm('Archive this project? File and task writes will be disabled.'))run(()=>archiveProject(project.id,!project.archivedAt),'Archive state updated.');
    }}>{project.archivedAt?'Restore project':'Archive project'}</button>
      <button className="button secondary small" disabled={pending} onClick={()=>{const name=window.prompt('Name the duplicated project',project.name+' copy');if(name?.trim())run(()=>duplicateProject(project.id,name),'Project duplicated.');}}>Duplicate project</button>
      <a className="button secondary small" href={'/api/projects/'+project.id+'/export'}>Export saved ZIP</a>
      <button className="button secondary small" disabled={pending} onClick={()=>{const name=window.prompt('Permanently delete this project and its shared history? Type '+project.name+' to confirm.');if(name!==null)run(()=>deleteProject(project.id,name),'Project deleted.');}}>Delete project</button>
    </div>{notice&&<p role="status">{notice}</p>}
  </section>;
}

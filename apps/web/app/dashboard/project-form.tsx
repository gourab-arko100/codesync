'use client';
import { useRef, useState } from 'react';
import {projectLanguages,templateNames} from '@codesync/shared';
import { Plus } from 'lucide-react';
import { createProject } from '../../lib/actions';

export function CreateProject() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return <><button className="button" onClick={() => dialog.current?.showModal()}><Plus size={17}/> New project</button>
    <dialog ref={dialog}><form action={async data => {
      setPending(true); setError('');
      try { await createProject(Object.fromEntries(data)); }
      catch (error) {
        if (error instanceof Error && error.message === 'NEXT_REDIRECT') throw error;
        setError('Could not create the project. Check your inputs and try again.');
      } finally { setPending(false); }
    }}>
      <h2>Create a project</h2><label>Name<input name="name" required maxLength={100}/></label>
      <label>Description<textarea name="description" maxLength={600}/></label>
      <label>Primary language<select name="language">{projectLanguages.map(item=><option key={item}>{item}</option>)}</select></label>
      <label>Template<select name="template">{templateNames.map(item=><option key={item}>{item}</option>)}</select></label>
      <label>Deadline<input type="date" name="deadline"/></label>
      <label>Tags<input name="tags" placeholder="Comma-separated" maxLength={210}/></label>
      {error && <p role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={() => dialog.current?.close()}>Cancel</button><button className="button" disabled={pending}>{pending ? 'Creating…' : 'Create project'}</button></div>
    </form></dialog></>;
}

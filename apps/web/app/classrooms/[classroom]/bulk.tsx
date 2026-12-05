'use client';

import {AcademicForm} from '../forms';

export function BulkPublication({room,finalized}:{room:string;finalized:{id:string;label:string;title:string;number:number}[]}){
  if(!finalized.length)return null;
  return <section><h2>Publish selected finalized grades</h2>
    <AcademicForm label="Publish selected grades" confirm="Publish the selected grades to their submitted rosters?"
      build={form=>({op:'publish-selected',room,ids:form.getAll('attempt')})}>
      {finalized.map(row=><label key={row.id}><input type="checkbox" name="attempt" value={row.id}/> {row.title} · {row.label} · Attempt {row.number}</label>)}
    </AcademicForm>
  </section>;
}

'use client';

import {AcademicForm,Field,number,value} from '../../../forms';

export function EvaluationForm({room,attempt,rubric,current,instructor,writable}:{room:string;attempt:string;
  rubric:{name:string;guidance:string;max:number}[];current?:{status:string;marks:{score:number;feedback:string}[];feedback:string};instructor:boolean;writable:boolean}){
  if(!writable)return null;
  const published=current?.status==='published'||current?.status==='revised';
  return <section><h2>Manual evaluation</h2>
    {(!published||instructor)&&<AcademicForm label={published?'Record and publish revision':'Save evaluation'} confirm={published?'Publish a grade revision and retain the earlier grade?':undefined}
      build={form=>({op:'evaluate',room,id:attempt,change:published?'revise':value(form,'change'),reason:published?value(form,'reason'):undefined,
        marks:rubric.map((_,index)=>({score:number(form,'score'+index),feedback:value(form,'feedback'+index)})),feedback:value(form,'overall')})}>
      {rubric.map((item,index)=><fieldset key={index}><legend>{item.name} · {item.max} marks</legend>
        {item.guidance&&<p>{item.guidance}</p>}
        <label>Marks for {item.name}<input type="number" name={'score'+index} min={0} max={item.max} step={1} defaultValue={current?.marks[index]?.score} required/></label>
        <label>Feedback for {item.name}<textarea name={'feedback'+index} maxLength={2500} defaultValue={current?.marks[index]?.feedback}/></label>
      </fieldset>)}
      <label>Overall feedback<textarea name="overall" maxLength={6000} defaultValue={current?.feedback}/></label>
      {published?<Field name="reason" label="Reason for revising the published grade" maxLength={1200} required/>:
        <label>Evaluation status<select name="change" defaultValue={current?.status==='finalized'?'finalized':'draft'}><option value="draft">Save draft</option><option value="finalized">Finalize evaluation</option></select></label>}
    </AcademicForm>}
    {instructor&&current?.status==='finalized'&&<AcademicForm label="Publish grade" confirm="Publish this grade and feedback to the submitted roster?" build={()=>({op:'evaluate',room,id:attempt,change:'publish'})}/>}
  </section>;
}
export function PrintReceipt(){return <button type="button" className="classroom-print-control" onClick={()=>window.print()}>Print receipt</button>;}

export function IndividualForm({room,attempt,roster,maximum}:{room:string;attempt:string;roster:{id:string;name:string}[];maximum:number}){
  return <AcademicForm label="Publish individual adjustment" confirm="Publish a private individual adjustment and keep the shared grade?"
    build={form=>({op:'adjust',room,id:attempt,student:value(form,'student'),total:number(form,'total'),feedback:value(form,'feedback'),reason:value(form,'reason')})}>
    <label>Team member<select name="student" required><option value="">Choose student</option>{roster.map(student=><option key={student.id} value={student.id}>{student.name}</option>)}</select></label>
    <label>Individual marks<input type="number" name="total" min={0} max={maximum} step={1} required/></label>
    <label>Private feedback<textarea name="feedback" maxLength={6000}/></label>
    <Field name="reason" label="Justification" maxLength={1200} required/>
  </AcademicForm>;
}

export function FeedbackForm({room,attempt,student,instructor,paths,roster}:{room:string;attempt:string;student:boolean;instructor:boolean;
  paths:string[];roster:{id:string;name:string}[]}){
  return <>
    {student&&<AcademicForm label="Send a private clarification" build={form=>({op:'feedback',room,id:attempt,kind:'clarification',body:value(form,'body')})}>
      <label>Question for the instructor<textarea name="body" maxLength={6000} required/></label>
    </AcademicForm>}
    {student&&<AcademicForm label="Acknowledge feedback" build={()=>({op:'feedback',room,id:attempt,kind:'acknowledgment',body:'Feedback acknowledged.'})}/>}
    {instructor&&<AcademicForm label="Publish feedback note" confirm="Publish this feedback to the selected audience?" build={form=>({op:'feedback',room,id:attempt,
      kind:'source',path:value(form,'path')||undefined,line:value(form,'line')?number(form,'line'):undefined,recipient:value(form,'recipient')||undefined,body:value(form,'body')})}>
      <label>Audience<select name="recipient"><option value="">Submitted roster</option>{roster.map(student=><option key={student.id} value={student.id}>{student.name} only</option>)}</select></label>
      <label>Submitted file<select name="path"><option value="">Overall feedback</option>{paths.map(path=><option key={path} value={path}>{path}</option>)}</select></label>
      <label>Source line (when selecting a file)<input type="number" name="line" min={1} max={300000}/></label>
      <label>Feedback<textarea name="body" maxLength={6000} required/></label>
    </AcademicForm>}
  </>;
}

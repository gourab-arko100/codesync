'use client';

import {activeMillis} from '../../lib/ai/viva-clock';
import {useEffect,useState} from 'react';
import {listAi,readMock,readQuestionSet,updateAi} from '../../lib/ai/actions';
import {categories,difficulty,type Feedback,type Scope} from '../../lib/ai/contracts';
import {ContextPicker,ReviewRequest} from '../ai/review';
import {ProjectChooser} from '../ai/assistant';

type Listing=NonNullable<Awaited<ReturnType<typeof listAi>>['data']>;
type SetData=NonNullable<Awaited<ReturnType<typeof readQuestionSet>>['data']>;
type SessionData=NonNullable<Awaited<ReturnType<typeof readMock>>['data']>;

function FeedbackView({value}:{value:Feedback}){
  return <section className="work-card"><h3>AI practice feedback</h3><p className="muted">Formative feedback for practice. Your study records are private.</p>
    {([['Strengths',value.strengths],['Incorrect statements',value.incorrect],['Missing concepts',value.missing],['Suggested improvements',value.improvements]] as const).map(([name,list])=>
      <div key={name}><strong>{name}</strong>{list.length?<ul>{list.map((item,i)=><li key={i}>{item}</li>)}</ul>:<p className="muted">No items reported.</p>}</div>)}
    <p className="work-body"><strong>Example answer</strong> {value.example}</p>{value.followUp&&<p><strong>Follow-up</strong> {value.followUp}</p>}
  </section>;
}
function AdvisoryTimer({clock,minutes}:{clock:SessionData['row'];minutes:number}){
  const initial=()=>Math.max(0,minutes*60-Math.floor(activeMillis(clock,new Date())/1000));
  const [left,setLeft]=useState(initial);
  useEffect(()=>{
    const timer=window.setInterval(()=>setLeft(initial()),1000);
    return ()=>window.clearInterval(timer);
  });
  return <p className="muted">Elapsed-time reminder · {Math.floor(left/60)}:{String(left%60).padStart(2,'0')} remaining in active practice</p>;
}

export function Viva({project,initial}:{project?:string;initial:Listing}){
  const [list,setList]=useState(initial);
  const [page,setPage]=useState(1);
  const [bank,setBank]=useState<SetData>();
  const [mock,setMock]=useState<SessionData>();
  const [target,setTarget]=useState<string>();
  const [replace,setReplace]=useState<string>();
  const [title,setTitle]=useState('');
  const [level,setLevel]=useState<(typeof difficulty)[number]|'Mixed'>('Mixed');
  const [chosen,setChosen]=useState<(typeof categories)[number][]>(['Project understanding']);
  const [count,setCount]=useState(4);
  const [context,setContext]=useState<Scope>({project,files:[],folders:[],structure:false,description:false});
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('');
  const [favorites,setFavorites]=useState(false);
  const [category,setCategory]=useState('');
  const [answer,setAnswer]=useState('');
  const [error,setError]=useState('');
  const enabled=list.usage.settings.configured&&list.usage.settings.enabled;
  async function refresh(next=page){
    const result=await listAi(project,next);
    if(result.data){setList(result.data);setPage(next);}else setError(result.error??'Could not refresh practice records.');
  }
  async function openSet(id:string){
    const result=await readQuestionSet(id);
    if(result.data){setBank(result.data);setMock(undefined);}else setError(result.error??'Question set unavailable.');
  }
  async function openMock(id:string){
    const result=await readMock(id);
    if(result.data){setMock(result.data);setAnswer('');}else setError(result.error??'Practice session unavailable.');
  }
  async function mutate(input:unknown){
    setError('');
    const result=await updateAi(input);
    if(result.error){setError(result.error);return;}
    return result.data;
  }
  const items=bank?.questions.filter(item=>(!favorites||item.favorite)&&(!filter||item.content.difficulty===filter)&&(!category||item.content.category===category)
    &&[item.content.question,item.content.answer,item.notes].join(' ').toLowerCase().includes(query.trim().toLowerCase()))??[];
  const current=mock?.questions[mock.row.position];
  const saved=mock?.answers.find(item=>item.position===mock.row.position);
  async function step(action:string){
    if(!mock)return;
    if(action==='delete'&&!window.confirm('Permanently delete this practice session?'))return;
    const result=await mutate({type:'mock',id:mock.row.id,action,position:mock.row.position});
    if(!result)return;
    if(action==='delete')setMock(undefined);
    else await openMock(mock.row.id);
    await refresh();
  }
  const maximum=Math.max(1,...Object.values(list.totals));
  return <>
    <ProjectChooser path="/viva" project={project} choices={list.choices}/>
    <p>Practice questions and AI feedback are private learning aids.</p>
    {!enabled&&<p role="status">Gemini is disabled, restricted, or unconfigured. Your saved practice records remain available.</p>}
    {error&&<p role="alert">{error}</p>}
    <section><h2>Practice dashboard</h2><div className="work-details-grid">{Object.entries(list.totals).map(([key,value])=><label className="work-metric" key={key}>
      <span>{({attempted:'Answers submitted',completed:'Completed sessions',skipped:'Skipped questions',questions:'Saved questions'} as Record<string,string>)[key]} · {value}</span><meter min={0} max={maximum} value={value}/>
    </label>)}</div>{maximum===1&&Object.values(list.totals).every(value=>value===0)&&<p className="muted">Saved activity will appear here after you generate questions or practice.</p>}
      {(list.practiceDays.length>0||list.practicedCategories.length>0)&&<div className="work-details-grid">
        <section><h3>Completed practice by day</h3><ul className="plain-list">{list.practiceDays.map(row=><li key={row.day}><time>{row.day} UTC</time><span>{row.total} completed</span></li>)}</ul></section>
        <section><h3>Categories attempted</h3><ul className="plain-list">{list.practicedCategories.map(row=><li key={row.category}>{row.category}<span>{row.total} answers</span></li>)}</ul></section>
      </div>}
    </section>
    <details open={Boolean(target)} className="work-detail"><summary>{replace?'Regenerate a saved question':target?'Add questions to this set':'Generate a question set'}</summary>
      <div className="work-form">
        <label>Set title <input maxLength={100} value={title} onChange={event=>setTitle(event.target.value)}/></label>
        <label>Difficulty <select value={level} onChange={event=>setLevel(event.target.value as typeof level)}>{[...difficulty,'Mixed'].map(item=><option key={item}>{item}</option>)}</select></label>
        <label>Categories <select multiple value={chosen} onChange={event=>setChosen([...event.target.selectedOptions].map(item=>item.value as typeof chosen[number]))}>{categories.map(item=><option key={item}>{item}</option>)}</select></label>
        {!replace&&<label>Questions <input type="number" min={1} max={8} value={count} onChange={event=>setCount(Number(event.target.value))}/></label>}
        <ContextPicker project={project} files={list.files} value={context} onChange={setContext}/>
      </div>
      <ReviewRequest draft={{feature:'questions',scope:context,title,difficulty:level,categories:chosen,count:replace?1:count,set:target,replace}} ready={Boolean(enabled&&title.trim()&&chosen.length&&(replace||count>=1&&count<=8))}
        onDone={result=>{if(result.set)void openSet(result.set);setTarget(undefined);setReplace(undefined);void refresh();}}/>
      {target&&<button onClick={()=>{setTarget(undefined);setReplace(undefined);}}>Start a separate question set</button>}
    </details>
    <div className="work-details-grid">
      <section><h2>Saved question sets</h2>{list.sets.length?<ul className="plain-list">{list.sets.map(set=><li key={set.id}><button onClick={()=>void openSet(set.id)}>{set.title}</button><time>{new Date(set.createdAt).toLocaleDateString()}</time></li>)}</ul>:<p className="muted">No saved question sets.</p>}</section>
      <section><h2>Practice history</h2>{list.sessions.length?<ul className="plain-list">{list.sessions.map(item=><li key={item.id}><button onClick={()=>void openMock(item.id)}>{item.title}</button><span>{item.status} · {new Date(item.createdAt).toLocaleDateString()}</span></li>)}</ul>:<p className="muted">No mock viva sessions.</p>}</section>
    </div>
    <div className="work-controls"><button disabled={page===1} onClick={()=>void refresh(page-1)}>Previous records</button><button disabled={!list.more} onClick={()=>void refresh(page+1)}>Next records</button></div>
    {bank&&<section className="work-detail"><h2>{bank.row.title}</h2>
      <form className="work-controls" key={bank.row.id} onSubmit={async event=>{
        event.preventDefault();
        const title=new FormData(event.currentTarget).get('title');
        if(await mutate({type:'rename-set',id:bank.row.id,title})){await openSet(bank.row.id);await refresh();}
      }}><label>Question set title <input name="title" maxLength={100} required defaultValue={bank.row.title}/></label><button>Rename set</button>
      <button type="button" onClick={async()=>{
        if(!window.confirm('Delete this saved question set?'))return;
        if(await mutate({type:'delete-set',id:bank.row.id})){setBank(undefined);await refresh();}
      }}>Delete set</button><button type="button" disabled={!enabled} onClick={()=>{setTitle(bank.row.title);setReplace(undefined);setTarget(bank.row.id);}}>Add generated questions</button></form>
      <form className="work-controls" onSubmit={async event=>{
        event.preventDefault();
        const values=new FormData(event.currentTarget);
        const id=await mutate({type:'start',set:bank.row.id,count:Number(values.get('count')),timerMinutes:values.get('timer')?Number(values.get('timer')):null});
        if(id&&'id' in id&&id.id){await openMock(id.id);await refresh();}
      }}><label>Questions to practice <input name="count" type="number" min={1} max={Math.min(40,bank.questions.length)} defaultValue={Math.min(5,bank.questions.length)} required/></label>
       <label>Reminder minutes (optional) <input name="timer" type="number" min={1} max={120}/></label><button disabled={!bank.questions.length}>Start mock viva</button></form>
      <div className="work-controls">
        <label>Search saved questions <input value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <label>Difficulty <select value={filter} onChange={event=>setFilter(event.target.value)}><option value="">All levels</option>{difficulty.map(item=><option key={item}>{item}</option>)}</select></label>
        <label>Category <select value={category} onChange={event=>setCategory(event.target.value)}><option value="">All categories</option>{categories.map(item=><option key={item}>{item}</option>)}</select></label>
        <label><input type="checkbox" checked={favorites} onChange={event=>setFavorites(event.target.checked)}/> Favorites only</label>
      </div>
      {!items.length&&<p>No questions match this view.</p>}
      {items.map(item=><article className="work-card" key={item.id}><strong>{item.content.question}</strong><p className="muted">{item.content.category} · {item.content.difficulty}</p>
        <details><summary>Reveal answer</summary><p className="work-body">{item.content.answer}</p><p className="work-body">{item.content.explanation}</p>
          {item.content.references.length>0&&<p>Source references · {item.content.references.join(', ')}</p>}
          {item.content.followUps.length>0&&<ul>{item.content.followUps.map((followUp,i)=><li key={i}>{followUp}</li>)}</ul>}
        </details>
        <form className="work-controls" onSubmit={async event=>{
          event.preventDefault();const form=new FormData(event.currentTarget);
          if(await mutate({type:'question',id:item.id,set:bank.row.id,action:'update',notes:form.get('notes'),study:form.get('study'),favorite:form.has('favorite')}))await openSet(bank.row.id);
        }}><label><input name="favorite" type="checkbox" defaultChecked={item.favorite}/> Favorite</label>
        <label>Study state <select name="study" defaultValue={item.study}><option>new</option><option>studied</option><option>revise</option></select></label>
        <label>Private notes <input name="notes" maxLength={1600} defaultValue={item.notes}/></label><button>Save study state</button>
        <button type="button" disabled={!enabled} onClick={()=>{setTitle(bank.row.title);setTarget(bank.row.id);setReplace(item.id);}}>Regenerate question</button>
        <button type="button" onClick={async()=>{
          if(window.confirm('Delete this saved question?')&&await mutate({type:'question',id:item.id,set:bank.row.id,action:'delete'}))await openSet(bank.row.id);
        }}>Delete question</button></form>
      </article>)}
    </section>}
    {mock&&<section className="work-detail" aria-label="Mock viva"><h2>{mock.row.title}</h2><p>Session {mock.row.status}</p>
      {mock.row.timerMinutes&&mock.row.status!=='complete'&&<AdvisoryTimer key={mock.row.id+':'+mock.row.status+':'+mock.row.activeMillis} clock={mock.row} minutes={mock.row.timerMinutes}/>}
      <div className="work-controls">
        {mock.row.status==='active'&&<button onClick={()=>void step('pause')}>Pause</button>}{mock.row.status==='paused'&&<button onClick={()=>void step('resume')}>Resume</button>}
        {mock.row.status!=='complete'&&<button onClick={()=>{if(window.confirm('End this practice session?'))void step('end');}}>End session</button>}
        <button onClick={()=>void step('delete')}>Delete session</button>
      </div>
      {mock.row.status==='active'&&current&&<><h3>Question {mock.row.position+1} of {mock.questions.length}</h3><p>{current.question}</p><p className="muted">{current.category} · {current.difficulty}</p>
        {saved?.feedback?<><FeedbackView value={saved.feedback}/><button onClick={()=>void step('advance')}>Continue</button></>:<>
          <label className="work-form">Written answer <textarea value={answer} maxLength={6000} onChange={event=>setAnswer(event.target.value)}/></label>
          <ReviewRequest draft={{feature:'feedback',scope:{project,files:[],folders:[],structure:false,description:false},session:mock.row.id,position:mock.row.position,answer}}
            ready={Boolean(enabled&&answer.trim())} onDone={()=>{void openMock(mock.row.id);void refresh();}}/>
          <button onClick={()=>void step('skip')}>Skip question</button>
        </>}
      </>}
      {mock.row.status==='complete'&&<>
        <h3>Practice summary</h3>
        <p>{mock.answers.filter(item=>item.answer).length} answers · {mock.answers.filter(item=>!item.answer).length} skipped</p>
        <p>Categories practiced · {[...new Set(mock.answers.map(item=>mock.questions[item.position]?.category).filter(Boolean))].join(', ')||'None yet'}</p>
        <ul>{[...new Set(mock.answers.flatMap(item=>item.feedback?.missing??[]))].slice(0,8).map(item=><li key={item}>{item}</li>)}</ul>
        {mock.answers.filter(item=>item.feedback).map(item=><details key={item.position}><summary>Feedback on question {item.position+1}</summary><FeedbackView value={item.feedback!}/></details>)}
      </>}
    </section>}
  </>;
}

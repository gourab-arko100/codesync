'use client';

import {workspaceExecutionSettings} from '../../../lib/execution/settings-actions';
import {loadPrivate,runPreset,runPresets,storePrivate,testCases} from '../../../lib/execution/preferences';
import type {DebugCapture} from '../../projects/[project]/debugging/panel';
import {useCallback,useEffect,useEffectEvent,useRef,useState} from 'react';
import {mountSandbox, type SandboxMessage} from '../../../lib/execution/frame';
import {createPreview,languageFor,sourceLimit} from '../../../lib/execution/source';
import {bundleProgram,loadPythonAssets,loadSqliteAssets,transpile} from '../../../lib/execution/assets';

import {editingLanguage,runtimeFor} from '../../../lib/execution/registry';
import {compareOutput,projectInputs,sqlCsv} from '../../../lib/execution/run-policy';

type SqlResult=Extract<SandboxMessage,{type:'sql'}>;
type TestCase={name:string;input:string;expected:string;mode:'exact'|'lines'|'whitespace';timeout?:2|5|15};
type Preset={name:string;entry:string;input:string;files:string;multi:boolean;timeout:2|5|15};
type Outcome={status:string;output:string;truncated:boolean};
type Line = {level:string;text:string};
type Past = {id:string;name:string;runtime:string;recorded:number;status:string;elapsed:number};
type Active = {id:string;runtime:string;start:number;name:string;close:()=>void;timer?:ReturnType<typeof setTimeout>;controller:AbortController;output:string[];truncated:boolean;report?:(outcome:Outcome)=>void};

export function ExecutionPanel({file,projectId,canPublish,scopeKey,getSelection,documentId,getCurrent,getSources,revision,onShare,onTask,onAi,onDebugShare,command,onStatus,onProblems,panelHeight,onPanelHeight}:{
  file:string; projectId:string; canPublish:boolean; scopeKey:string; getSelection:()=>string; documentId?:string; onDebugShare?:(capture:DebugCapture)=>void; onAi?:(file:string,message:string)=>void; onTask?:(file:string,message:string)=>void; getCurrent:()=>string|undefined;
  getSources:(signal:AbortSignal,reuse:boolean)=>Promise<Map<string,string>>; revision:number; onShare?:(output:string)=>void; command?:{action:'run'|'stop'|'console'|'preview';stamp:number}; onStatus?:(status:string)=>void; panelHeight?:number; onPanelHeight?:(height:number)=>void; onProblems?:(issues:{line:number;column:number;message:string;severity:number}[])=>void;
}) {
  const [mode,setMode] = useState<'console'|'preview'|null>(null);
  const [status,setStatus] = useState('Idle');
  const [previewStatus,setPreviewStatus] = useState('Idle');
  const [busy,setBusy] = useState(false);
  const [history,setHistory] = useState<Past[]>([]);
  const [runCapture,setRunCapture]=useState<{text:string;file?:string;source:Extract<DebugCapture,{revision:string}>['source']}>();
  const [previewCapture,setPreviewCapture]=useState<{text:string;file?:string;source:Extract<DebugCapture,{revision:string}>['source']}>();
  const [runDocument,setRunDocument]=useState<string>();
  const [lines,setLines] = useState<Line[]>([]);
  const [previewLines,setPreviewLines] = useState<Line[]>([]);
  const [stdin,setStdin] = useState('');
  const [timeout,setTimeoutSeconds] = useState(5);
  const [height,setHeight] = useState(300);
  const [width,setWidth] = useState(960);
  const [viewportHeight,setViewportHeight] = useState(600);
  const [previewEntry,setPreviewEntry]=useState(''),[previewPages,setPreviewPages]=useState<string[]>([]);
  const [automatic,setAutomatic] = useState(false);
  const [copied,setCopied] = useState(false);
  const handled=useRef<number|undefined>(undefined);
  const running = useRef<Active|null>(null);
  const preview = useRef<(()=>void)|null>(null);
  const runnerHost = useRef<HTMLDivElement>(null);
  const previewHost = useRef<HTMLDivElement>(null);
  const previewSection = useRef<HTMLDivElement>(null);
  const lastRevision = useRef(revision);
  const [previewRequest,requestPreview] = useState({serial:0,reuse:false});
  const language = languageFor(file);
  const runtime=runtimeFor(file);
  const [multi,setMulti]=useState(false),[include,setInclude]=useState('');
  const [privateRevision,setPrivateRevision]=useState<number>(),[sharedRevision,setSharedRevision]=useState<number>();
  const [sharedTests,setSharedTests]=useState<TestCase[]>();
  const [presets,setPresets]=useState<Preset[]>([]),[caseIndex,setCaseIndex]=useState<number>();
  const [sql,setSql]=useState<SqlResult>(),[limited,setLimited]=useState(false);
  const [tests,setTests]=useState<TestCase[]>([]),[results,setResults]=useState<{name:string;expected:string;outcome:Outcome;passed:boolean}[]>([]);
  const [testing,setTesting]=useState(false);
  const cancelTests=useRef(false);

  const finish = useCallback((message:string) => {
    const job = running.current;
    if (!job) return;
    running.current = null;
    clearTimeout(job.timer);
    job.controller.abort();
    job.close();
    job.report?.({status:message,output:job.output.join('\n'),truncated:job.truncated});
    setBusy(false);
    const elapsed = Math.round(performance.now()-job.start);
    setStatus(message+' · '+elapsed+' ms');
    setHistory(history=>[{id:job.id,runtime:job.runtime,recorded:Date.now(),name:job.name,status:message,elapsed},...history].slice(0,10));
  },[]);

  const run = useCallback(async (preset?:string,report?:(outcome:Outcome)=>void,selectedSql=false,testTimeout?:2|5|15) => {
    if (!language || running.current) return;
    if (language === 'preview') { setMode('preview'); requestPreview(i=>({serial:i.serial+1,reuse:false})); return; }
    const code = selectedSql?getSelection().trim():getCurrent();
    const input=preset??stdin;
    const abort=(message:string)=>{setStatus(message);setMode('console');report?.({status:message,output:'',truncated:false});};
    if (code === undefined||selectedSql&&!code) {abort(selectedSql?'Select SQL text to execute.':'Wait for the editor to synchronize.');return;}
    if (new TextEncoder().encode(code).length > sourceLimit||new TextEncoder().encode(input).length>8192) {abort('Source or input exceeds the 128 KiB source / 8 KiB input limit.');return;}
    const host = runnerHost.current;
    if (!host) {abort('The runtime panel is unavailable.');return;}
    const job:Active = {id:crypto.randomUUID(),runtime:language,start:performance.now(),name:file,close:()=>{},controller:new AbortController(),output:[],truncated:false,report};
    running.current = job;
    setRunDocument(documentId);
    setRunCapture({text:code,file:documentId,source:language==='typescript'?'TypeScript':language==='python'?'Python':language==='sqlite'?'SQLite':'JavaScript'});
    onProblems?.([]);
    setBusy(true); setMode('console'); setLines([]); setSql(undefined);setLimited(false);setCopied(false);
    setStatus(language==='javascript'?'Starting worker…':'Loading '+language+' runtime…');
    job.timer = setTimeout(()=>finish('Initialization timed out'),60000);
    try {
      const sources=multi&&language!=='sqlite'?projectInputs(file,code,await getSources(job.controller.signal,false),include.trim()?include.split('\n').map(path=>path.trim()).filter(Boolean):undefined):undefined;
      const source = sources&&(language==='typescript'||language==='javascript')?await bundleProgram(file,sources):language === 'typescript' ? await transpile(code) : code;
      if(new TextEncoder().encode(source).length>262144)throw new Error('Compiled source exceeds the 256 KiB sandbox limit.');
      const assets = language === 'python' ? await loadPythonAssets() : language==='sqlite'?await loadSqliteAssets():undefined;
      if (running.current !== job) return;
      let workerStarted = false;
      job.close = mountSandbox(host,{language:language==='python'||language==='sqlite'?language:'javascript',source,stdin:input,assets,files:language==='python'?sources:undefined,entry:file},message=>{
        if (running.current !== job) return;
        if (message.type === 'output') {
          if(message.level!=='error'&&message.level!=='warn')job.output.push(message.text);
          setLines(lines=>lines.length<200?[...lines,message]:lines);
        }
        if(message.type==='sql')setSql(message);
        if(message.type==='truncated'){job.truncated=true;setLimited(true);}
        if (message.type === 'running' && !workerStarted) {
          workerStarted = true;
          clearTimeout(job.timer);
          setStatus('Running…');
          job.timer = setTimeout(()=>finish('Timed out'),(testTimeout??timeout)*1000);
        }
        if (message.type === 'done') finish('Completed');
        if (message.type === 'failed') finish('Failed');
      });
    } catch (error) {
      if (running.current !== job) return;
      setLines([{level:'error',text:String(error).slice(0,4096)}]);
      if(error&&typeof error==='object'&&'errors' in error&&Array.isArray(error.errors)){
        onProblems?.(error.errors.flatMap((issue:unknown)=>{
          if(!issue||typeof issue!=='object'||!('text' in issue)||typeof issue.text!=='string'||!('location' in issue))return [];
          const location=issue.location;
          if(!location||typeof location!=='object'||!('line' in location)||!('column' in location)||typeof location.line!=='number'||typeof location.column!=='number')return [];
          if('file' in location&&typeof location.file==='string'&&!['current.ts',file,'project:'+file].includes(location.file))return [];
          return [{line:location.line,column:location.column+1,message:issue.text,severity:8}];
        }).slice(0,50));
      }
      finish(language==='typescript'||multi&&language==='javascript'?'Compilation or initialization failed':'Failed');
    }
  },[file,documentId,finish,getCurrent,getSelection,getSources,include,language,multi,stdin,timeout,onProblems]);

  useEffect(()=>{
    const key = (event:KeyboardEvent)=>{
      if (event.altKey && event.key==='Enter') { event.preventDefault(); void run(); }
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  },[run]);
  useEffect(()=>()=> {
    const job = running.current;
    running.current=null;
    clearTimeout(job?.timer);
    cancelTests.current=true;
    job?.controller.abort();job?.close();
  },[]);

  useEffect(()=>{
    if(!command||command.stamp===handled.current)return;
    const timer=setTimeout(()=>{
      handled.current=command.stamp;
      if(command.action==='run')void run();
      else if(command.action==='stop')finish('Stopped');
      else {const panel=command.action;setMode(mode=>mode===panel?null:panel);}
    },0);
    return()=>clearTimeout(timer);
  },[command,run,finish]);
  useEffect(()=>onStatus?.(status),[onStatus,status]);
  const browserPreview = useCallback(async (signal:AbortSignal,host:HTMLDivElement,reuse:boolean) => {
    const sources = await getSources(signal,reuse);
    if (signal.aborted) return;
    setPreviewPages([...sources.keys()].filter(path=>/\.html$/i.test(path)).sort().slice(0,150));
    const entry = previewEntry&&sources.has(previewEntry)?previewEntry : /\.html$/i.test(file) ? file : sources.has('index.html') ? 'index.html' : [...sources.keys()].find(name=>name.endsWith('.html'));
    if (!entry && !/\.css$/i.test(file)) throw new Error('Create an HTML entry file such as index.html.');
    const cssOnly = !entry;
    const result = cssOnly
      ? {html:'<main><h1>CSS preview</h1><p>Styles apply to this sample.</p></main>',css:sources.get(file)??'',source:'',warnings:[],pages:[]}
      : createPreview(entry,sources);
    setPreviewCapture({text:JSON.stringify([result.html,result.css,result.source]),file:documentId,source:'Website preview'});
    setPreviewLines(result.warnings.map(text=>({level:'warn',text})));
    let count=0;
    const startup=setTimeout(()=>{cleanup();setPreviewStatus('Preview initialization timed out');},5000);
    const onMessage = (message:SandboxMessage)=>{
      if (signal.aborted) return;
      if(message.type==='navigate'&&result.pages.includes(message.path)){setPreviewEntry(message.path);requestPreview(i=>({serial:i.serial+1,reuse:true}));}
      if (message.type==='output' && count++<200) setPreviewLines(lines=>[...lines,message]);
      if (message.type==='done') { clearTimeout(startup); setPreviewStatus(entry ?? file); }
      if (message.type==='failed') { clearTimeout(startup); setPreviewStatus('Preview script failed'); }
    };
    const close = mountSandbox(host,{language:'preview',source:result.source,html:result.html,css:result.css,pages:result.pages},onMessage,true);
    function cleanup(){clearTimeout(startup);clearTimeout(timer);close();}
    const timer = setTimeout(()=>{cleanup();setPreviewStatus('Preview expired · refresh to restart');},120000);
    preview.current = cleanup;
  },[file,documentId,getSources,previewEntry]);

  const refreshPreview = useEffectEvent(browserPreview);
  useEffect(()=>{
    if (mode !== 'preview' || !previewHost.current) return;
    const host = previewHost.current;
    const controller = new AbortController();
    const start = setTimeout(()=>{
      setPreviewStatus('Loading preview…');setPreviewLines([]);setPreviewCapture(undefined);
      void refreshPreview(controller.signal,host,previewRequest.reuse).catch(error=>{
        if (!controller.signal.aborted) setPreviewStatus(String(error));
      });
    },50);
    return ()=>{clearTimeout(start);controller.abort();preview.current?.();preview.current=null;};
  },[mode,previewRequest]);

  useEffect(()=>{
    if (lastRevision.current === revision) return;
    lastRevision.current=revision;
    if (!automatic || mode!=='preview') return;
    const timer=setTimeout(()=>requestPreview(i=>({serial:i.serial+1,reuse:true})),350);
    return ()=>clearTimeout(timer);
  },[automatic,mode,revision]);

  async function shareDebug(data:{text:string;file?:string;source:Extract<DebugCapture,{revision:string}>['source']},output:Line[]){
    try{
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.text));
      const revision=[...new Uint8Array(hash)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
      onDebugShare?.({body:output.map(item=>item.level+' · '+item.text).join('\n').slice(0,4000),file:data.file,source:data.source,revision});
    }catch{setStatus('A secure browser context is required to identify the shared source.');}
  }


  useEffect(()=>{
    const timer=setTimeout(()=>{
      setTests(loadPrivate(scopeKey+':tests',testCases,[]));
      setPresets(loadPrivate(scopeKey+':presets',runPresets,[]));
    },0);
    return ()=>clearTimeout(timer);
  },[scopeKey]);
  function updateCases(next:TestCase[]){
    if(!testCases.safeParse(next).success){setStatus('Check test name, input, expected output and the eight-case limit.');return;}
    setTests(next);
    if(!storePrivate(scopeKey+':tests',next))setStatus('Browser storage is unavailable. Changes are for this visit.');
  }

  async function syncSettings(scope:'private'|'shared',save:boolean){
    const shared=scope==='shared';
    if(save&&!shared&&privateRevision===undefined){
      setStatus('Load your account settings first to check the latest revision.');return;
    }
    try{
      const result=await workspaceExecutionSettings(projectId,scope,save?{
        configuration:{tests,presets:shared?[]:presets},revision:shared?sharedRevision:privateRevision,
      }:undefined);
      if(!result.data){setStatus(result.error??'Execution settings unavailable.');return;}
      if(shared){setSharedRevision(result.data.revision);setSharedTests(result.data.configuration.tests);}
      else{
        setPrivateRevision(result.data.revision);
        if(!save){setTests(result.data.configuration.tests);setPresets(result.data.configuration.presets);setCaseIndex(undefined);}
      }
      setStatus(save?'Execution settings saved.':'Execution settings loaded.');
    }catch{setStatus('Execution settings could not be synchronized.');}
  }
  function persistPresets(next:Preset[]){
    if(!runPresets.safeParse(next).success){setStatus('Check the preset fields and the eight-preset limit.');return;}
    setPresets(next);
    if(!storePrivate(scopeKey+':presets',next))setStatus('Browser storage is unavailable. Changes are for this visit.');
  }
  async function runTests(selected:TestCase[]){
    if(!runtime?.stdin||running.current||testing)return;
    setTesting(true);setResults([]);cancelTests.current=false;
    try{
      for(const test of selected){
        if(cancelTests.current)break;
        const outcome=await new Promise<Outcome>(report=>void run(test.input,report,false,test.timeout));
        const passed=outcome.status==='Completed'&&!outcome.truncated&&compareOutput(outcome.output,test.expected,test.mode);
        setResults(results=>[...results,{name:test.name,expected:test.expected,outcome,passed}]);
      }
    }finally{setTesting(false);}
  }
  function download(name:string,text:string,type='text/plain'){
    const url=URL.createObjectURL(new Blob([text],{type}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <>
    <div className="execution-toolbar">
      <button type="button" disabled={!language||busy||testing} onClick={()=>void run()} title="Run current file (Alt+Enter)">Run current file</button>
      <button type="button" disabled={!busy} onClick={()=>{cancelTests.current=true;finish('Stopped');}}>Stop</button>
      <button type="button" aria-pressed={mode==='console'} onClick={()=>setMode(mode==='console'?null:'console')}>Console</button>
      <button type="button" aria-pressed={mode==='preview'} onClick={()=>setMode(mode==='preview'?null:'preview')}>Website preview</button>
      <span role="status">{!language && status==='Idle'?(editingLanguage(file)?.name??'Language')+' · Editing only':status}</span>
    </div>
    <div ref={runnerHost} className="execution-hidden"/>
    {mode && <section aria-label={mode==='preview'?'Website preview':'Execution console'} className="execution-panel" style={{height:panelHeight??height}} ref={previewSection}>
      <div className="execution-controls"><label>Panel height <input type="range" min="180" max="620" value={panelHeight??height} onChange={e=>{const next=Number(e.target.value);setHeight(next);onPanelHeight?.(next);}}/></label>
      {mode==='console' ? <>
        <label>Timeout <select value={timeout} onChange={e=>setTimeoutSeconds(Number(e.target.value))}><option value={2}>2s</option><option value={5}>5s</option><option value={15}>15s</option></select></label>
        <button onClick={()=>{setLines([]);setCopied(false);}}>Clear</button>
        <button disabled={!lines.length} onClick={()=>{void navigator.clipboard.writeText(lines.map(line=>line.text).join('\n')).then(()=>setCopied(true),()=>setStatus('Clipboard unavailable'));}}>{copied?'Copied':'Copy output'}</button>
        {onShare&&<button disabled={!lines.length} onClick={()=>onShare(lines.map(line=>line.text).join('\n').slice(0,6000))}>Share execution output</button>}
        {onDebugShare&&runCapture&&<button disabled={!lines.length} onClick={()=>void shareDebug(runCapture,lines)}>Review output for debugging</button>}
      </> : <>
        {previewPages.length>1&&<label>HTML page <select value={previewEntry} onChange={event=>{setPreviewEntry(event.target.value);requestPreview(i=>({serial:i.serial+1,reuse:true}));}}><option value="">Active or default page</option>{previewPages.map(path=><option key={path}>{path}</option>)}</select></label>}
        <button onClick={()=>requestPreview(i=>({serial:i.serial+1,reuse:false}))}>Refresh / reset</button>
        <label><input type="checkbox" checked={automatic} onChange={e=>setAutomatic(e.target.checked)}/> Auto-refresh local edits</label>
        <label>Viewport <select value={width} onChange={e=>setWidth(Number(e.target.value))}><option value={960}>Desktop</option><option value={768}>Tablet</option><option value={390}>Mobile</option>{![960,768,390].includes(width)&&<option value={width}>Custom</option>}</select></label>
        <label>Width <input type="number" min="200" max="2000" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label>
        <label>Height <input type="number" min="150" max="1600" value={viewportHeight} onChange={e=>setViewportHeight(Number(e.target.value))}/></label>
        <button onClick={()=>{const request=document.fullscreenElement?document.exitFullscreen():previewSection.current?.requestFullscreen();void request?.catch(()=>setPreviewStatus('Fullscreen unavailable'));}}>Fullscreen</button>
      </>}</div>
      {mode==='console' ? <>

        <p>{runtime?.name} · {runtime?.backend}</p>
        {runtime?.multi&&language!=='preview'&&<><label><input type="checkbox" checked={multi} disabled={busy||testing} onChange={e=>setMulti(e.target.checked)}/> Include project modules</label>
          {multi&&<label>Included paths, one per line (blank includes eligible source)<textarea maxLength={3000} value={include} onChange={e=>setInclude(e.target.value)}/></label>}</>}
        {runtime?.stdin&&<label className="execution-input">Standard input <textarea maxLength={8000} value={stdin} onChange={e=>setStdin(e.target.value)} placeholder="One line per prompt or input()"/></label>}
        {language==='sqlite'&&<section><h3>SQLite results</h3><p>Each run starts with an empty private in-memory database. Include setup in the same script.</p>
          <button disabled={busy} onClick={()=>{setSql(undefined);setStatus('SQLite reset');}}>Reset results</button>{' '}
          <button disabled={busy} onClick={()=>void run(undefined,undefined,true)}>Run Monaco selection</button>
          {sql&&<><p>{sql.statements} statements executed{sql.truncated?' · Some results truncated':''}</p>{sql.tables.map((table,i)=><div key={i} className="academic-table">
            <p>{table.count} rows · {table.rows.length} shown <button onClick={()=>download('sqlite-results.csv',sqlCsv(table.columns,table.rows),'text/csv')}>Download CSV</button></p>
            <table><thead><tr>{table.columns.map((col,j)=><th key={j} scope="col">{col}</th>)}</tr></thead>
              <tbody>{table.rows.map((row,j)=><tr key={j}>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table>
          </div>)}</>}
        </section>}
        {limited&&<p role="status">Console output was truncated.</p>}
        <button disabled={!lines.length} onClick={()=>download('execution-output.txt',lines.map(item=>item.text).join('\n'))}>Download output</button>
        {runtime?.stdin&&<details className="execution-history"><summary>Private run presets and test cases</summary><p>Saved in this browser for your CodeSync account and project. Avoid entering secrets.</p>

          <div className="work-controls">
            <button disabled={busy||testing} onClick={()=>void syncSettings('private',false)}>Load account-private settings</button>
            <button disabled={busy||testing} onClick={()=>void syncSettings('private',true)}>Save settings to my account</button>
            <button disabled={busy||testing} onClick={()=>void syncSettings('shared',false)}>Load project test suite</button>
            {canPublish&&<button disabled={busy||testing||sharedRevision===undefined} onClick={()=>{
              if(window.confirm('Replace the project suite with the displayed tests? All project members can read input and expected output.'))void syncSettings('shared',true);
            }}>Publish displayed tests to project</button>}
          </div>
          {sharedTests&&<section><h4>Shared project tests</h4>
            <ul>{sharedTests.map((test,i)=><li key={i}>{test.name}</li>)}</ul>
            <button disabled={busy||testing||!sharedTests.length} onClick={()=>void runTests(sharedTests)}>Run shared tests</button>
            <button disabled={busy||testing} onClick={()=>{if(window.confirm('Replace displayed private tests with a copy of the shared suite?'))updateCases(sharedTests);}}>Copy shared tests to private editor</button>
          </section>}
          <form onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);const found=runPreset.safeParse({name:data.get('name'),entry:file,input:stdin,files:include,multi,timeout});
            if(found.success)persistPresets([...presets.filter(item=>item.name!==found.data.name),found.data]);else setStatus('Enter a valid preset.');}}>
            <label>Preset name<input name="name" maxLength={80} required/></label> <button disabled={busy||testing}>Save current setup</button>
          </form>
          <ul>{presets.map(preset=><li key={preset.name}>{preset.name} · {preset.entry}
            <button disabled={busy||testing} onClick={()=>{if(preset.entry!==file){setStatus('Open '+preset.entry+' before loading this preset.');return;}setStdin(preset.input);setInclude(preset.files);setMulti(preset.multi);setTimeoutSeconds(preset.timeout);}}>Load</button>
            <button disabled={busy||testing} onClick={()=>persistPresets(presets.filter(item=>item.name!==preset.name))}>Delete preset</button></li>)}</ul>
          <form key={caseIndex??'new'} onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);
            const item={name:String(data.get('name')),input:String(data.get('input')),expected:String(data.get('expected')),mode:String(data.get('comparison')) as TestCase['mode'],timeout:(Number(data.get('testTimeout'))||undefined) as TestCase['timeout']};
            updateCases(caseIndex===undefined?[...tests,item]:tests.map((test,i)=>i===caseIndex?item:test));setCaseIndex(undefined);
            if(caseIndex===undefined)event.currentTarget.reset();
          }}><label>Test case name<input name="name" required maxLength={80} defaultValue={caseIndex===undefined?'':tests[caseIndex]?.name}/></label>
            <label>Test input<textarea name="input" maxLength={8000} defaultValue={caseIndex===undefined?'':tests[caseIndex]?.input}/></label>
            <label>Expected output<textarea name="expected" maxLength={8000} defaultValue={caseIndex===undefined?'':tests[caseIndex]?.expected}/></label>
            <label>Comparison<select name="comparison" defaultValue={caseIndex===undefined?'lines':tests[caseIndex]?.mode}><option value="lines">Normalize line endings</option><option value="exact">Exact</option><option value="whitespace">Ignore trailing whitespace</option></select></label>
            <label>Test deadline<select name="testTimeout" defaultValue={caseIndex===undefined?'':tests[caseIndex]?.timeout??''}><option value="">Use run timeout</option><option value="2">2 seconds</option><option value="5">5 seconds</option><option value="15">15 seconds</option></select></label>
            <button disabled={busy||testing}>Save test case</button>{caseIndex!==undefined&&<button type="button" onClick={()=>setCaseIndex(undefined)}>Cancel edit</button>}
          </form>
          <button disabled={busy||testing||!tests.length} onClick={()=>void runTests(tests)}>Run all tests</button>{' '}
          <button disabled={!tests.length} onClick={()=>download('codesync-tests.json',JSON.stringify(tests,null,2),'application/json')}>Export tests</button>
          <label>Import private tests <input type="file" accept=".json,application/json" disabled={busy||testing} onChange={async event=>{
            const selected=event.target.files?.[0];if(!selected)return;
            if(selected.size>160000){setStatus('Test file exceeds 160 KB.');return;}
            try{const parsed=testCases.parse(JSON.parse(await selected.text()));updateCases(parsed);}catch{setStatus('Invalid test case file.');}
          }}/></label>
          <ul>{tests.map((test,i)=><li key={i}>{test.name}{' '}<button disabled={busy||testing} onClick={()=>void runTests([test])}>Run test</button>
            <button disabled={busy||testing} onClick={()=>setCaseIndex(i)}>Edit test</button>
            <button disabled={busy||testing||tests.length>=8} onClick={()=>updateCases([...tests,{...test,name:(test.name+' copy').slice(0,80)}])}>Duplicate test</button>
            <button disabled={busy||testing||i===0} onClick={()=>{const next=tests.slice();[next[i-1],next[i]]=[next[i],next[i-1]];updateCases(next);setCaseIndex(undefined);}}>Move earlier</button>
            <button disabled={busy||testing} onClick={()=>{updateCases(tests.filter((_,index)=>index!==i));setCaseIndex(undefined);}}>Delete test</button></li>)}</ul>
          {results.map((result,i)=><article key={i}><h4>{result.name} · {result.passed?'Passed':'Failed'} · {result.outcome.status}</h4>
            {!result.passed&&<><p>Expected</p><pre>{result.expected}</pre><p>Actual</p><pre>{result.outcome.output}</pre></>}</article>)}
        </details>}
        <div className="execution-log" role="log">{lines.map((line,i)=><div key={i} data-level={line.level}>{line.text}{line.level==='error'&&runDocument&&onTask&&<button onClick={()=>onTask(runDocument,line.text)}>Create task from error</button>}{line.level==='error'&&runDocument&&onAi&&<button onClick={()=>onAi(runDocument,line.text)}>Explain error with AI</button>}</div>)}</div>
        <details className="execution-history"><summary>Execution history</summary><button onClick={()=>setHistory([])}>Clear history</button><ul>{history.map(job=><li key={job.id}>{job.name} · {job.runtime} · {new Date(job.recorded).toLocaleTimeString()} · {job.status} · {job.elapsed} ms</li>)}</ul></details>
      </> : <><span className="execution-preview-status" role="status">{previewStatus}</span>
        <div className="execution-viewport"><div ref={previewHost} style={{width:Math.min(2000,Math.max(200,width)),height:Math.min(1600,Math.max(150,viewportHeight))}}/></div>
        <details className="execution-history"><summary>Preview console ({previewLines.length})</summary>{onDebugShare&&previewCapture&&<button disabled={!previewLines.length} onClick={()=>void shareDebug(previewCapture,previewLines)}>Review preview output for debugging</button>}<div className="execution-log" role="log">{previewLines.map((line,i)=><div key={i} data-level={line.level}>{line.text}</div>)}</div></details>
      </>}
    </section>}
  </>;
}

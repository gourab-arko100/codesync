'use client';
import {useAuth} from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { UserButton } from '@clerk/nextjs';
import { Activity, ChevronLeft, FileCode2, FileImage, FileText, Files, ListTodo, MessagesSquare, Plus, RefreshCw, Search, Users } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useRef, useState, useTransition } from 'react';
import {ArchiveImport} from '../../archive-import';
import {Explorer} from './explorer';
import { ExecutionPanel } from './execution-panel';
import { useProjectEvents } from './use-project-events';
import type {editor} from 'monaco-editor';
import {canWrite,columns,roles,type EditorPreferences} from '@codesync/shared';
import {ChatPanel} from '../../messages/chat-panel';
import type {SharedDraft} from '../../messages/client';
import {markOpened} from '../../../lib/project-management';
import {EditorSettings} from '../../settings/editor-settings';
import {Palette,type PaletteItem} from './palette';
import {ProjectSearch} from './project-search';
import {languageFor} from '../../../lib/execution/source';
import {closeTabs,MAX_DOCUMENTS,moveTab,nextTab,openTab,type Tabs} from './tabs';
import type {ReviewBridge,ReviewSeed} from '../../projects/[project]/reviews/panel';
import type {DebugCapture} from '../../projects/[project]/debugging/panel';
import type {AssistantSeed} from '../../ai/assistant';
import {guardedEdit} from '../../../lib/ai/edit-target';
import type {EditorMeta,FileReviewBridge,Surface} from './editor';
import {TaskBoard} from '../../projects/[project]/tasks/task-board';
import {loadWork} from '../../../lib/project-work';
import { mutateProject } from '../../../lib/actions';

const WorkspaceReviews=dynamic(()=>import('../../projects/[project]/reviews/panel').then(module=>module.ReviewsPanel),{ssr:false});
const WorkspaceDebug=dynamic(()=>import('../../projects/[project]/debugging/panel').then(module=>module.DebugPanel),{ssr:false});
const WorkspaceAssistant=dynamic(()=>import('../../ai/assistant').then(module=>module.Assistant),{ssr:false,loading:()=> <p role="status">Loading AI assistant…</p>});
const Editor = dynamic(() => import('./editor'), {ssr: false, loading: () => <div className="work-empty">Loading editor…</div>});
type ICodeEditorViewState=editor.ICodeEditorViewState;
const statusNames = {todo: 'To do', doing: 'In progress', review: 'In review', done: 'Done'};
type Role = typeof roles[number];
type Task = {id: string; title: string; status: typeof columns[number]};
type Entry = {id: string; name: string; at: Date};
type Props = {
  project: {id:string; name:string; archivedAt:Date|null};
  requestedPanel?:string;
  requestedReview?:string;
  requestedThread?:string;
  initialPreferences:EditorPreferences;
  role: Role;
  user: {id: string; name: string};
  tree: {id:string;path:string;asset:string|null;mime:string|null;size:number;updatedAt:Date}[];
  directories:{id:string;path:string}[];
  deletedDirectories:{id:string;path:string}[];
  trash: {id:string;path:string}[];
  invitations: {hash:string;role:Role}[];
  board: Task[];
  requestedFile?:string;
  requestedLine?:number;
  unreadChat:number;
  history: (Entry & {kind: string; subject: string})[];
  team: {id: string; name: string; role: Role}[];
};

export function Workspace(props:Props){
  const {isLoaded,userId}=useAuth();
  if(!isLoaded||userId!==props.user.id)return <p role="status">Open the workspace with your current account.</p>;
  return <WorkspaceContent key={props.user.id+':'+props.project.id} {...props}/>;
}

function WorkspaceContent({project, role, user, tree, board, history, team, trash, invitations, directories, deletedDirectories,requestedFile,requestedLine,requestedPanel,requestedReview,requestedThread,initialPreferences,unreadChat}: Props) {
  const router = useRouter();
  const [ai,setAi]=useState<{version:number;seed:AssistantSeed}>();
  const [aiWidth,setAiWidth]=useState(390);
  const [advanced,setAdvanced]=useState<NonNullable<Awaited<ReturnType<typeof loadWork>>['data']>>();
  const [taskDraft,setTaskDraft]=useState<{file?:string;start?:string;end?:string;title?:string}>({});
  const [taskVersion,setTaskVersion]=useState(0);
  const [review,setReview]=useState<{key:number;seed:ReviewSeed}|undefined>(()=>requestedReview?{key:0,seed:{review:requestedReview,thread:requestedThread}}:undefined);
  const [debug,setDebug]=useState<{key:number;session?:string;capture?:DebugCapture}>();
  const [marksRevision,setMarksRevision]=useState(0);
  const reviewBridges=useRef(new Map<string,FileReviewBridge>());
  const registerReviewBridge=useCallback((file:string,bridge:FileReviewBridge|null)=>{
    if(bridge)reviewBridges.current.set(file,bridge);else reviewBridges.current.delete(file);
  },[]);
  const reviewBridge=useCallback<ReviewBridge>((file,anchor,code)=>reviewBridges.current.get(file)?.(anchor,code)??null,[]);
  const openReview=useCallback((seed:ReviewSeed)=>{setDebug(undefined);setReview(previous=>({key:(previous?.key??0)+1,seed}));},[]);
  const reviewSelection=useCallback((file:string,start:number,end:number,expected:string)=>openReview({file,start,end,expected}),[openReview]);
  const openDiscussion=useCallback((review:string,thread:string)=>openReview({review,thread}),[openReview]);
  const openDebug=useCallback((session?:string,capture?:DebugCapture)=>{setReview(undefined);setDebug(previous=>({key:(previous?.key??0)+1,session,capture}));},[]);
  const debugMarker=useCallback((session:string)=>openDebug(session),[openDebug]);
  const debugSelection=useCallback((file:string,line:number,body:string)=>openDebug(undefined,{kind:'source',file,line,body}),[openDebug]);
  const captureDebug=useCallback((capture:DebugCapture)=>openDebug(undefined,capture),[openDebug]);
  const peers=useProjectEvents(project.id,()=>{setMarksRevision(value=>value+1);router.refresh();});
  const [tabs,setTabs]=useState<Tabs>(()=>{
    const file=requestedFile&&tree.some(item=>item.id===requestedFile)?requestedFile:tree[0]?.id;
    return {tabs:file?[{id:file,pinned:false}]:[],active:file??null,recent:[]};
  });
  const [focused,setFocused]=useState<string|null>(null);
  const [secondary,setSecondary]=useState<string|null>(null);
  const [layout,setLayout]=useState({explorer:true,explorerWidth:230,chatWidth:380,bottomHeight:300,split:'columns' as 'columns'|'rows',ratio:50,zen:false,ready:false});
  const [panel,setPanel]=useState<'files'|'board'|'activity'|'team'|'trash'|'search'|'settings'>(requestedPanel==='team'?'team':requestedPanel==='board'?'board':'files');
  const [preferences,setPreferences]=useState(initialPreferences);
  const [systemDark,setSystemDark]=useState(true);
  const [palette,setPalette]=useState<'files'|'commands'|null>(null);
  const [jump,setJump]=useState<{id:string;line:number;stamp:number}>();
  const [metas,setMetas]=useState<Record<string,EditorMeta>>({});
  const [compileProblems,setCompileProblems]=useState<Record<string,EditorMeta['problems']>>({});
  const [problems,setProblems]=useState(false);
  const [execution,setExecution]=useState<{action:'run'|'stop'|'console'|'preview';stamp:number}>();
  const [executionStatus,setExecutionStatus]=useState('Idle');
  const opened=useRef(false);
  const sequence=useRef(0);
  const editors=useRef(new Map<string,Surface>());
  const focusedSurface=useRef<{id:string;surface:Surface}|null>(null);
  const pendingDocuments=useRef(new Set<string>());
  const views=useRef(new Map<string,ICodeEditorViewState>());
  const workbench=useRef<HTMLElement>(null);
  const onRestore=useCallback((id:string,side:number)=>views.current.get(id+':'+side),[]);
  const onRemember=useCallback((id:string,side:number,state:ICodeEditorViewState|null)=>{
    if(state){
      const key=id+':'+side;
      if(views.current.size>=40&&!views.current.has(key))views.current.delete(views.current.keys().next().value!);
      views.current.set(key,state);
    }
  },[]);
  const onSurface=useCallback((id:string,surface:Surface|null)=>{
    if(surface)editors.current.set(id,surface);
    else {editors.current.delete(id);if(focusedSurface.current?.id===id)focusedSurface.current=null;
      setMetas(value=>{if(!value[id])return value;const next={...value};delete next[id];return next;});
    }
  },[]);
  const onMeta=useCallback((id:string,meta:EditorMeta)=>setMetas(current=>{
    const previous=current[id];
    if(previous&&previous.status===meta.status&&previous.pending===meta.pending&&previous.line===meta.line&&previous.column===meta.column&&
      previous.selection===meta.selection&&previous.problems===meta.problems&&previous.language===meta.language&&previous.eol===meta.eol)return current;
    return {...current,[id]:meta};
  }),[]);
  const onPending=useCallback((id:string,count:number)=>{if(count>0)pendingDocuments.current.add(id);else pendingDocuments.current.delete(id);},[]);
  const onFocused=useCallback((id:string,surface:Surface)=>{focusedSurface.current={id,surface};setFocused(id);},[]);
  const key='codesync:layout:'+user.id+':'+project.id;
  useEffect(()=>{
    const media=window.matchMedia('(prefers-color-scheme: dark)');
    const theme=()=>setSystemDark(media.matches);
    const timer=setTimeout(()=>{
      theme();
      try{
        const stored=JSON.parse(localStorage.getItem(key)??'{}');
        setLayout(current=>({...current,explorer:typeof stored.explorer==='boolean'?stored.explorer:true,
          explorerWidth:typeof stored.explorerWidth==='number'?Math.min(460,Math.max(150,stored.explorerWidth)):230,
          chatWidth:typeof stored.chatWidth==='number'?Math.min(560,Math.max(290,stored.chatWidth)):380,
          bottomHeight:typeof stored.bottomHeight==='number'?Math.min(620,Math.max(180,stored.bottomHeight)):300,
          split:stored.split==='rows'?'rows':'columns',ratio:typeof stored.ratio==='number'?Math.min(75,Math.max(25,stored.ratio)):50,
          zen:stored.zen===true,ready:true}));
      }catch{setLayout(current=>({...current,ready:true}));}
    },0);
    media.addEventListener('change',theme);
    return()=>{clearTimeout(timer);media.removeEventListener('change',theme);};
  },[key]);
  useEffect(()=>{if(layout.ready)try{localStorage.setItem(key,JSON.stringify(layout));}catch{}},[key,layout]);
  useEffect(()=>{
    if(!opened.current){opened.current=true;void markOpened(project.id).catch(()=>{});}
    const warn=(event:BeforeUnloadEvent)=>{if(pendingDocuments.current.size){event.preventDefault();event.returnValue='';}};
    addEventListener('beforeunload',warn);
    return()=>{removeEventListener('beforeunload',warn);};
  },[project.id]);
  const [chatOpen, setChat] = useState(false);
  const [query, setQuery] = useState('');
  const [shared,setShared]=useState<SharedDraft>();
  const share=useCallback((draft:SharedDraft)=>{setShared({...draft,tag:crypto.randomUUID()});setChat(true);},[]);
  const refreshChatCount=useCallback(()=>router.refresh(),[router]);
  const [path, setPath] = useState('');
  const [folderPath,setFolderPath]=useState('');
  const [markdown,setMarkdown]=useState<{id:string;text:string}|null>(null);
  const [upload,setUpload]=useState<number>();
  const uploadRequest=useRef<XMLHttpRequest|null>(null);
  const [invite, setInvite] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [error, setError] = useState('');
  const showTask=useCallback((draft:{file?:string;start?:string;end?:string;title?:string}={})=>{
    setTaskDraft(draft);setTaskVersion(value=>value+1);setPanel('board');
    void loadWork(project.id).then(result=>{if(result.data)setAdvanced(result.data);else setError(result.error);});
  },[project.id]);

  const [pending, start] = useTransition();
  const drafts = useRef(new Map<string,string>());
  const [revision,setRevision] = useState(0);
  const onSource = useCallback((id:string,text:string,local:boolean)=>{
    if(drafts.current.size>=20&&!drafts.current.has(id)){const first=drafts.current.keys().next().value;if(first)drafts.current.delete(first);}
    drafts.current.set(id,text);
    setMarkdown(value=>value?.id===id?{id,text}:value);
    if (local) setRevision(count=>count+1);
  },[]);
  const liveTabs=tabs.tabs.filter(item=>tree.some(file=>file.id===item.id));
  const primary=liveTabs.find(item=>item.id===tabs.active)?.id??liveTabs[0]?.id;
  const splitId=secondary&&liveTabs.some(item=>item.id===secondary)?secondary:null;
  const current = tree.find(file=>file.id===(focused===splitId&&splitId?splitId:primary));
  const editable = canWrite(role)&&!project.archivedAt;
  const currentId=current?.id;
  const meta=currentId?metas[currentId]:undefined;
  const reportProblems=useCallback((issues:EditorMeta['problems'])=>{if(currentId)setCompileProblems(value=>({...value,[currentId]:issues}));},[currentId]);
  const diagnostics=liveTabs.flatMap(tab=>[...(metas[tab.id]?.problems??[]),...(compileProblems[tab.id]??[])].map(issue=>({...issue,id:tab.id})));
  const light=preferences.theme==='light'||preferences.theme==='hc-light'||(preferences.theme==='system'&&!systemDark);
  const theme=preferences.theme==='hc-black'||preferences.theme==='hc-light'?preferences.theme:light?'vs':'vs-dark';
  function select(id:string,line?:number) {
    if(!tree.some(file=>file.id===id))return;
    if(!liveTabs.some(item=>item.id===id)&&liveTabs.length>=MAX_DOCUMENTS){setError('Close a tab before opening another. The workspace keeps six document sessions.');return;}
    focusedSurface.current=null;
    setTabs(value=>openTab({...value,tabs:value.tabs.filter(item=>tree.some(file=>file.id===item.id))},id));
    setFocused(id);setPanel('files');setMarkdown(null);
    if(line)setJump({id,line,stamp:++sequence.current});
  }
  function close(requested:string[]){
    const pending=new Set(pendingDocuments.current);
    if(requested.some(id=>pending.has(id)))setError('Tabs with unverified saves stay open until the server confirms persistence.');
    setTabs(state=>closeTabs(state,requested,pending));
    if(splitId&&requested.includes(splitId)&&!pending.has(splitId))setSecondary(null);
  }
  function surfaceAction(action:string){
    const surface=currentId&&(focusedSurface.current?.id===currentId?focusedSurface.current.surface:editors.current.get(currentId));
    if(!surface){setError('Open an editable text file first.');return;}
    const command=surface.getAction(action);
    if(!command?.isSupported()){setError('This action is unavailable for the current file or permission.');return;}
    surface.focus();void command.run().catch(()=>setError('Editor action failed.'));
  }
  function split(direction:'columns'|'rows'){
    if(!currentId)return;
    setLayout(value=>({...value,split:direction}));
    setSecondary(currentId);
  }
  function exec(action:'run'|'stop'|'console'|'preview'){
    if(!current||current.asset)return;
    setPanel('files');setExecution({action,stamp:++sequence.current});
  }
  const getCurrent = useCallback(()=>currentId ? drafts.current.get(currentId) : undefined,[currentId]);
  const treeKey = JSON.stringify(tree.map(({id,path,asset})=>({id,path,asset})));
  const snapshot = useRef<{key:string;files:Map<string,string>}|null>(null);
  const getSources = useCallback(async (signal:AbortSignal,reuse:boolean)=>{
    const list = JSON.parse(treeKey) as Props['tree'];
    const eligible = list.filter(file=>!file.asset&&/\.(html|css|m?js|ts|py)$/i.test(file.path));
    const key = project.id+':'+treeKey;
    let saved = reuse && snapshot.current?.key===key ? snapshot.current.files : undefined;
    if (!saved) {
      const {default:JSZip} = await import('jszip');
      const response = await fetch('/api/projects/'+project.id+'/export?text=1',{signal,cache:'no-store'});
      if (!response.ok) throw new Error('Project source could not be read for preview.');
      const zip = await JSZip.loadAsync(await response.arrayBuffer());
      saved = new Map();
      for (const {path} of eligible) {
        const item = zip.file(path);
        if (item) saved.set(path,await item.async('string'));
      }
      if (!signal.aborted) snapshot.current = {key,files:saved};
    }
    const result = new Map(saved);
    for (const {id,path} of eligible) {
      const local = drafts.current.get(id);
      if (local !== undefined) result.set(path,local);
    }
    return result;
  },[project.id,treeKey]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) router.refresh(); }, 30000);
    return () => clearInterval(timer);
  }, [router]);

  function mutate(operation: unknown, done?: () => void) {
    if(operation&&typeof operation==='object'&&'type' in operation){
      const unsaved=pendingDocuments.current;
      const single=operation.type==='file.delete'&&'file' in operation&&typeof operation.file==='string'&&unsaved.has(operation.file);
      const bulk=operation.type==='file.bulkDelete'&&'ids' in operation&&Array.isArray(operation.ids)&&operation.ids.some(id=>unsaved.has(id));
      const folder=operation.type==='folder.delete'&&'id' in operation?directories.find(item=>item.id===operation.id):undefined;
      if(single||bulk||folder&&tree.some(file=>unsaved.has(file.id)&&file.path.startsWith(folder.path+'/'))){
        setError('Wait for the affected editor saves to finish before moving these files to Trash. Download drafts if you are offline.');
        return;
      }
    }
    setError('');
    start(async () => {
      try {
        const result = await mutateProject(project.id, operation);
        if (result.error) setError(result.error);
        else {
          if (result.token) setInvite(new URL('/invite/' + result.token, window.location.origin).href);
          done?.();
        }
      } catch { setError('The change could not be saved. Check your permissions and try again.'); }
    });
  }

  function sendBinary(file:File) {
    if(uploadRequest.current)return;
    if(file.size>3*1024*1024){setError('Binary files are limited to 3 MiB.');return;}
    const xhr=new XMLHttpRequest();
    const target=(folderPath?folderPath+'/':'')+file.name;
    uploadRequest.current=xhr;setUpload(0);setError('');
    xhr.open('POST','/api/projects/'+project.id+'/assets?'+new URLSearchParams({path:target}));
    xhr.responseType='json';
    xhr.upload.onprogress=event=>{if(event.lengthComputable)setUpload(Math.round(event.loaded/event.total*100));};
    function stop(){uploadRequest.current=null;setUpload(undefined);}
    xhr.onload=()=>{stop();if(xhr.status>=400)setError(xhr.response?.error??'Upload failed.');else router.refresh();};
    xhr.onerror=()=>{stop();setError('Upload failed.');};
    xhr.onabort=()=>{stop();setError('Upload request cancelled. Refresh to verify the server result.');};
    xhr.send(file);
  }

  function downloadDraft(file:{id:string;path:string}) {
    const text=drafts.current.get(file.id);
    if(text===undefined)return;
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download=(file.path.split('/').at(-1)??'document')+'.draft.txt';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  async function exportZip(folder?:string,selected?:string[]) {
    try {
      const folderPath=folder?directories.find(item=>item.id===folder)?.path:undefined;
      const scoped=new Set(tree.filter(item=>!item.asset&&(!selected||selected.includes(item.id))&&
        (!folderPath||item.path.startsWith(folderPath+'/'))).map(item=>item.id));
      const open=Array.from(new Set([...editors.current.keys(),...pendingDocuments.current,...(currentId?[currentId]:[])]))
        .filter(id=>scoped.has(id));
      if(open.some(id=>!drafts.current.has(id))){
        setError('Wait for all open documents in this selection to load.');return;
      }
      const encoder=new TextEncoder();
      const expected=await Promise.all(open.map(async id=>{
        const bytes=await crypto.subtle.digest('SHA-256',encoder.encode(drafts.current.get(id)!));
        return {id,sha256:Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('')};
      }));
      const endpoint='/api/projects/'+project.id+'/export'+(folder?'?folder='+encodeURIComponent(folder):'');
      let response:Response|undefined;
      for(let attempt=0;attempt<4;attempt++){
        response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({files:selected,expected}),cache:'no-store',signal:AbortSignal.timeout(45000)});
        if(response.status!==409||attempt===3)break;
        await new Promise(resolve=>setTimeout(resolve,700));
      }
      if(!response?.ok){
        const issue=await response?.json().catch(()=>null);
        setError(issue?.error??'ZIP download failed.');return;
      }
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');
      link.href=url;link.download='codesync-'+(folder??project.id)+'.zip';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch {setError('ZIP download failed.');}
  }
  const [restoreSelection,setRestoreSelection]=useState<string[]>([]);
  const [tabMenu,setTabMenu]=useState<string|null>(null);
  function fullscreen(){
    const transition=document.fullscreenElement?document.exitFullscreen?.():workbench.current?.requestFullscreen?.();
    void transition?.catch(()=>setError('Fullscreen is unavailable in this browser.'));
  }
  function rename(){
    if(!current||!editable)return;
    const name=window.prompt('New file path',current.path);
    if(name&&name!==current.path)mutate({type:'file.rename',file:current.id,path:name});
  }
  const keyboard=useEffectEvent((event:KeyboardEvent)=>{
    if(palette)return;
    const mod=event.ctrlKey||event.metaKey,key=event.key.toLowerCase();
    if(mod&&key==='p'){event.preventDefault();setPalette(event.shiftKey?'commands':'files');}
    else if(mod&&event.shiftKey&&key==='f'){event.preventDefault();setPanel('search');}
    else if(event.altKey&&(key==='['||key===']')){
      event.preventDefault();const next=nextTab(tabs,key==='['?-1:1);if(next)select(next);
    }else if(((mod&&key==='w')||(event.altKey&&key==='w'))&&currentId){
      event.preventDefault();close([currentId]);
    }else if(mod&&key==='enter'&&!(event.target instanceof Element&&event.target.closest('.chat-shell'))){
      event.preventDefault();exec('run');
    }
  });
  useEffect(()=>{
    const handler=(event:KeyboardEvent)=>keyboard(event);
    window.addEventListener('keydown',handler,true);
    return()=>window.removeEventListener('keydown',handler,true);
  },[]);
  const aiPermission=useRef(false);
  useEffect(()=>{aiPermission.current=editable;},[editable]);
  const openAi=useCallback((action:AssistantSeed['action'],file?:string,view?:Surface,diagnostics?:string)=>{
    const document=view?.getModel();
    const cursor=view?.getPosition();
    const selected=view?.getSelection();
    const range=selected??(cursor?{startLineNumber:cursor.lineNumber,endLineNumber:cursor.lineNumber,startColumn:cursor.column,endColumn:cursor.column}:null);
    const original=document&&range?document.getValueInRange(range):'';
    const version=document?.getVersionId();
    const target=document&&range&&cursor&&view&&version!==undefined&&aiPermission.current?{
      original,language:document.getLanguageId(),
      apply:(code:string,replace:boolean)=>guardedEdit({permission:()=>aiPermission.current&&!view.getRawOptions().readOnly&&view.getModel()===document,original,version,range,code,model:document,
        apply:()=>{
          const point={startLineNumber:cursor.lineNumber,endLineNumber:cursor.lineNumber,startColumn:cursor.column,endColumn:cursor.column};
          view.pushUndoStop();
          const changed=view.executeEdits('codesync.ai',[{range:replace?range:point,text:code,forceMoveMarkers:true}]);
          view.pushUndoStop();
          return changed;
        }}),
    }:undefined;
    const activeText=file&&document&&action==='Explain file'?document.getValue():undefined;
    const buffer=file&&activeText!==undefined?{file,text:activeText.slice(0,12000),clipped:activeText.length>12000}:undefined;
    const seed={action,file,buffer,selection:file&&original?{file,text:original.slice(0,12000),clipped:original.length>12000}:undefined,diagnostics:diagnostics?.slice(0,4000),target};
    setAi(last=>({version:(last?.version??0)+1,seed}));
  },[]);
  const commands:PaletteItem[]=[
    {id:'open',label:'Open file',shortcut:'Ctrl/⌘ P',run:()=>setPalette('files')},
    {id:'search',label:'Search project',shortcut:'Ctrl/⌘ Shift F',run:()=>setPanel('search')},
    {id:'explorer',label:'Toggle explorer',run:()=>{setPanel('files');setLayout(value=>({...value,explorer:!value.explorer}));}},
    {id:'chat',label:'Toggle project chat',run:()=>setChat(value=>!value)},
    {id:'settings',label:'Editor preferences',run:()=>setPanel('settings')},
    {id:'reviews',label:'Open code reviews',run:()=>openReview({})},
    {id:'debugging',label:'Open collaborative debugging',run:()=>openDebug()},
    {id:'replay',label:'Open code replay',run:()=>router.push('/projects/'+project.id+'/replay'+(currentId?'?file='+currentId:''))},
    {id:'ai-file',label:'Explain current file with AI',run:()=>openAi('Explain file',current?.id,currentId?editors.current.get(currentId):undefined)},
    {id:'ai-assistant',label:'Open AI coding assistant',run:()=>openAi('Ask about project',current?.id,currentId?editors.current.get(currentId):undefined)},
    {id:'task-board',label:'Advanced tasks and My Tasks',run:()=>showTask()},
    {id:'version-history',label:'Project version history',run:()=>router.push('/projects/'+project.id+'/history')},
    {id:'overview',label:'Project overview',run:()=>router.push('/projects/'+project.id)},
    {id:'dashboard',label:'Project dashboard',run:()=>router.push('/dashboard')},
    {id:'export',label:'Export project ZIP',run:()=>void exportZip()},
    {id:'zen',label:'Toggle distraction-free mode',run:()=>{setPanel('files');setLayout(value=>({...value,zen:!value.zen}));}},
    {id:'full',label:'Toggle fullscreen',run:fullscreen},
    {id:'theme',label:'Switch light / dark theme',run:()=>setPreferences(value=>({...value,theme:light?'dark':'light'}))},
    {id:'minimap',label:'Toggle minimap',run:()=>setPreferences(value=>({...value,minimap:!value.minimap}))},
    {id:'wrap',label:'Toggle word wrap',run:()=>setPreferences(value=>({...value,wrap:value.wrap==='on'?'off':'on'}))},
    {id:'zoom+',label:'Increase editor font size',run:()=>setPreferences(value=>({...value,fontSize:Math.min(30,value.fontSize+1)}))},
    {id:'zoom-',label:'Decrease editor font size',run:()=>setPreferences(value=>({...value,fontSize:Math.max(10,value.fontSize-1)}))},
    ...(role==='owner'?[{id:'project-settings',label:'Project settings',run:()=>router.push('/projects/'+project.id+'?settings=1')}]:[]),
    ...(editable?[
      {id:'new-file',label:'Create file',run:()=>{const name=window.prompt('New file path');if(name)mutate({type:'file.create',path:name});}},
      {id:'new-folder',label:'Create folder',run:()=>{const name=window.prompt('New folder path');if(name)mutate({type:'folder.create',path:name});}},
      ...(current?[{id:'rename',label:'Rename active file',run:rename}]:[]),
    ]:[]),
    ...(current&&!current.asset?[
      {id:'find',label:'Find in current file',shortcut:'Ctrl/⌘ F',run:()=>surfaceAction('actions.find')},
      {id:'line',label:'Go to line',shortcut:'Ctrl/⌘ G',run:()=>surfaceAction('editor.action.gotoLine')},
      {id:'symbol',label:'Go to symbol (supported languages)',run:()=>surfaceAction('editor.action.quickOutline')},
      ...(editable?[{id:'format',label:'Format document (supported languages)',run:()=>surfaceAction('editor.action.formatDocument')}]:[]),
      {id:'console',label:'Toggle execution console',run:()=>exec('console')},
      {id:'preview',label:'Toggle website preview',run:()=>exec('preview')},
      ...(languageFor(current.path)?[{id:'run',label:'Run active file',shortcut:'Ctrl/⌘ Enter',run:()=>exec('run')}]:[]),
      {id:'stop',label:'Stop execution',run:()=>exec('stop')},
    ]:[]),
    ...(current?[
      {id:'split-col',label:'Split into columns',run:()=>split('columns')},
      {id:'split-row',label:'Split into rows',run:()=>split('rows')},
      {id:'close',label:'Close active tab',shortcut:'Alt W',run:()=>close([current.id])},
    ]:[]),
    ...(splitId?[{id:'close-split',label:'Close second group',run:()=>setSecondary(null)}]:[]),
  ];
  return <main ref={workbench} className={'workbench' + (light ? ' light' : '')+(layout.zen?' ide-zen':'')}>
    <header className="work-header"><Link href="/dashboard" aria-label="Back to projects"><ChevronLeft size={20}/></Link><Link href={'/projects/'+project.id}>{project.name}</Link><span className="muted">{role}{project.archivedAt?' · Archived':''}</span><div/>
      <button onClick={()=>void exportZip()}>Export ZIP</button><button onClick={()=>setPalette('commands')}>Commands</button><button aria-expanded={Boolean(review)} onClick={()=>{if(review)setReview(undefined);else openReview({});}}>Reviews</button><button aria-expanded={Boolean(debug)} onClick={()=>{if(debug)setDebug(undefined);else openDebug();}}>Debugging</button><button aria-expanded={Boolean(ai)} onClick={()=>{if(ai)setAi(undefined);else openAi('Ask about project',current?.id,currentId?editors.current.get(currentId):undefined);}}>AI assistant</button><button onClick={()=>setLayout(value=>({...value,zen:!value.zen}))}>{layout.zen?'Exit focus mode':'Focus mode'}</button><button aria-label="Refresh workspace" onClick={() => router.refresh()}><RefreshCw size={16}/></button>
      <button aria-pressed={chatOpen} onClick={() => setChat(!chatOpen)}><MessagesSquare size={17}/> Chat{!chatOpen&&unreadChat>0&&<span className="chat-badge">{unreadChat>=100?'99+':unreadChat}</span>}</button><UserButton/>
    </header>
    {error && <div className="work-error" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
    <div className="work-main">
      <nav className="activity-bar" aria-label="Workspace panels">
        <button type="button" title="Source Control" aria-label="Source Control" onClick={()=>router.push('/projects/'+project.id+'/source-control')}><span aria-hidden="true">⑂</span></button>
        {([['files','Files',Files], ['search','Search',Search], ['board','Board',ListTodo], ['activity','Activity',Activity], ['team','Members',Users], ['trash','Trash',Files]] as const).map(([key,label,Icon]) =>
          <button key={key} title={label} aria-label={label} aria-pressed={panel === key} onClick={()=>{if(key==='files'&&panel==='files')setLayout(value=>({...value,explorer:!value.explorer}));else setPanel(key);}}><Icon size={21}/></button>)}
      </nav>
      {panel==='files'&&layout.explorer&&!layout.zen&&<aside className="file-panel ide-explorer" style={{width:layout.explorerWidth}}><h2>Explorer</h2><label className="explorer-size">Explorer width<input type="range" min={150} max={460} value={layout.explorerWidth} onChange={e=>setLayout(value=>({...value,explorerWidth:Number(e.target.value)}))}/></label><label className="file-search"><Search size={14}/><input aria-label="Filter files" value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter files"/></label>
        <Explorer entries={[...directories.map(dir=>({...dir,kind:'folder' as const})),...tree.map(file=>({...file,kind:'file' as const}))]} query={query} editable={editable} selected={current?.id} onSelect={id=>select(id)} onFolder={setFolderPath} mutate={mutate} exportZip={(id,selected)=>void exportZip(id,selected)}/>
        {editable && <form onSubmit={event => {event.preventDefault(); mutate({type:'file.create', path:(folderPath?folderPath+'/':'')+path}, () => setPath(''));}}>
          <input aria-label="New file path" placeholder="src/main.ts" maxLength={240} required value={path} onChange={e => setPath(e.target.value)}/><button type="submit" disabled={pending} aria-label="Create file"><Plus size={17}/></button>
        </form>}
        {editable && <label>Upload text file<input type="file" disabled={pending} onChange={async event => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          input.value = '';
          if (!file) return;
          if (file.size > 131072) { setError('The text file exceeds 128 KiB.'); return; }
          try {
            const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
            if (text.includes(String.fromCharCode(0))) { setError('Choose a UTF-8 text file.'); return; }
            mutate({type:'file.upload', path:(folderPath?folderPath+'/':'')+file.name, text});
          } catch { setError('Choose a readable UTF-8 text file.'); }
        }}/></label>}
        {editable&&<><button disabled={pending} onClick={()=>{
          const name=window.prompt('Folder path',(folderPath?folderPath+'/':''));
          if(name)mutate({type:'folder.create',path:name});
        }}>New folder</button>
        <label>Upload binary file<input type="file" accept=".png,.jpg,.jpeg,.gif,.webp,.pdf" disabled={upload!==undefined} onChange={event=>{
          const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)sendBinary(file);
        }}/></label>
        {upload!==undefined&&<p role="status">{upload<100?'Uploading '+upload+'%':'Storing binary…'} <button onClick={()=>uploadRequest.current?.abort()}>Cancel request</button></p>}
        <ArchiveImport project={project.id}/></>}
      </aside>}
      <section className="work-content">
        {panel === 'trash' && <div className="work-panel"><h1>Trash</h1>
          {editable&&restoreSelection.length>0&&<button disabled={pending} onClick={()=>{if(window.confirm('Restore selected files to their original paths?'))mutate({type:'file.bulkRestore',ids:restoreSelection},()=>setRestoreSelection([]));}}>Restore selected files</button>}
          {trash.length+deletedDirectories.length ? <ul className="plain-list">{deletedDirectories.map(dir=><li key={dir.id}>{dir.path}/ <button disabled={pending} onClick={()=>{const path=window.prompt('Restore folder path',dir.path);if(path)mutate({type:'folder.restore',id:dir.id,path});}}>Restore folder</button>{role==='owner'&&<button onClick={()=>{if(window.confirm('Permanently delete this folder and its contents?'))mutate({type:'trash.purge',kind:'folder',id:dir.id});}}>Delete permanently</button>}</li>)}{trash.map(file => <li key={file.id}>{editable&&<input type="checkbox" aria-label={'Select deleted file '+file.path} checked={restoreSelection.includes(file.id)} onChange={event=>setRestoreSelection(items=>event.target.checked?[...items,file.id]:items.filter(id=>id!==file.id))}/>} {file.path}<button disabled={pending} onClick={() => {
            const restorePath = window.prompt('Restore to path',file.path);
            if (restorePath) mutate({type:'file.restore',file:file.id,path:restorePath});
          }}>Restore</button>{role==='owner'&&<button onClick={()=>{if(window.confirm('Permanently delete this file?'))mutate({type:'trash.purge',kind:'file',id:file.id});}}>Delete permanently</button>}</li>)}</ul> : <p className="muted">No recoverable files.</p>}
        </div>}
        <div className="ide-zone" hidden={panel!=='files'}>
          <div className="ide-tabs" role="tablist" aria-label="Open files">
            {liveTabs.map(tab=>{const file=tree.find(item=>item.id===tab.id)!;const Icon=file.mime?.startsWith('image/')?FileImage:/\.(md|txt)$/i.test(file.path)?FileText:FileCode2;return <div role="presentation" key={tab.id}
              className={'ide-tab'+(tab.id===primary?' active':'')+(tab.id===splitId?' split':'')}
              onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('application/x-codesync-tab');setTabs(value=>moveTab(value,id,tab.id));}}
              onContextMenu={e=>{e.preventDefault();setTabMenu(tabMenu===tab.id?null:tab.id);}}>
              <button type="button" role="tab" aria-selected={tab.id===currentId} title={file.path} draggable
                onDragStart={e=>e.dataTransfer.setData('application/x-codesync-tab',tab.id)} onClick={()=>select(tab.id)}>
                <Icon size={14}/>{tab.pinned?'⟡ ':''}{file.path.split('/').at(-1)}{metas[tab.id]?.pending?' ·':''}</button>
              <button type="button" title="Tab actions" aria-label={'Tab actions for '+file.path} onClick={()=>setTabMenu(tabMenu===tab.id?null:tab.id)}>⋯</button>
              <button type="button" title="Close tab" aria-label={'Close '+file.path} onClick={()=>close([tab.id])}>×</button>
            </div>;})}
          </div>
          {tabMenu&&liveTabs.some(tab=>tab.id===tabMenu)&&<div className="ide-tab-menu" aria-label="Tab menu">
            <button onClick={()=>{setTabs(value=>({...value,tabs:value.tabs.map(tab=>tab.id===tabMenu?{...tab,pinned:!tab.pinned}:tab)}));setTabMenu(null);}}>{liveTabs.find(tab=>tab.id===tabMenu)?.pinned?'Unpin':'Pin'}</button>
            <button onClick={()=>{close([tabMenu]);setTabMenu(null);}}>Close tab</button>
            <button onClick={()=>{close(liveTabs.filter(tab=>tab.id!==tabMenu&&!tab.pinned).map(tab=>tab.id));setTabMenu(null);}}>Close others</button>
            <button onClick={()=>{close(liveTabs.slice(liveTabs.findIndex(tab=>tab.id===tabMenu)+1).filter(tab=>!tab.pinned).map(tab=>tab.id));setTabMenu(null);}}>Close to right</button>
            <button onClick={()=>{close(liveTabs.filter(tab=>!tab.pinned).map(tab=>tab.id));setTabMenu(null);}}>Close all unpinned</button><button onClick={()=>{close(liveTabs.map(tab=>tab.id));setTabMenu(null);}}>Close all tabs</button>
            <button onClick={()=>{setSecondary(tabMenu);setTabMenu(null);}}>Show in second group</button>
          </div>}
          <div className="ide-group-controls">
            <button onClick={()=>setPalette('files')}>Quick open</button>
            {tabs.recent.find(id=>tree.some(file=>file.id===id))&&<button onClick={()=>{const id=tabs.recent.find(id=>tree.some(file=>file.id===id));if(id)select(id);}}>Reopen closed tab</button>}
            {primary&&<><button onClick={()=>split('columns')}>Split columns</button><button onClick={()=>split('rows')}>Split rows</button></>}
            {splitId&&<><label>Second group<select aria-label="Second editor file" value={splitId} onChange={e=>setSecondary(e.target.value)}>{liveTabs.map(tab=><option key={tab.id} value={tab.id}>{tree.find(file=>file.id===tab.id)?.path}</option>)}</select></label>
              <label>Split size<input type="range" min={25} max={75} value={layout.ratio} onChange={e=>setLayout(value=>({...value,ratio:Number(e.target.value)}))}/></label><button onClick={()=>{if(primary){select(splitId);setSecondary(primary);}}}>Swap groups</button><button onClick={()=>setSecondary(null)}>Close split</button></>}
          </div>
          {current&&<div className="editor-tab"><strong>{current.path}</strong><div/><a href={'/api/projects/'+project.id+'/files/'+current.id}>Download</a><Link href={'/projects/'+project.id+'/history?file='+current.id}>File history</Link>
            <button onClick={()=>share({reference:current.id,body:current.path})}>Share file to chat</button>
            {editable&&<><button disabled={pending} onClick={rename}>Rename</button><button disabled={pending} onClick={()=>{
              if(window.confirm('Move '+current.path+' to Trash?'))mutate({type:'file.delete',file:current.id});
            }}>Trash</button>{current&&meta?.pending&&!meta.status.startsWith('Access expired')&&<button onClick={()=>downloadDraft(current)}>Download draft</button>}<button disabled={pending} onClick={()=>{const name=window.prompt('Copy saved contents to path',current.path);if(name&&name!==current.path)mutate({type:'file.duplicate',file:current.id,path:name});}}>Duplicate</button></>}
            {current.path.endsWith('.md')&&<button onClick={()=>setMarkdown(value=>value?.id===current.id?null:{id:current.id,text:drafts.current.get(current.id)??''})}>{markdown?.id===current.id?'Hide Markdown preview':'Preview Markdown'}</button>}
          </div>}
          {markdown&&markdown.id===currentId&&<article className="safe-markdown">{markdown.text.split('\n').slice(0,1000).map((line,index)=>
            /^#{1,6} /.test(line)?<h3 key={index}>{line.replace(/^#{1,6} /,'')}</h3>:<p key={index}>{line||' '}</p>)}</article>}
          <div className={'ide-surface '+(layout.split==='rows'?'split-rows':'split-columns')}
            style={{'--split-a':layout.ratio+'fr','--split-b':(100-layout.ratio)+'fr'} as React.CSSProperties}
            data-split={splitId?'yes':'no'} data-single={splitId===primary?'yes':'no'}>
            {!primary&&<div className="work-empty">Open a file in the explorer or quick open.</div>}
            {liveTabs.map(({id})=>{
              const file=tree.find(item=>item.id===id)!;
              const visible=id===primary||id===splitId;
              return <div className={'ide-document '+(id===primary?'main-group':'side-group')} key={id} hidden={!visible} onPointerDown={()=>setFocused(id)}>
                {file.asset?(visible&&(file.mime?.startsWith('image/')?
                  <div className="asset-preview"><Image unoptimized width={900} height={650} alt={file.path} src={'/api/projects/'+project.id+'/files/'+file.id+'?preview=1'}/></div>:
                  <div className="work-empty">Download this binary file to open it.</div>)):
                  <Editor project={project.id} file={file} user={user} readOnly={!editable} theme={theme} preferences={preferences} second={id===primary&&id===splitId}
                    onSource={onSource} onShare={share} onTask={showTask} onAi={openAi} onReview={reviewSelection} onReviewOpen={openDiscussion} onDebugOpen={debugMarker} onDebugSelection={debugSelection} onReviewBridge={registerReviewBridge} marksRevision={marksRevision} initialLine={jump?.id===id?jump.line:id===requestedFile?requestedLine:undefined}
                    jump={jump?.id===id?jump.stamp:undefined} onMeta={onMeta} onPending={onPending} onFocused={onFocused} onSurface={onSurface} onRestore={onRestore} onRemember={onRemember}/>}
              </div>;
            })}
          </div>
          {current&&!current.asset&&<ExecutionPanel key={project.id} file={current.path} projectId={project.id} canPublish={editable} scopeKey={'codesync:execution:'+user.id+':'+project.id} getSelection={()=>{const view=editors.current.get(current.id);const range=view?.getSelection();return range?view?.getModel()?.getValueInRange(range)??'':'';}} documentId={current.id} onDebugShare={editable?captureDebug:undefined} onAi={(file,message)=>openAi('Explain runtime error',file,editors.current.get(file),message)} onTask={editable?(file,message)=>showTask({file,title:(message.split('\n')[0]?.trim()||'Investigate runtime error').slice(0,100)}):undefined} getCurrent={getCurrent} getSources={getSources}
            revision={revision} command={execution} panelHeight={layout.bottomHeight} onPanelHeight={height=>setLayout(value=>({...value,bottomHeight:height}))} onStatus={setExecutionStatus} onProblems={reportProblems} onShare={text=>share({snippet:text,language:'plain',body:'Execution output · '+current.path})}/>}
          {problems&&<section className="ide-problems" aria-label="Problems">
            {diagnostics.map((issue,index)=><div className="work-diagnostic" key={issue.id+':'+index}><button onClick={()=>select(issue.id,issue.line)}>
              {issue.severity>=8?'Error':issue.severity>=4?'Warning':'Info'} · {tree.find(file=>file.id===issue.id)?.path}:{issue.line}:{issue.column} · {issue.message}</button><button onClick={()=>openAi('Explain compiler error',issue.id,undefined,issue.message)}>Explain diagnostic with AI</button>{editable&&<button onClick={()=>showTask({file:issue.id,start:String(issue.line),title:issue.message.slice(0,100)})}>Create task</button>}</div>)}
            {!diagnostics.length&&<p className="muted">No diagnostics are available for the open models.</p>}
          </section>}
          <footer className="work-status ide-status"><span>{meta?.status??'No text editor'}{meta?.pending?' · '+meta.pending+' awaiting save':current&&!editable?' · Read only':''}</span>
            <span>{meta?.language??'—'} · {meta?('Ln '+meta.line+', Col '+meta.column+(meta.selection?' · '+meta.selection+' selected':'')):'No cursor'} · {meta?.eol??'—'}</span>
            <span>{preferences.indent==='spaces'?'Spaces':'Tabs'}: {preferences.tabSize} · {role} · {peers.length} active · Run: {executionStatus}</span>
            <button onClick={()=>setProblems(!problems)}>Problems {diagnostics.length}</button>
          </footer>
        </div>
        {panel==='search'&&<ProjectSearch project={project.id} onOpen={select}/>}
        {panel==='settings'&&<div className="work-panel"><h1>Editor preferences</h1><EditorSettings value={preferences} onChange={setPreferences}/></div>}
        {panel === 'board' && <div className="work-panel"><h1>Task board</h1><div className="work-controls"><button onClick={()=>showTask()}>Advanced task board and My Tasks</button><Link href={'/projects/'+project.id+'/tasks'}>Open task page</Link></div>{advanced?<TaskBoard key={taskVersion} project={project.id} initial={advanced} query={taskDraft} onShare={id=>share({body:'/projects/'+project.id+'/tasks?task='+id})} onOpenFile={select}/>:<>{editable && <form className="inline-form" action={data => {
          mutate({type:'task.create', title:data.get('title')});
        }}><input name="title" aria-label="Task title" placeholder="New task" required maxLength={100}/><button className="button small" disabled={pending}>Add task</button></form>}
          <div className="board">{columns.map(column => <section key={column}><h2>{statusNames[column]}</h2>{board.filter(task => task.status === column).map(task =>
            <article key={task.id}><strong>{task.title}</strong>{editable && <div><select aria-label={'Status for ' + task.title} value={task.status} disabled={pending}
              onChange={e => mutate({type:'task.move', task:task.id, status:e.target.value})}>{columns.map(status => <option key={status} value={status}>{statusNames[status]}</option>)}</select>
              <button disabled={pending} onClick={() => {if (window.confirm('Delete this task?')) mutate({type:'task.delete', task:task.id});}}>Delete</button></div>}</article>)}</section>)}</div></>}
        </div>}
        {panel === 'activity' && <div className="work-panel"><h1>Project activity</h1>{history.length ? <ul className="plain-list">{history.map(item => <li key={item.id}><strong>{item.name}</strong> · {item.kind.replace('.', ' ')} · {item.subject}<time>{new Date(item.at).toLocaleDateString()}</time></li>)}</ul> : <p className="muted">File and task changes will appear here.</p>}</div>}
        {panel === 'team' && <div className="work-panel"><h1>Members</h1>{peers.filter(peer=>tree.some(file=>file.id===peer.file)).map((peer,index)=><button className="button secondary small" key={index} onClick={()=>select(peer.file)}>Open {peer.name}’s file</button>)}{peers.length>0&&<p className="muted">{peers.map(peer=>peer.name+' · '+(tree.find(file=>file.id===peer.file)?.path??'active file')).join(', ')}</p>}<ul className="plain-list">{team.map(member =>
          <li key={member.id}><strong>{member.name}</strong> <span className="muted">{member.role}</span>
            {role === 'owner' && member.role !== 'owner' && <select aria-label={'Role for ' + member.name} disabled={pending} value={member.role}
              onChange={e => mutate({type:'member.role',user:member.id,role:e.target.value})}>
              <option value="editor">Editor</option><option value="viewer">Viewer</option>
            </select>}
            {role === 'owner' && member.role !== 'owner' && <button disabled={pending} onClick={() => {
              if (window.confirm('Remove this member?')) mutate({type:'member.remove', user:member.id});
            }}>Remove</button>}{role==='owner'&&member.role!=='owner'&&<button onClick={()=>{if(window.confirm('Transfer project ownership to '+member.name+'?'))mutate({type:'member.transfer',user:member.id});}}>Transfer ownership</button>}</li>)}</ul>
          {role!=='owner'&&<button onClick={()=>{if(window.confirm('Leave this project?'))mutate({type:'member.leave'},()=>router.push('/dashboard'));}}>Leave project</button>}
          {role === 'owner' && <div className="inline-form"><select aria-label="Invitation role" value={inviteRole} onChange={e => setInviteRole(e.target.value === 'editor' ? 'editor' : 'viewer')}><option value="editor">Editor</option><option value="viewer">Viewer</option></select>
          <button className="button small" disabled={pending} onClick={() => mutate({type:'invite.create', role:inviteRole})}>Create invitation</button></div>}
          {invitations.length > 0 && <ul className="plain-list">{invitations.map(item => <li key={item.hash}>
            {item.role} invitation <button disabled={pending} onClick={() => mutate({type:'invite.revoke',hash:item.hash},()=>setInvite(''))}>Revoke</button>
          </li>)}</ul>}
          {invite && <label>Invitation link · expires in 24 hours<input readOnly value={invite} onFocus={e => e.target.select()}/><button onClick={()=>void navigator.clipboard.writeText(invite).catch(()=>setError('Clipboard is unavailable. Select and copy the invitation link.'))}>Copy invitation link</button></label>}
        </div>}
      </section>
      {review&&!layout.zen&&<aside className="work-ai-panel work-collab-panel" aria-label="Workspace reviews">
        <header className="work-controls"><strong>Code reviews</strong><button onClick={()=>setReview(undefined)}>Close reviews</button></header>
        <WorkspaceReviews key={review.key} project={project.id} seed={review.seed} bridge={reviewBridge} liveRevision={marksRevision} compact onShare={text=>share({body:text})}/>
      </aside>}
      {debug&&!layout.zen&&<aside className="work-ai-panel work-collab-panel" aria-label="Workspace debugging">
        <header className="work-controls"><strong>Debugging</strong><button onClick={()=>setDebug(undefined)}>Close debugging</button></header>
        <WorkspaceDebug key={debug.key} project={project.id} selectedSession={debug.session} capture={debug.capture} liveRevision={marksRevision} compact/>
      </aside>}
      {ai&&!layout.zen&&<aside className="work-ai-panel" style={{width:aiWidth}} aria-label="Workspace AI assistant">
        <header className="work-controls"><strong>AI assistant</strong><label>Panel width <input type="range" min={300} max={620} value={aiWidth} onChange={event=>setAiWidth(Number(event.target.value))}/></label><button onClick={()=>setAi(undefined)}>Close assistant</button></header>
        <WorkspaceAssistant key={ai.version} project={project.id} seed={ai.seed} compact/>
      </aside>}
      {chatOpen&&!layout.zen&&<ChatPanel key={project.id} conversation={project.id} user={user.id} compact shared={shared} panelWidth={layout.chatWidth} onPanelWidth={width=>setLayout(value=>({...value,chatWidth:width}))} onChange={refreshChatCount}/>}
    </div>
    {palette&&<Palette title={palette==='files'?'Quick open':'Command palette'} close={()=>setPalette(null)} items={palette==='files'?tree.map(file=>({id:file.id,label:file.path,run:()=>select(file.id)})):commands}/>}
  </main>;
}



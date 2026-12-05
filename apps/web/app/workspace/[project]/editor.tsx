'use client';
import {loadEditorMarks} from '../../../lib/collab-work/actions';
import {resolvedAnchor,type RangeAnchor} from '../../../lib/collab-work/anchors';
import type {ReviewBridge} from '../../projects/[project]/reviews/panel';
import type {SharedDraft} from '../../messages/client';
import { useAuth } from '@clerk/nextjs';
import { HocuspocusProvider } from '@hocuspocus/provider';
import Editor, { loader } from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import {decodeSaveMessage,encodeSaveMessage,type EditorPreferences} from '@codesync/shared';
import {DocumentSaveState} from './document-save-state';
import {acquireTransport} from './editor-transport';
import { useEffect, useRef, useState } from 'react';
import { IndexeddbPersistence } from 'y-indexeddb';
import * as Y from 'yjs';
import {rememberCache,removeCache} from '../../editor-cache';

loader.config({paths: {vs: '/monaco/vs'}});

export type EditorMeta={status:string;pending:number;language:string;line:number;column:number;selection:number;eol:string;problems:{line:number;column:number;message:string;severity:number}[]};
export type Surface=editor.IStandaloneCodeEditor;
export type FileReviewBridge=(anchor:RangeAnchor,code:string)=>ReturnType<ReviewBridge>;
const languages: Record<string, string> = {ts:'typescript', tsx:'typescript', js:'javascript', jsx:'javascript', css:'css', html:'html', py:'python', md:'markdown', json:'json', sql:'sql', c:'c', cpp:'cpp', java:'java', php:'php',go:'go',rs:'rust',xml:'xml',yml:'yaml',yaml:'yaml',sh:'shell',bash:'shell',zsh:'shell',cc:'cpp',h:'c',hpp:'cpp'};

export default function CodeEditor({project, file, user, readOnly, theme, preferences, onSource, onShare, onTask, onAi, onReview, onReviewOpen, onDebugOpen, onDebugSelection, onReviewBridge, marksRevision, initialLine, jump, second, onMeta, onPending, onFocused, onSurface, onRestore, onRemember}: {
  onReview:(file:string,start:number,end:number,expected:string)=>void; onReviewOpen:(review:string,thread:string)=>void; onDebugOpen:(session:string)=>void; onDebugSelection:(file:string,line:number,text:string)=>void; onReviewBridge:(file:string,bridge:FileReviewBridge|null)=>void; marksRevision:number;
  project: string; file: {id: string; path: string}; user: {id: string; name: string}; readOnly:boolean; theme:string; preferences:EditorPreferences; second?:boolean; jump?:number; onMeta:(id:string,meta:EditorMeta)=>void; onPending:(id:string,count:number)=>void; onFocused:(id:string,surface:Surface)=>void; onSurface:(id:string,surface:Surface|null)=>void; onRestore:(id:string,side:number)=>editor.ICodeEditorViewState|undefined; onRemember:(id:string,side:number,view:editor.ICodeEditorViewState|null)=>void; onShare:(draft:SharedDraft)=>void; onAi:(action:'Explain selection'|'Explain file'|'Suggest refactoring',file:string,view:Surface)=>void; onTask:(draft:{file:string;start:string;end:string;title:string})=>void; initialLine?:number; onSource:(id:string,text:string,local:boolean)=>void;
}) {
  const {getToken,userId,isLoaded} = useAuth();
  const identityValid=isLoaded&&userId===user.id;
  const [secondary,setSecondary]=useState<Surface>();
  const [api,setApi]=useState<typeof import('monaco-editor')>();
  const participants=useRef(new Set<Surface>());
  const shared=useRef<{provider:HocuspocusProvider;text:Y.Text}|null>(null);
  const [cursor,setCursor]=useState({line:1,column:1,selection:0});
  const [problems,setProblems]=useState<EditorMeta['problems']>([]);
  const [instance, setInstance] = useState<editor.IStandaloneCodeEditor>();
  const [status, setStatus] = useState('Connecting');
  const [loaded, setLoaded] = useState(false);
  const [denied, setDenied] = useState(false);
  const [pendingChanges,setPendingChanges]=useState(0);
  useEffect(() => {
    const model = instance?.getModel();
    if (!instance || !model || !identityValid) return;
    const endpoint = process.env.NEXT_PUBLIC_WS_URL;
    if (!endpoint) return;
    let active = true;
    let binding: {destroy(): void} | undefined;
    let cache: IndexeddbPersistence | undefined;
    let unobserve: (()=>void) | undefined;
    let cursorStyle: HTMLStyleElement | undefined;
    const document = new Y.Doc();
    const key = project + ':' + file.id;
    const localKey='codesync:'+user.id+':'+key;
    if(readOnly) removeCache(localKey);
    const transport=acquireTransport(user.id+':'+project,endpoint);
    const persistence=new DocumentSaveState();
    let outstanding=0;
    let verifying=false;
    const reportPending=()=>{
      if(!active)return;
      const count=Math.max(outstanding,Number(persistence.dirty));
      setPendingChanges(count);
      onPending(file.id,count);
    };
    const changed=(_bytes:Uint8Array,origin:unknown,owner:Y.Doc,transaction:Y.Transaction)=>{
      if(readOnly||owner!==document)return;
      persistence.changed(transaction.local||origin===cache&&cache!==undefined);
      reportPending();
    };
    const provider = new HocuspocusProvider({
      websocketProvider:transport.socket, name:key, document,
      token: async () => {const token=await getToken();return active&&token?token:'';},
      onStatus: ({status}) => {if (active) setStatus(status);},
      onAuthenticated: () => {
        if (!active) return;
        setDenied(false);
        setStatus('connected');
        if (!cache && !readOnly && rememberCache(localKey)) cache = new IndexeddbPersistence(localKey,document);
      },
      onUnsyncedChanges: ({number})=>{outstanding=number;reportPending();},
      onStateless:({payload})=>{
        const reply=decodeSaveMessage(payload);
        if(active&&reply?.type==='saved'&&persistence.acknowledge(reply.revision))reportPending();
      },
      onAuthenticationFailed: () => {
        if(cache){void cache.destroy().then(()=>removeCache(localKey));cache=undefined;}
        else removeCache(localKey);
        if (active) { setDenied(true); setStatus(persistence.dirty?'Access expired · local changes were not confirmed saved':'Access expired · reopen this page'); }
      },
      onSynced: async ({state}) => {
        if (!state || !active || binding) return;
        try {
          const {MonacoBinding} = await import('y-monaco');
          if (!active || binding) return;
          const text = document.getText('content');
          participants.current.add(instance);
          binding = new MonacoBinding(text, model, participants.current, provider.awareness);
          shared.current={provider,text};
          const publish = (event:Y.YTextEvent)=>onSource(file.id,text.toString(),event.transaction.local);
          text.observe(publish);
          unobserve = ()=>text.unobserve(publish);
          onSource(file.id,text.toString(),false);
          setLoaded(true);
        } catch {
          if (active) setStatus('Editor binding failed');
        }
      },
    });
    document.on('update',changed);
    // Retrying schedules a check only. An acknowledgment comes from a persisted row.
    const verifyTimer=window.setInterval(async()=>{
      if(!active||verifying||!persistence.dirty||!provider.isAuthenticated||!provider.isSynced||provider.hasUnsyncedChanges)return;
      verifying=true;
      const generation=persistence.version;
      try {
        const bytes=await crypto.subtle.digest('SHA-256',new Uint8Array(Y.encodeStateAsUpdate(document)));
        const revision=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
        if(active&&provider.isAuthenticated&&persistence.request(generation,revision))
          provider.sendStateless(encodeSaveMessage({type:'verify',revision}));
      } catch {
        if(active)setStatus('Save verification unavailable');
      } finally {verifying=false;}
    },1250);
    provider.attach();
    void transport.socket.connect().catch(()=>{if(active)setStatus('Reconnecting');});
    if (provider.awareness) {
      const awareness = provider.awareness;
      const colors = ['#8d97ff', '#4ec8a6', '#f3a263', '#e27cad', '#6cbeee'];
      cursorStyle = window.document.createElement('style');
      window.document.head.append(cursorStyle);
      const updateCursors = () => {
        if (!cursorStyle) return;
        cursorStyle.textContent = [...awareness.getStates()].flatMap(([id, state]) => {
          if (id === awareness.clientID || state.user?.verified !== true || typeof state.user?.name !== 'string') return [];
          const name = JSON.stringify(state.user.name.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 32));
          const color = colors[id % colors.length];
          return [
            '.yRemoteSelection-' + id + '{background:' + color + '44}',
            '.yRemoteSelectionHead-' + id + '{border-left:2px solid ' + color + ';position:relative}',
            '.yRemoteSelectionHead-' + id + '::after{content:' + name + ';position:absolute;top:-15px;left:0;background:' + color + ';color:#0e1020;font-size:10px;line-height:14px;padding:0 3px;white-space:nowrap}',
          ];
        }).join('\n');
      };
      awareness.on('change', updateCursors);
      awareness.setLocalStateField('user', {present:true});
    }
    return () => {
      active = false;
      window.clearInterval(verifyTimer);
      document.off('update',changed);
      cursorStyle?.remove();
      unobserve?.();
      binding?.destroy();
      shared.current=null;
      provider.destroy();
      transport.release();
      void cache?.destroy();
      document.destroy();
    };
  }, [instance, project, file.id, getToken, identityValid, user.id, readOnly, onSource,onPending]);
  useEffect(()=>{
    const views=[instance,secondary].filter((view):view is Surface=>Boolean(view?.getModel()));
    const cleanup=views.flatMap(view=>{
    const a=view.addAction({id:'codesync.share-selection',label:'Share selected code to project chat',contextMenuGroupId:'navigation',
      run:()=>{
        const model=view.getModel();const selection=view.getSelection();
        if(!model||!selection||selection.isEmpty())return;
        const mode=model.getLanguageId();
        const supported=['javascript','typescript','python','html','css','sql','json'];
        onShare({body:file.path+' · '+(selection.startLineNumber===selection.endLineNumber?'Line '+selection.startLineNumber:'Lines '+selection.startLineNumber+'–'+selection.endLineNumber),snippet:model.getValueInRange(selection).slice(0,6000),reference:file.id,referenceLine:selection.startLineNumber,
          language:supported.includes(mode)?mode as SharedDraft['language']:'plain'});
      }});
    const b=view.addAction({id:'codesync.share-file',label:'Share file reference to project chat',contextMenuGroupId:'navigation',
      run:()=>onShare({reference:file.id,referenceLine:view.getPosition()?.lineNumber,body:file.path})});
    const aiActions=(['Explain selection','Explain file','Suggest refactoring'] as const).map(action=>view.addAction({
      id:'codesync.ai.'+action.replaceAll(' ','-').toLowerCase(),label:action+' with AI',contextMenuGroupId:'navigation',run:()=>onAi(action,file.id,view),
    }));
    if(readOnly)return [a,b,...aiActions];
    const debug=view.addAction({id:'codesync.debug-selection',label:'Share selected source to debugging',contextMenuGroupId:'navigation',run:()=>{
      const model=view.getModel(),range=view.getSelection();
      if(model&&range&&!range.isEmpty())onDebugSelection(file.id,range.startLineNumber,model.getValueInRange(range).slice(0,4000));
    }});
    const review=view.addAction({id:'codesync.review-selection',label:'Review selected lines',contextMenuGroupId:'navigation',run:()=>{
      const range=view.getSelection();
      const model=view.getModel();
      if(range&&model){
        const first=range.startLineNumber,last=range.endLineNumber;
        const expected=Array.from({length:last-first+1},(_,i)=>model.getLineContent(first+i)).join('\n');
        onReview(file.id,first,last,expected);
      }
    }});
    const task=view.addAction({id:'codesync.create-task',label:'Create task from selected code',contextMenuGroupId:'navigation',run:()=>{
      const selection=view.getSelection();
      if(!selection)return;
      onTask({file:file.id,start:String(selection.startLineNumber),end:String(selection.endLineNumber),title:('Follow up on '+file.path).slice(0,100)});
    }});
    return [a,b,task,review,debug,...aiActions];});
    return()=>{for(const disposable of cleanup)disposable.dispose();};
  },[instance,secondary,file.id,file.path,onShare,onTask,onAi,onReview,onDebugSelection,readOnly]);
  useEffect(()=>{
    if(!instance)return;
    const model=instance.getModel();
    if(!model)return;
    onSurface(file.id,instance);
    return()=>{onSurface(file.id,null);
      setTimeout(()=>{if(!api?.editor.getEditors().some(item=>item.getModel()===model)&&!model.isDisposed())model.dispose();},0);
    };
  },[instance,file.id,onSurface,api]);
  useEffect(()=>{
    if(!instance||!loaded)return;
    const view=onRestore(file.id,0);if(view)instance.restoreViewState(view);
    const save=()=>onRemember(file.id,0,instance.saveViewState());
    const scroll=instance.onDidScrollChange(save),move=instance.onDidChangeCursorSelection(save);
    return()=>{scroll.dispose();move.dispose();};
  },[instance,loaded,file.id,onRestore,onRemember]);
  useEffect(()=>{
    const model=instance?.getModel();
    if(instance&&model&&loaded&&initialLine&&initialLine>0){
      const line=Math.min(model.getLineCount(),Math.floor(initialLine));
      instance.setPosition({lineNumber:line,column:1});instance.revealLineInCenter(line);
    }
  },[initialLine,instance,loaded,jump]);
  useEffect(()=>{
    if(!secondary?.getModel()||!second||!loaded)return;
    const set=participants.current;
    set.add(secondary);
    const view=onRestore(file.id,1);
    if(view)secondary.restoreViewState(view);
    const save=()=>onRemember(file.id,1,secondary.saveViewState());
    const scrolling=secondary.onDidScrollChange(save);
    const movement=secondary.onDidChangeCursorSelection(({selection})=>{
      save();
      const sync=shared.current,model=secondary.getModel();
      if(!sync||!model||!secondary.hasTextFocus())return;
      const anchor=model.getOffsetAt(selection.getSelectionStart());
      const head=model.getOffsetAt(selection.getPosition());
      sync.provider.awareness?.setLocalStateField('selection',{anchor:Y.createRelativePositionFromTypeIndex(sync.text,anchor),head:Y.createRelativePositionFromTypeIndex(sync.text,head)});
    });
    return()=>{set.delete(secondary);scrolling.dispose();movement.dispose();};
  },[secondary,second,loaded,file.id,onRestore,onRemember]);
  useEffect(()=>{
    const views=[instance,second?secondary:undefined].filter((view):view is Surface=>Boolean(view));
    const disposables=views.flatMap(view=>[
      view.onDidFocusEditorText(()=>onFocused(file.id,view)),
      view.onDidChangeCursorSelection(({selection})=>{
        if(view!==instance&&!view.hasTextFocus())return;
        const pos=selection.getPosition();
        setCursor({line:pos.lineNumber,column:pos.column,selection:view.getModel()?.getValueLengthInRange(selection)??0});
      }),
    ]);
    return()=>{for(const item of disposables)item.dispose();};
  },[instance,secondary,second,file.id,onFocused]);
  useEffect(()=>{
    const model=instance?.getModel();
    if(!model||!api)return;
    const notify=()=>setProblems(api.editor.getModelMarkers({resource:model.uri}).slice(0,100).map(item=>({
      line:item.startLineNumber,column:item.startColumn,message:item.message,severity:item.severity,
    })));
    const subscription=api.editor.onDidChangeMarkers(uris=>{if(uris.some(uri=>uri.toString()===model.uri.toString()))notify();});
    const initial=setTimeout(notify,0);
    return()=>{clearTimeout(initial);subscription.dispose();};
  },[api,instance]);
  const language=languages[file.path.split('.').pop()?.toLowerCase()??'']??'plaintext';
  useEffect(()=>{
    const model=instance?.getModel();
    model?.updateOptions({tabSize:preferences.tabSize,insertSpaces:preferences.indent==='spaces'});
    onMeta(file.id,{...cursor,language,eol:model?.getEOL()==='\r\n'?'CRLF':'LF',problems,pending:pendingChanges,
      status:process.env.NEXT_PUBLIC_WS_URL?status:'Collaboration URL is missing'});
  },[instance,file.id,cursor,language,problems,pendingChanges,status,onMeta,preferences.tabSize,preferences.indent]);
  useEffect(()=>{
    if(!instance||readOnly)return;
    onReviewBridge(file.id,(anchor,replacement)=>{
      const synced=shared.current;
      const model=instance.getModel();
      const range=synced?resolvedAnchor(synced.text,anchor):null;
      if(!synced||!model||!range||model.getValue()!==synced.text.toString())return null;
      const initialVersion=model.getVersionId();
      const fingerprint=async(text:string)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
      return {original:anchor.quote,plan:async()=>{
        if(model.isDisposed()||model.getVersionId()!==initialVersion)return {error:'The active document changed. Review the replacement again.'};
        const text=model.getValue();
        try{return {expected:await fingerprint(text.slice(0,range.start)+replacement+text.slice(range.end)),offset:range.start};}
        catch{return {error:'A secure browser context is required for saved verification.'};}
      },apply:async()=>{
        if(instance.getRawOptions().readOnly||shared.current!==synced||instance.getModel()!==model||model.isDisposed()||model.getVersionId()!==initialVersion)
          return {error:'The active document changed. Review the replacement again.'};
        const latest=resolvedAnchor(synced.text,anchor);
        if(!latest||latest.start!==range.start||latest.end!==range.end||model.getValue()!==synced.text.toString())
          return {error:'The review range is stale or detached.'};
        const start=model.getPositionAt(range.start),end=model.getPositionAt(range.end);
        instance.pushUndoStop();
        const applied=instance.executeEdits('codesync.review-suggestion',[{range:{startLineNumber:start.lineNumber,startColumn:start.column,endLineNumber:end.lineNumber,endColumn:end.column},text:replacement,forceMoveMarkers:true}]);
        instance.pushUndoStop();
        if(!applied)return {error:'Monaco could not apply the reviewed replacement.'};
        const output=model.getValue();
        try{
          return {expected:await fingerprint(output),offset:range.start};
        }catch{return {error:'The change was applied locally. Saved verification requires a secure browser context.'};}
      }};
    });
    return ()=>onReviewBridge(file.id,null);
  },[file.id,instance,onReviewBridge,readOnly]);

  useEffect(()=>{
    if(!instance)return;
    const views=[instance,secondary].filter((view):view is Surface=>Boolean(view));
    const collections=views.map(view=>view.createDecorationsCollection());
    const navigation=new Map<number,{review?:string;thread?:string;debugging?:string}>();
    let data:Awaited<ReturnType<typeof loadEditorMarks>>['data'];
    let active=true,revision=0,timer:ReturnType<typeof setTimeout>|undefined;
    async function paint(){
      if(!instance||!active)return;
      const ticket=++revision;
      const synced=shared.current,model=instance.getModel();
      if(!data||!synced||!model)return;
      const marks:editor.IModelDeltaDecoration[]=[];
      const actions=new Map<number,{review?:string;thread?:string;debugging?:string}>();
      if(synced.text.toString()!==model.getValue()){
        for(const collection of collections)collection.clear();
        navigation.clear();
        return;
      }
      for(const item of data.reviews){
        if(!item.start||!item.end||!item.quote)continue;
        const range=resolvedAnchor(synced.text,{start:item.start,end:item.end,quote:item.quote});
        if(!range)continue;
        const start=model.getPositionAt(range.start),end=model.getPositionAt(range.end);
        marks.push({range:{startLineNumber:start.lineNumber,startColumn:start.column,endLineNumber:end.lineNumber,endColumn:end.column},
          options:{isWholeLine:true,className:'codesync-review-line',glyphMarginClassName:'codesync-review-marker',glyphMarginHoverMessage:{value:'Open review discussion'}}});
        actions.set(start.lineNumber,{review:item.review,thread:item.id});
      }
      if(data.debugging.length&&crypto.subtle){
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(model.getValue()));
        const hash=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
        if(!active||ticket!==revision)return;
        for(const item of data.debugging){
          if(!item.line||item.line>model.getLineCount()||item.sourceHash!==hash)continue;
          marks.push({range:{startLineNumber:item.line,startColumn:1,endLineNumber:item.line,endColumn:1},
            options:{isWholeLine:true,glyphMarginClassName:'codesync-debug-marker',glyphMarginHoverMessage:{value:'Open debugging bookmark'}}});
          if(!actions.has(item.line))actions.set(item.line,{debugging:item.session});
        }
      }
      if(!active||ticket!==revision)return;
      navigation.clear();
      for(const pair of actions)navigation.set(...pair);
      for(const collection of collections)collection.set(marks);
    }
    function schedule(){
      revision++;
      navigation.clear();
      for(const collection of collections)collection.clear();
      clearTimeout(timer);
      timer=setTimeout(()=>void paint().catch(()=>{}),75);
    }
    const edits=instance.onDidChangeModelContent(schedule);
    const events=views.map(view=>view.onMouseDown(event=>{
      const target=event.target;
      if(target.type!==2||!target.position)return;
      const pick=navigation.get(target.position.lineNumber);
      if(pick?.review&&pick.thread)onReviewOpen(pick.review,pick.thread);
      if(pick?.debugging)onDebugOpen(pick.debugging);
    }));
    void loadEditorMarks(project,file.id).then(result=>{if(active){data=result.data;schedule();}}).catch(()=>{});
    return ()=>{active=false;clearTimeout(timer);edits.dispose();for(const event of events)event.dispose();for(const collection of collections)collection.clear();};
  },[project,file.id,instance,secondary,marksRevision,onReviewOpen,onDebugOpen]);

  const modelPath='codesync://'+user.id+'/'+project+'/'+file.id;
  const options:editor.IStandaloneEditorConstructionOptions={
    readOnly:readOnly||!loaded||denied||!identityValid,automaticLayout:true,fontFamily:preferences.font+' , monospace',
    fontSize:preferences.fontSize,lineHeight:preferences.lineHeight,tabSize:preferences.tabSize,insertSpaces:preferences.indent==='spaces',
    wordWrap:preferences.wrap,minimap:{enabled:preferences.minimap},lineNumbers:preferences.numbers,renderWhitespace:preferences.whitespace,
    autoClosingBrackets:preferences.brackets,cursorStyle:preferences.cursor,scrollBeyondLastLine:false,ariaLabel:file.path,
  };
  return <div className={'editor-pane file-views'+(second?' same-document-split':'')}>
    <Editor height="100%" path={modelPath} keepCurrentModel theme={theme} language={language}
      onMount={(view,monaco)=>{setApi(monaco);setInstance(view);}} options={{...options,glyphMargin:true}}/>
    {second&&<Editor height="100%" path={modelPath} keepCurrentModel theme={theme} language={language} onMount={setSecondary} options={{...options,glyphMargin:true,ariaLabel:file.path+' secondary view'}}/>}
  </div>;
}

import { executionWorker } from './worker';

type Payload = {
  language:'javascript'|'python'|'preview'|'sqlite';
  source:string;
  stdin?:string;
  files?:Record<string,string>;
  entry?:string;
  assets?:Record<string,ArrayBuffer>;
  html?:string;
  pages?:string[];
  css?:string;
};
export type SandboxMessage =
  | {type:'ready'|'running'|'done'|'failed'}
  | {type:'sql';tables:{columns:string[];rows:string[][];count:number}[];truncated:boolean;statements:number}
  | {type:'navigate';path:string}
  | {type:'truncated'}
  | {type:'output';level:'log'|'info'|'error'|'warn';text:string};

export function sandboxMessage(value:unknown): value is SandboxMessage {
  if (!value || typeof value !== 'object' || !('type' in value)) return false;

  if(value.type==='navigate')return 'path' in value&&typeof value.path==='string'&&value.path.length<=240;
  if(value.type==='truncated')return true;
  if(value.type==='sql'&&'tables' in value&&Array.isArray(value.tables)&&value.tables.length<=8&&'statements' in value&&Number.isInteger(value.statements)&&'truncated' in value&&typeof value.truncated==='boolean'){
    return value.tables.every(table=>table&&Array.isArray(table.columns)&&table.columns.length<=30&&table.columns.every((name:unknown)=>typeof name==='string'&&name.length<=120)&&
      Array.isArray(table.rows)&&table.rows.length<=100&&table.rows.every((row:unknown)=>Array.isArray(row)&&row.length===table.columns.length&&row.every(cell=>typeof cell==='string'&&cell.length<=160))&&Number.isSafeInteger(table.count));
  }
  if (value.type === 'output') return 'text' in value && typeof value.text === 'string' && value.text.length <= 4096 &&
    'level' in value && ['log','info','error','warn'].includes(String(value.level));
  return typeof value.type === 'string' && ['ready','running','done','failed'].includes(value.type);
}

// Project markup only enters an inert template. The preview creates fresh, allowlisted nodes.
function sandboxFrame(parentOrigin:string, token:string, workerProgram:string) {
  const notify = (data:unknown) => parent.postMessage({token,data},parentOrigin);
  const container = document.body;
  const allowed = new Set('div span main section article header footer nav aside h1 h2 h3 h4 h5 h6 p button strong em b i small ul ol li pre code blockquote hr br table tbody thead tr td th label input textarea select option details summary'.split(' '));
  const attributes = new Set(['id','class','title','style','placeholder','value','checked','disabled','open','aria-label','role']);
  const elements = new Map<string,HTMLElement>();
  let worker:Worker | undefined;
  let updates = 0;
  let logs = 0;
  const begin = (event:MessageEvent) => {
    if (event.source !== parent || event.origin !== parentOrigin || event.data?.token !== token) return;
    window.removeEventListener('message',begin);
    const data = event.data.payload as Payload;
    if (!data || typeof data.source !== 'string' || data.source.length > 262144) return notify({type:'failed'});
    try {
      const description:Record<string,string> = Object.create(null);
      if (data.language === 'preview') {
        const style = document.createElement('style');
        style.textContent = data.css ?? '';
        document.head.append(style);
        const template = document.createElement('template');
        template.innerHTML = data.html ?? '';
        let count = 0;
        function copy(node:Node, to:HTMLElement, depth=0) {
          if (++count > 1500 || depth > 40) return;
          if (node.nodeType === Node.TEXT_NODE) { to.append(document.createTextNode(node.textContent ?? '')); return; }
          if (!(node instanceof Element) || !allowed.has(node.localName)) return;
          const target = document.createElement(node.localName);
          for (const attr of Array.from(node.attributes)) {
            if (attributes.has(attr.name)) target.setAttribute(attr.name,attr.value);
          }
          if (target instanceof HTMLInputElement) target.type = 'text';
          if (target instanceof HTMLButtonElement){
            target.type='button';
            const path=node.getAttribute('data-codesync-page');
            if(path&&data.pages?.includes(path))target.addEventListener('click',()=>notify({type:'navigate',path}));
          }
          to.append(target);
          for (const child of Array.from(node.childNodes)) copy(child,target,depth+1);
          const selectors = [target.localName,...[...target.classList].slice(0,8).map(c=>'.'+c)];
          if (target.id) selectors.push('#'+target.id);
          for (const selector of selectors) {
            if (selector.length > 128 || elements.has(selector)) continue;
            elements.set(selector,target);
            description[selector] = (target.textContent ?? '').slice(0,4096);
            target.addEventListener('click',()=>worker?.postMessage({type:'click',target:selector}));
          }
        }
        for (const node of Array.from(template.content.childNodes)) copy(node,container);
      }
      const url = URL.createObjectURL(new Blob([workerProgram],{type:'text/javascript'}));
      try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
      worker.addEventListener('error',error => {
        notify({type:'output',level:'error',text:(error.message || 'Sandbox worker failed to start').slice(0,4096)});
        notify({type:'failed'});
      });
      const active = worker;
      active.onmessage = ({data:result}) => {
        if (!result || typeof result !== 'object') return;
        if (result.type === 'text' && typeof result.target === 'string' && typeof result.text === 'string') {
          if (++updates > 1000) { active.terminate(); notify({type:'failed'}); return; }
          const element = elements.get(result.target);
          if (element) element.textContent = result.text.slice(0,4096);
        } else if (result.type === 'output') {
          if (++logs > 220) { active.terminate(); notify({type:'failed'}); return; }
          if (typeof result.text === 'string' && ['log','info','warn','error'].includes(result.level)) {
            notify({type:'output',level:result.level,text:result.text.slice(0,4096)});
          }
        } else if(result.type==='sql'&&data.language==='sqlite')notify(result);
        else if (['running','done','failed','truncated'].includes(result.type)) notify({type:result.type});
      };
      active.postMessage({type:'run',...data,elements:description});
    } catch (error) {
      notify({type:'output',level:'error',text:String(error).slice(0,4096)});
      notify({type:'failed'});
    }
  };
  window.addEventListener('message',begin);
  window.addEventListener('pagehide',()=>worker?.terminate(),{once:true});
  notify({type:'ready'});
}

export function mountSandbox(host:HTMLElement, payload:Payload, onMessage:(message:SandboxMessage)=>void, visible=false) {
  const frame = document.createElement('iframe');
  frame.title = visible ? 'Sandboxed website preview' : 'Isolated code runner';
  frame.className = visible ? 'execution-frame' : 'execution-hidden';
  frame.setAttribute('sandbox','allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  const token = crypto.randomUUID();
  const nonce = crypto.randomUUID();
  const literal = (value:string)=>JSON.stringify(value).replaceAll('<','\u003c');
  const bootstrap = '('+sandboxFrame.toString()+')('+literal(location.origin)+','+literal(token)+','+
    literal('('+executionWorker.toString()+')();')+');';
  const csp = "default-src 'none'; script-src 'nonce-"+nonce+"' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'";
  let sent = false;
  const receive = (event:MessageEvent) => {
    if (event.source !== frame.contentWindow || event.origin !== 'null' || event.data?.token !== token || !sandboxMessage(event.data.data)) return;
    if (event.data.data.type === 'ready') {
      if (sent) return;
      sent = true;
      frame.contentWindow?.postMessage({token,payload},'*');
    } else onMessage(event.data.data);
  };
  const remove = () => { window.removeEventListener('message',receive); frame.remove(); };
  window.addEventListener('message',receive);
  frame.srcdoc = '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><body><script nonce="'+nonce+'">'+bootstrap+'</script>';
  host.append(frame);
  return remove;
}

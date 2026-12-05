// Serialized into a worker inside the opaque frame. Keep this function self-contained.
export function executionWorker() {
  const scope = globalThis as unknown as {
    postMessage(data: unknown):void;
    onmessage: ((event: MessageEvent) => void) | null;
    importScripts(...urls:string[]):void;
    loadPyodide(options:Record<string,unknown>):Promise<{runPythonAsync(code:string):Promise<unknown>;FS:{mkdirTree(path:string):void;writeFile(path:string,contents:string):void}}>;
    fetch:typeof fetch;
    document?:unknown;
  };
  const send = scope.postMessage.bind(scope);
  const AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;
  let messages = 0;
  let output = 0;
  let truncated=false;
  function log(level:string, values:unknown[]) {
    if (messages >= 200 || output >= 32000) {if(!truncated){truncated=true;send({type:'truncated'});}return;}
    messages++;
    const line = values.slice(0,16).map(value => {
      try { return (typeof value === 'string' ? value : JSON.stringify(value) ?? String(value)).slice(0,2000); }
      catch { return String(value).slice(0,2000); }
    }).join(' ').slice(0, Math.min(4096,32000-output));
    output += line.length;
    send({type:'output',level,text:line});
  }
  for (const level of ['log','warn','info','error'] as const) {
    console[level] = (...values:unknown[]) => log(level,values);
  }
  const errors = (error:unknown) => log('error',[error instanceof Error ? error.stack ?? error.message : String(error)]);
  globalThis.addEventListener('unhandledrejection', event => errors((event as PromiseRejectionEvent).reason));
  globalThis.addEventListener('error', event => errors((event as ErrorEvent).message));
  const listeners = new Map<string, ((event:{type:string})=>void)[]>();
  let started = false;
  scope.onmessage = async event => {
    const input = event.data;
    if (input?.type === 'click' && typeof input.target === 'string') {
      for (const handler of listeners.get(input.target) ?? []) {
        try { await handler({type:'click'}); } catch (error) { errors(error); }
      }
      return;
    }
    if (started || input?.type !== 'run') return;
    started = true;
    try {
      // Prevent a program from multiplying CPU usage by creating child workers.
      for (const key of ['Worker','SharedWorker','postMessage']) {
        if (key in globalThis) Object.defineProperty(globalThis,key,{value:undefined,writable:false,configurable:false});
      }
      
      for(let prototype=Object.getPrototypeOf(globalThis);prototype;prototype=Object.getPrototypeOf(prototype)){
        const descriptor=Object.getOwnPropertyDescriptor(prototype,'postMessage');
        if(descriptor?.configurable)Object.defineProperty(prototype,'postMessage',{value:undefined,writable:false,configurable:false});
      }
      if (input.language === 'sqlite') {
        const assets=input.assets as Record<string,ArrayBuffer>;
        const url=URL.createObjectURL(new Blob([assets['sql-wasm.js']],{type:'text/javascript'}));
        try {
          scope.importScripts(url);
          const SQL=await (globalThis as unknown as {initSqlJs(options:{wasmBinary:ArrayBuffer}):Promise<{
            Database:new()=>{run(sql:string):unknown;close():void;iterateStatements(sql:string):Iterable<{
              step():boolean;getColumnNames():string[];get():unknown[];
            }>};
          }>}).initSqlJs({wasmBinary:assets['sql-wasm.wasm']});
          const database=new SQL.Database();
          try {
            database.run('PRAGMA hard_heap_limit=33554432; PRAGMA max_page_count=2048; PRAGMA temp_store=MEMORY;');
            send({type:'running'});
            const tables:{columns:string[];rows:string[][];count:number}[]=[];
            let statements=0,cells=0,truncated=false;
            for(const statement of database.iterateStatements(input.source)){
              if(++statements>60)throw new Error('SQLite statement limit exceeded.');
              const names=statement.getColumnNames();
              const columns=names.slice(0,30).map(name=>name.slice(0,120));
              const rows:string[][]=[];
              let count=0;
              if(names.length>30)truncated=true;
              while(statement.step()){
                count++;
                if(tables.length>=8||rows.length>=100||cells+columns.length>1500){truncated=true;continue;}
                rows.push(statement.get().slice(0,30).map(value=>value===null?'NULL':value instanceof Uint8Array?'[binary '+value.length+' bytes]':String(value).slice(0,160)));
                cells+=columns.length;
              }
              if(columns.length&&tables.length<8)tables.push({columns,rows,count});
            }
            send({type:'sql',tables,truncated,statements});
          } finally { database.close(); }
        } finally { URL.revokeObjectURL(url); }
      } else if (input.language === 'python') {

        const assets = input.assets as Record<string,ArrayBuffer>;
        const base = 'https://codesync-runtime.invalid/';
        const request = scope.fetch.bind(scope);
        const imports = scope.importScripts.bind(scope);
        function assetName(value:string) {
          const url = new URL(value,base);
          return url.href.startsWith(base) ? url.pathname.slice(1) : '';
        }
        const blobUrls: string[] = [];
        function localScript(name:string) {
          const url = URL.createObjectURL(new Blob([assets[name]],{type:'text/javascript'}));
          blobUrls.push(url);
          return url;
        }
        scope.importScripts = (...urls:string[]) => imports(...urls.map(url => {
          const name = assetName(url);
          return Object.hasOwn(assets,name) ? localScript(name) : url;
        }));
        scope.fetch = async (resource, options) => {
          const name = assetName(typeof resource === 'object' && 'url' in resource ? resource.url : String(resource));
          if (!Object.hasOwn(assets,name)) return request(resource,options);
          return new Response(assets[name],{headers:{'Content-Type':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'}});
        };
        try {
          imports(localScript('pyodide.js'));
          const lines = input.stdin ? String(input.stdin).split(/\r?\n/) : [];
          const py = await scope.loadPyodide({
            indexURL:base, jsglobals:{},
            stdout:(text:string)=>log('log',[text]), stderr:(text:string)=>log('error',[text]),
            stdin:()=>lines.shift() ?? null,
          });
          send({type:'running'});
          let program=String(input.source);
          if(input.files&&typeof input.entry==='string'){
            py.FS.mkdirTree('/project');
            for(const [path,contents] of Object.entries(input.files as Record<string,string>)){
              const destination='/project/'+path;
              py.FS.mkdirTree(destination.slice(0,destination.lastIndexOf('/')));
              py.FS.writeFile(destination,contents);
            }
            const entry='/project/'+input.entry;
            program='import os, sys\nos.chdir("/project")\n__file__ = '+JSON.stringify(entry)+
              '\nsys.path[:0] = [os.path.dirname(__file__), "/project"]\nwith open(__file__, encoding="utf-8") as _codesync_entry:\n    exec(compile(_codesync_entry.read(), __file__, "exec"), globals())';
          }
          const result = await py.runPythonAsync(program);
          if (result && typeof result === 'object' && 'destroy' in result && typeof result.destroy === 'function') result.destroy();
        } finally { for (const url of blobUrls) URL.revokeObjectURL(url); }
      } else if (input.language === 'preview') {
        const entries = input.elements as Record<string,string>;
        const values = new Map(Object.entries(entries));
        const document = {
          getElementById(id:string) { return this.querySelector('#' + id); },
          querySelector(selector:string) {
            if (!Object.hasOwn(entries,selector)) return null;
            return {
              get textContent() { return values.get(selector) ?? ''; },
              set textContent(value:unknown) {
                const text = String(value).slice(0,4096);
                values.set(selector,text);
                send({type:'text',target:selector,text});
              },
              addEventListener(type:string, handler:(event:{type:string})=>void) {
                if (type !== 'click' || typeof handler !== 'function') return;
                const hooks = listeners.get(selector) ?? [];
                if (hooks.length < 10) listeners.set(selector,[...hooks,handler]);
              },
            };
          },
          addEventListener(type:string, handler:()=>void) {
            if (type === 'DOMContentLoaded' && typeof handler === 'function') queueMicrotask(handler);
          },
        };
        await new AsyncFunction('document',input.source)(document);
      } else {
        send({type:'running'});
        const lines = input.stdin ? String(input.stdin).split(/\r?\n/) : [];
        await new AsyncFunction('prompt',input.source)(()=>lines.shift() ?? null);
      }
      send({type:'done'});
    } catch (error) {
      errors(error);
      send({type:'failed'});
    }
  };
}

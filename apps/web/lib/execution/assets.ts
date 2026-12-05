import {pythonFiles,resolveModule} from './source';
type BrowserCompiler = typeof import('esbuild-wasm/esm/browser.js');
let compiler:Promise<BrowserCompiler> | undefined;

function loadCompiler() {
  if (typeof window === 'undefined') throw new Error('The execution compiler requires a browser.');
  const url = '/execution-runtime/esbuild-browser.js';
  // The browser loads the prepared module directly. Keep it out of Next.js's SSR graph.
  compiler ??= (import(/* turbopackIgnore: true */ /* webpackIgnore: true */ url) as Promise<BrowserCompiler>).then(async esbuild => {
    await esbuild.initialize({wasmURL:'/execution-runtime/esbuild.wasm'});
    return esbuild;
  }).catch(error=>{compiler=undefined;throw error;});
  return compiler;
}

export async function transpile(source:string) {
  const esbuild = await loadCompiler();
  const result = await esbuild.transform(source,{loader:'ts',target:'es2022', sourcefile:'current.ts'});
  return result.code;
}

let python:Promise<Record<string,ArrayBuffer>> | undefined;
export function loadPythonAssets() {
  python ??= Promise.all(pythonFiles.map(async name => {
    const response = await fetch('/execution-runtime/'+name,{
      credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error('Python runtime asset unavailable: '+name);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > 32 * 1024 * 1024) throw new Error('Python runtime asset is too large.');
    return [name,buffer] as const;
  })).then(entries=>Object.fromEntries(entries)).catch(error=>{python=undefined;throw error;});
  return python;
}

export async function bundleProgram(entry:string,files:Record<string,string>){
  const esbuild=await loadCompiler();
  const result=await esbuild.build({entryPoints:['codesync-entry'],bundle:true,write:false,format:'esm',target:'es2022',
    logLevel:'silent',sourcemap:'inline',plugins:[{name:'isolated-project',setup(build){
      build.onResolve({filter:/.*/},args=>{
        if(args.kind==='entry-point')return {path:'codesync-entry',namespace:'project'};
        const target=args.importer==='codesync-entry'?entry:resolveModule(files,args.importer,args.path);
        return target?{path:target,namespace:'project'}:{errors:[{text:'Only selected relative project imports are supported: '+args.path}]};
      });
      build.onLoad({filter:/.*/,namespace:'project'},args=>args.path==='codesync-entry'?
        {contents:'import "entry";',loader:'js'}:{contents:files[args.path],loader:args.path.endsWith('.ts')?'ts':'js'});
    }}]});
  return result.outputFiles[0].text;
}
let sqlite:Promise<Record<string,ArrayBuffer>>|undefined;
export function loadSqliteAssets(){
  sqlite??=Promise.all(['sql-wasm.js','sql-wasm.wasm'].map(async name=>{
    const response=await fetch('/execution-runtime/'+name,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw new Error('SQLite runtime unavailable.');
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength>4*1024*1024)throw new Error('SQLite runtime asset exceeds its size limit.');
    return [name,bytes] as const;
  })).then(Object.fromEntries).catch(error=>{sqlite=undefined;throw error;});
  return sqlite;
}

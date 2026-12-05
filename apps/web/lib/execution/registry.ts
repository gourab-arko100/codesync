export const runtimes = [
  {id:'javascript',name:'JavaScript',extensions:['js','mjs'],backend:'Browser JavaScript',version:'Browser engine',build:'Bundle for relative imports',packages:'Selected project modules',stdin:true,multi:true},
  {id:'typescript',name:'TypeScript',extensions:['ts'],backend:'esbuild WASM → browser JavaScript',version:'esbuild 0.28.2',build:'Transpile and bundle',packages:'Selected project modules',stdin:true,multi:true},
  {id:'python',name:'Python',extensions:['py'],backend:'Pyodide',version:'Pyodide 0.29.3 / Python 3.13.2',build:'Interpreted',packages:'Bundled standard library and selected Python files',stdin:true,multi:true},
  {id:'sqlite',name:'SQL (SQLite)',extensions:['sql'],backend:'SQLite WebAssembly',version:'SQLite 3.54.1 / sql.js 1.17.0',build:'In-memory SQLite script',packages:'Built-in SQLite functions',stdin:false,multi:false},
  {id:'preview',name:'HTML / CSS',extensions:['html','css'],backend:'Isolated website preview',version:'Browser layout engine',build:'Allowlisted markup and classic scripts',packages:'Relative styles and scripts',stdin:false,multi:true},
] as const;

export const editingOnly = [
  {name:'C',extensions:['c','h']},{name:'C++',extensions:['cpp','cc','cxx','hpp']},
  {name:'Java',extensions:['java']},{name:'PHP',extensions:['php']},
  {name:'Rust',extensions:['rs']},{name:'Go',extensions:['go']},
] as const;
export const runtimeFor=(path:string)=>runtimes.find(runtime=>runtime.extensions.some(ext=>ext===path.split('.').at(-1)?.toLowerCase()));
export const editingLanguage=(path:string)=>editingOnly.find(runtime=>runtime.extensions.some(ext=>ext===path.split('.').at(-1)?.toLowerCase()));

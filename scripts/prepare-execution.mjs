import {createRequire} from 'node:module';
import {copyFile,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
const destination = new URL('../apps/web/public/execution-runtime/',import.meta.url);
const resolve = createRequire(new URL('../apps/web/package.json',import.meta.url)).resolve;
const esbuild = dirname(resolve('esbuild-wasm/package.json'));
const sqlite = dirname(resolve('sql.js'));
const pyodide = dirname(resolve('pyodide'));
await mkdir(destination,{recursive:true});
await Promise.all([
  ['esbuild.wasm',esbuild],
  ['sql-wasm.js',sqlite],['sql-wasm.wasm',sqlite],
  ...['pyodide.js','pyodide.asm.js','pyodide.asm.wasm','python_stdlib.zip','pyodide-lock.json'].map(name=>[name,pyodide]),
].map(([name,from])=>copyFile(join(from,name),new URL(name,destination))));

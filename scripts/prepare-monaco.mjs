import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';

const require=createRequire(new URL('../apps/web/package.json',import.meta.url));
const root=dirname(require.resolve('monaco-editor/package.json'));
const destination=new URL('../apps/web/public/monaco/vs/',import.meta.url);
const digest=value=>createHash('sha256').update(value).digest('hex');

if(require('monaco-editor/package.json').version!=='0.55.1'||require('dompurify').version!=='3.5.1')
  throw new Error('Review the Monaco sanitizer adapter before upgrading either dependency.');

const amdName='editor.api-CalNCsUg.js';
const amd=await readFile(join(root,'min','vs',amdName),'utf8');
const start=amd.indexOf('/*! @license DOMPurify 3.2.7');
const tail='var K_=pq();';
const end=amd.indexOf(tail,start)+tail.length;
const header='["exports"],(function(so){';
if(start<0||!amd.includes(header)||digest(amd.slice(start,end))!=='607ab5661c267ea57d35fe04c7ea7450ecb7d23cba105d819cc159739d2b5265')
  throw new Error('Unexpected Monaco AMD sanitizer. Refusing to publish the unverified asset.');

const purify=require.resolve('dompurify');
const esmPath=join(root,'esm','vs','base','browser','dompurify','dompurify.js');
const esm=await readFile(esmPath,'utf8');
const replacement=await readFile(join(dirname(purify),'purify.es.mjs'),'utf8');
const previousAdapter="export { default } from 'dompurify';\n";
if(esm!==replacement&&esm!==previousAdapter&&digest(esm)!=='9b2835fc7de5bd37faff156e83bf060067577a1f09c6620d9f37d5fa5e5970b1')
  throw new Error('Unexpected Monaco ESM sanitizer. Refusing to bundle the unverified dependency.');
if(esm!==replacement)await writeFile(esmPath,replacement);

await mkdir(destination,{recursive:true});
await cp(join(root,'min','vs'),destination,{recursive:true});
await cp(join(dirname(purify),'purify.min.js'),new URL('codesync-dompurify.js',destination));
await cp(join(dirname(purify),'..','LICENSE'),new URL('codesync-dompurify.LICENSE.txt',destination));
const patched=(amd.slice(0,start)+'var K_=patchedPurify;'+amd.slice(end))
  .replace(header,'["exports","vs/codesync-dompurify"],(function(so,patchedPurify){');
await writeFile(new URL(amdName,destination),patched);

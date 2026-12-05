import {sourceLimit} from './source';
import {isSensitiveProjectPath,validTreePath} from '@codesync/shared';

export function projectInputs(entry:string,code:string,items:Map<string,string>,selected?:string[]){
  const result:Record<string,string>=Object.create(null);
  let total=0;
  const entries=new Map(items);
  entries.set(entry,code);
  const allowed=selected?new Set([entry,...selected]):undefined;
  for(const [path,text] of entries){
    if(allowed&&!allowed.has(path)||path!==entry&&!/\.(?:ts|m?js|py)$/.test(path))continue;
    if(!validTreePath(path)||isSensitiveProjectPath(path)||path.split('/').some(part=>['.git','__proto__','node_modules'].includes(part))){
      if(path===entry)throw new Error('This file is outside the execution source policy.');
      continue;
    }
    total+=new TextEncoder().encode(text).length;
    if(total>sourceLimit||Object.keys(result).length>=40)throw new Error('Execution inputs exceed 40 files or 128 KiB. Choose fewer files.');
    result[path]=text;
  }
  return result;
}
export function compareOutput(actual:string,expected:string,mode:'exact'|'lines'|'whitespace'){
  const normalize=(value:string)=>mode==='exact'?value:mode==='lines'?value.replace(/\r\n?/g,'\n'):value.replace(/\r\n?/g,'\n').split('\n').map(line=>line.trimEnd()).join('\n').trimEnd();
  return normalize(actual)===normalize(expected);
}
export function sqlCsv(columns:string[],rows:string[][]){
  return [columns,...rows].map(row=>row.map(value=>'"'+(/^[\s\u0000-\u001f]*[=@+-]|^[\t\r\n]/.test(value)?"'":'')+value.replaceAll('"','""')+'"').join(',')).join('\r\n');
}

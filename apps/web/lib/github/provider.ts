import {createHash} from 'node:crypto';
import {PlatformError} from '@codesync/db';
import {isSensitiveProjectPath,validTreePath} from '@codesync/shared';
import {redact} from '../ai/redaction';
import type {GitHub} from './auth';

export const fileLimit=150;
export const bytesLimit=12*1024*1024;
export const entryLimit=3*1024*1024;
export type Entry={sha:string;mode:string};
export type Tree=Record<string,Entry>;
export const sha=(data:Buffer)=>createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
export const safeHash=(value:string)=>/^[0-9a-f]{40}$/.test(value);
export const safeBranch=(value:string)=>value.length<=120&&/^[a-zA-Z0-9_/-][a-zA-Z0-9_.\/-]*$/.test(value)&&!value.includes('..')&&!value.includes('//')&&!value.split('/').some(part=>!part||part.startsWith('.')||part.endsWith('.')||part.endsWith('.lock'))&&!value.startsWith('-');
export function repository(input:string){
  const raw=input.trim().replace(/\.git$/,'');
  const matched=/^(?:https:\/\/github\.com\/)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_.-]{1,100})\/?$/.exec(raw);
  if(!matched||matched[2]==='.'||matched[2]==='..')throw new PlatformError('Enter a GitHub repository URL or owner/name.',400);
  return {owner:matched[1],repo:matched[2]};
}
export function safePath(path:string){
  return validTreePath(path)&&!path.split('/').some(p=>/[<>:"|?*\x00-\x1f]/.test(p)||p.endsWith('.')||p.endsWith(' ')||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)||['.git','__proto__','constructor','prototype'].includes(p.toLowerCase()));
}
export function excludedPath(path:string){
  return (isSensitiveProjectPath(path)&&!/(?:^|\/)\.env\.(?:example|template|sample)$/i.test(path))||
    /(?:^|\/)(?:node_modules|\.next|coverage|dist|__pycache__|\.codex|\.agents|playwright-report)(?:\/|$)/i.test(path)||
    /(?:^|\/)(?:storage[-_.]?state|credentials|secrets)\.json$/i.test(path);
}
export const secretContent=(data:Buffer)=>redact(data.toString('utf8'))!==data.toString('utf8')||
  /(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(data.toString('utf8'));
export const sensitive=(path:string,data:Buffer)=>excludedPath(path)||/^(?:\.github\/workflows\/|\.github\/dependabot\.yml$)/i.test(path)||secretContent(data);
export function dimensions(tree:Tree){
  const cases=new Set<string>();
  for(const path of Object.keys(tree)){
    const lower=path.toLowerCase();
    if(!safePath(path)||cases.has(lower))throw new PlatformError('The source tree contains an unsafe or duplicate path.',409);
    if([...cases].some(prior=>prior.startsWith(lower+'/')||lower.startsWith(prior+'/')))throw new PlatformError('The source tree contains a file/folder collision.',409);
    cases.add(lower);
  }
}
export async function installationRepos(github:GitHub,id:number,page=1){
  return (await github.rest.apps.listInstallationReposForAuthenticatedUser({installation_id:id,per_page:30,page})).data.repositories;
}
export async function verifyRepository(github:GitHub,installation:number,slug:string,write=false){
  const params=repository(slug);
  const result=(await github.rest.repos.get(params)).data;
  const installs=(await github.rest.apps.listInstallationsForAuthenticatedUser({per_page:100})).data.installations;
  const active=installs.find(item=>item.id===installation&&!item.suspended_at);
  if(!active||write&&(active.permissions.contents!=='write'||!result.permissions?.push||result.archived))
    throw new PlatformError('GitHub installation permission is unavailable.',403);
  for(let page=1;page<=10;page++){
    const found=await installationRepos(github,installation,page);
    if(found.some(item=>item.id===result.id))return {data:result,params};
    if(found.length<30)break;
  }
  throw new PlatformError('This repository is outside the authorized installation or selection window.',403);
}
export async function revision(github:GitHub,repo:ReturnType<typeof repository>,reference:string){
  if(!safeBranch(reference)&&!safeHash(reference))throw new PlatformError('Invalid branch, tag or commit.',400);
  const data=(await github.rest.repos.getCommit({...repo,ref:reference})).data;
  if(!safeHash(data.sha)||!safeHash(data.commit.tree.sha))throw new PlatformError('GitHub returned an invalid revision.',409);
  return {head:data.sha,tree:data.commit.tree.sha};
}
export async function remoteTree(github:GitHub,repo:ReturnType<typeof repository>,root:string,strict=false){
  const result=(await github.rest.git.getTree({...repo,tree_sha:root,recursive:'true'})).data;
  if(result.truncated||result.tree.length>500)throw new PlatformError('Repository tree exceeds the inspection limit.',413);
  const entries:Tree=Object.create(null),excluded:string[]=[],sizes:Record<string,number>=Object.create(null);
  let size=0;
  for(const item of result.tree){
    if(!item.path||!safePath(item.path))throw new PlatformError('GitHub returned an unsafe repository path.',409);
    if(item.type==='tree')continue;
    if(!strict&&(excludedPath(item.path)||item.type!=='blob'||!['100644','100755'].includes(item.mode??''))){
      excluded.push(item.path);continue;
    }
    if(item.type!=='blob'||!['100644','100755'].includes(item.mode??'')||!item.sha||!safeHash(item.sha)||
      typeof item.size!=='number'||item.size>entryLimit)
      throw new PlatformError('Unsupported or oversized GitHub entry: '+item.path,413);
    if(Object.hasOwn(entries,item.path))throw new PlatformError('Duplicate GitHub tree path.',409);
    entries[item.path]={sha:item.sha,mode:item.mode!};sizes[item.path]=item.size;size+=item.size;
  }
  dimensions(entries);
  if(size>bytesLimit||Object.keys(entries).length>fileLimit)throw new PlatformError('Repository exceeds the import or synchronization limit.',413);
  return {entries,excluded,sizes,size};
}
export async function blob(github:GitHub,repo:ReturnType<typeof repository>,id:string){
  if(!safeHash(id))throw new PlatformError('Invalid GitHub object ID.',400);
  const value=(await github.rest.git.getBlob({...repo,file_sha:id})).data;
  if(value.encoding!=='base64'||value.size===null||value.size>entryLimit||value.content.length>entryLimit*2)throw new PlatformError('GitHub blob exceeds the size limit.',413);
  const bytes=Buffer.from(value.content,'base64');
  if(bytes.length!==value.size||sha(bytes)!==id)throw new PlatformError('GitHub blob integrity verification failed.',409);
  return bytes;
}
export function diff(base:Tree,next:Tree){
  return [...new Set([...Object.keys(base),...Object.keys(next)])].sort().flatMap(path=>{
    const before=base[path],after=next[path];
    return before?.sha===after?.sha&&before?.mode===after?.mode?[]:[{path,change:!before?'added':!after?'deleted':'modified',before,after}];
  });
}
export function threeWay(base:Tree,local:Tree,remote:Tree){
  const changed=new Set(diff(base,local).map(item=>item.path));
  const updates=diff(base,remote);
  const retainedLocalPaths=[...changed].filter(path=>local[path]&&!remote[path]);
  return updates.map(item=>{
    const incoming=item.path.toLowerCase();
    const collisionPaths=item.after?retainedLocalPaths.filter(path=>{
      const retained=path.toLowerCase();
      return path!==item.path&&(retained===incoming||retained.startsWith(incoming+'/')||incoming.startsWith(retained+'/'));
    }):[];
    const changedOnBothSides=changed.has(item.path)&&(local[item.path]?.sha!==item.after?.sha||local[item.path]?.mode!==item.after?.mode);
    return {...item,collisionPaths,conflict:changedOnBothSides||collisionPaths.length>0};
  });
}

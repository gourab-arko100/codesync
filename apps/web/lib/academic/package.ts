import {createHash} from 'node:crypto';
import {and,asc,eq,isNull} from 'drizzle-orm';
import JSZip from 'jszip';
import {academicProjects,academicReports,assets,documentation,files,folders,PlatformError,projectScope,snapshotEntries,snapshotEntryState,snapshotRow,type Transaction} from '@codesync/db';
import {validTreePath,isSensitiveProjectPath} from '@codesync/shared';
import {stateText} from '../collab-work/anchors';
import {redact} from '../ai/redaction';
import {openAsset,readBounded} from '../blob-assets';
import type {ReportData,SubmissionInput} from './contracts';

const limit=24*1024*1024;
const maxFile=3*1024*1024;
export const fingerprint=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
export function excludedPath(path:string){
  return path.split('/').some(part=>/^(?:node_modules|\.git|\.next|coverage|dist|build|__pycache__|\.cache|\.turbo|tmp|\.codex|\.agents)$/i.test(part)||/\.(log|tmp|tsbuildinfo)$/i.test(part))
    ||isSensitiveProjectPath(path)&&!/(?:^|\/)\.env\.(?:example|sample|template)$/i.test(path);
}
export type PackageValidation={errors:string[];warnings:string[];included:string[];excluded:string[];bytes:number;identity:string};
type Entry={path:string;bytes:Buffer};
type BlobReader=(url:string)=>Promise<ReadableStream<Uint8Array>>;
export async function assemblePackage(tx:Transaction,project:string,user:string,packageId:string,input:SubmissionInput,now=new Date(),getBlob:BlobReader=openAsset,signal=AbortSignal.timeout(35000)){
  const {project:info}=await projectScope(tx,project,user,'write');
  const [profile]=await tx.select().from(academicProjects).where(eq(academicProjects.project,project));
  const entries:Entry[]=[],dirs:string[]=[],seen=new Set<string>();
  const errors:string[]=[],warnings=['Only server-saved source is included. Synchronize each collaborator’s pending local changes before export. Secret detection is heuristic.'],excluded:string[]=[];
  let bytes=0;
  function reserve(path:string,folder=false){
    const key=path.toLowerCase();
    if(!validTreePath(path)||path.split('/').some(segment=>segment.endsWith('.')||segment.endsWith(' ')||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment))){
      errors.push('Unsafe archive path: '+path);return false;
    }
    if(seen.has(key)){errors.push('Duplicate archive path: '+path);return false;}
    if(!folder&&dirs.some(dir=>dir.toLowerCase().startsWith(key+'/'))){errors.push('Conflicting archive path: '+path);return false;}
    if(entries.some(entry=>key.startsWith(entry.path.toLowerCase()+'/')||(!folder&&entry.path.toLowerCase().startsWith(key+'/')))){errors.push('Conflicting archive path: '+path);return false;}
    seen.add(key);return true;
  }
  function add(path:string,buffer:Buffer,isText=false){
    if(!reserve(path))return;
    if(buffer.length>maxFile||bytes+buffer.length>limit){errors.push('Package size limit exceeded at '+path);return;}
    if(isText){
      const text=buffer.toString('utf8');
      if(redact(text)!==text){errors.push('Potential secret in '+path+'. Remove it or deselect the file.');return;}
      if(/\bTODO\b|\[Replace with|\[Describe|\[Add /i.test(text))warnings.push('Possible unfinished placeholder in '+path);
    }
    bytes+=buffer.length;entries.push({path,bytes:buffer});
  }
  async function content(path:string,state:Buffer|null,asset:string|null){
    signal.throwIfAborted();
    if(asset){
      const [binary]=await tx.select({size:assets.size,url:assets.url}).from(assets).where(and(eq(assets.project,project),eq(assets.id,asset)));
      if(!binary||binary.size>maxFile||bytes+binary.size>limit){errors.push('Unavailable or oversized binary: '+path);return;}
      try{
        const data=await readBounded(await getBlob(binary.url),binary.size);
        if(data.length!==binary.size)throw new Error('size');
        add(path,data);
      }catch{errors.push('Private binary unavailable: '+path);}
    }else add(path,Buffer.from(stateText(state)),true);
  }
  if(!info.name.trim())errors.push('Project title is missing.');
  if(input.requireAcademic&&(!profile?.profile.institution||!profile.profile.courseCode))errors.push('Institution and course code are required for this package.');
  const current=await tx.select({id:files.id,path:files.path,asset:files.asset}).from(files)
    .where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path)).limit(150);
  async function liveContent(path:string,row:(typeof current)[number]){
    const [stored]=row.asset?[]:await tx.select({state:files.state}).from(files).where(and(eq(files.id,row.id),eq(files.project,project),isNull(files.deletedAt)));
    if(!row.asset&&!stored){errors.push('Saved file unavailable: '+path);return;}
    await content(path,stored?.state??null,row.asset);
  }
  let snapshotName:string|null=null;
  if(input.source){
    if(input.snapshot){
      if(input.sourceFiles.length)errors.push('Choose a full saved snapshot or selected current file IDs.');
      const saved=await snapshotRow(tx,project,input.snapshot);
      snapshotName=saved.name;
      const originals=await tx.select().from(snapshotEntries).where(eq(snapshotEntries.snapshot,saved.id)).orderBy(asc(snapshotEntries.path));
      for(const row of originals){
        if(excludedPath(row.path)){excluded.push('source/'+row.path);continue;}
        if(row.kind==='folder'){if(reserve('source/'+row.path,true))dirs.push('source/'+row.path);continue;}
        let state:Buffer|null=null;
        try{if(!row.asset)state=await snapshotEntryState(tx,project,row);}catch{errors.push('Snapshot file unavailable: '+row.path);continue;}
        await content('source/'+row.path,state,row.asset);
      }
    }else{
      const chosen=new Set(input.sourceFiles);
      for(const id of chosen)if(!current.some(row=>row.id===id))errors.push('A selected source file is unavailable.');
      const active=current.filter(row=>!chosen.size||chosen.has(row.id));
      if(!chosen.size){
        const directories=await tx.select({path:folders.path}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt))).orderBy(asc(folders.path));
        for(const dir of directories)if(excludedPath(dir.path))excluded.push('source/'+dir.path);else if(reserve('source/'+dir.path,true))dirs.push('source/'+dir.path);
      }
      for(const row of active)if(excludedPath(row.path))excluded.push('source/'+row.path);else await liveContent('source/'+row.path,row);
    }
    if(!entries.some(entry=>entry.path.startsWith('source/')))errors.push('The source selection has no exportable files.');
  }
  if(!entries.some(entry=>/^source\/readme\.md$/i.test(entry.path))){
    if(input.requireReadme)errors.push('A root README.md is required.');
    else warnings.push('The selected sources have no root README.md.');
  }
  for(const id of [...new Set(input.docs)]){
    const [doc]=await tx.select().from(documentation).where(and(eq(documentation.project,project),eq(documentation.id,id)));
    const file=doc?current.find(row=>row.id===doc.file):undefined;
    if(!file||file.asset||excludedPath(file.path)){errors.push('A selected documentation entry is unavailable or excluded.');continue;}
    await liveContent('documentation/'+file.path,file);
  }
  for(const id of [...new Set(input.support)]){
    const file=current.find(row=>row.id===id);
    if(!file||excludedPath(file.path)){errors.push('A selected supporting file is unavailable or excluded.');continue;}
    await liveContent('supporting-files/'+file.path,file);
  }
  const reports=[];
  for(const id of [...new Set(input.reports)]){
    const [report]=await tx.select().from(academicReports).where(and(eq(academicReports.project,project),eq(academicReports.creator,user),eq(academicReports.id,id)));
    if(!report?.data){errors.push('A selected report is unavailable or has not been generated.');continue;}
    const data=report.data as ReportData;
    if(data.groups.some(group=>group.title==='Invited debugging sessions')){
      errors.push('Reports containing private debugging sessions cannot be packaged. Generate a version without Debugging.');continue;
    }
    const {pdfReport}=await import('./pdf');
    signal.throwIfAborted();
    add('reports/'+id+'.pdf',await pdfReport(data));
    reports.push({id,title:report.title,fingerprint:report.fingerprint});
  }
  if(!entries.length)errors.push('Select at least one exportable item.');
  const identity=fingerprint(JSON.stringify([dirs,entries.map(entry=>[entry.path,fingerprint(entry.bytes)]),profile?.profile??null]));
  const validation={identity,errors,warnings:[...new Set(warnings)].slice(0,180),included:[...dirs.map(dir=>dir+'/'),...entries.map(e=>e.path)],excluded,bytes};
  const manifest={
    schemaVersion:1,formatVersion:1,id:packageId,projectId:project,title:redact(info.name),creator:user,createdAt:now.toISOString(),
    source:input.source?input.snapshot?{kind:'snapshot',id:input.snapshot,name:redact(snapshotName??'')}:{kind:'saved-live-query'}:null,
    academic:profile?Object.fromEntries(Object.entries(profile.profile).map(([key,value])=>[key,redact(value)])):null,
    reports,documentation:entries.filter(entry=>entry.path.startsWith('documentation/')).map(entry=>entry.path),
    files:entries.map(entry=>({path:entry.path,bytes:entry.bytes.length,sha256:fingerprint(entry.bytes)})),emptyFolders:dirs,
    excluded,warnings:validation.warnings,
  };
  return {validation,manifest,entries,dirs};
}
export async function packageZip(plan:Awaited<ReturnType<typeof assemblePackage>>){
  if(plan.validation.errors.length)throw new PlatformError('Resolve blocking validation errors before generation.',409);
  const zip=new JSZip();
  const root=zip.folder('CodeSync-Submission')!;
  for(const dir of plan.dirs)root.folder(dir);
  for(const file of plan.entries)root.file(file.path,file.bytes,{date:new Date(plan.manifest.createdAt)});
  root.file('SUBMISSION-MANIFEST.json',JSON.stringify(plan.manifest,null,2));
  root.file('SUBMISSION-SUMMARY.md','# '+plan.manifest.title+'\n\nPrepared package. See the manifest for included files, integrity hashes and known exclusions.\n');
  return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:5}});
}

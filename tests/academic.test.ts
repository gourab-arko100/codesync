import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {drizzle} from 'drizzle-orm/pglite';
import {eq} from 'drizzle-orm';
import JSZip from 'jszip';
import {afterAll,beforeAll,expect,test,vi} from 'vitest';
import * as Y from 'yjs';
import * as schema from '@codesync/db/schema';
import {createSnapshot,type Transaction} from '@codesync/db';
import {changeDocumentation,changePackage,readDocumentation,readPackage,readReport,saveAcademicProfile,saveReport,shareReport} from '../apps/web/lib/academic/actions';
import {reportInput,sections,submissionInput} from '../apps/web/lib/academic/contracts';
import {assemblePackage,fingerprint,packageZip} from '../apps/web/lib/academic/package';
import {unicodeCMap} from '../apps/web/lib/academic/pdf-unicode';
import {pdfReport} from '../apps/web/lib/academic/pdf';
import {GET,POST} from '../apps/web/app/api/projects/[project]/academic/route';
import {csvReport,makeReport} from '../apps/web/lib/academic/report';

const fixture=vi.hoisted(()=>({actor:'academic-owner',db:()=>{throw new Error('Fixture unavailable');}} as {actor:string;db:()=>unknown}));
vi.mock('@codesync/db',async load=>({...await load<typeof import('@codesync/db')>(),database:()=>fixture.db()}));
vi.mock('../apps/web/lib/session',()=>({session:async()=>({id:fixture.actor})}));

const pg=new PGlite();
const db=drizzle(pg,{schema});
fixture.db=()=>db;
const owner='academic-owner',viewer='academic-viewer',other='academic-outsider';
const project=crypto.randomUUID(),foreign=crypto.randomUUID(),source=crypto.randomUUID(),secret=crypto.randomUUID(),packageId=crypto.randomUUID();
const now=new Date('2026-11-23T12:00:00Z');
const sourceText='export const state = 1;';
const input=reportInput.parse({title:'River monitoring system',kind:'custom',from:'2026-11-01',to:'2026-11-23',sections,identifiers:true,contents:true,
  technical:[{title:'Architecture',body:'The monitor records one reading per minute.\n\nবাংলা প্রকল্প প্রতিবেদন\n\nMixed বাংলা যুক্তাক্ষর report'}],notes:'Verify the recorded results before submission.'});
const tx=<T,>(work:(transaction:Transaction)=>Promise<T>)=>db.transaction(transaction=>work(transaction as unknown as Transaction));
function encode(text:string){
  const doc=new Y.Doc();
  doc.getText('content').insert(0,text);
  const value=Buffer.from(Y.encodeStateAsUpdate(doc));
  doc.destroy();
  return value;
}

beforeAll(async()=>{
  const directory=new URL('../packages/db/drizzle/',import.meta.url);
  for(const name of (await readdir(directory)).filter(item=>item.endsWith('.sql')).sort())await pg.exec(await readFile(new URL(name,directory),'utf8'));
  await db.insert(schema.users).values([{id:owner,name:'Morgan',username:'morgan'},{id:viewer,name:'Riley',username:'riley'},{id:other,name:'Other',username:'other'}]);
  await db.insert(schema.projects).values([{id:project,name:'River monitoring',description:'',createdAt:new Date('2026-11-03')},{id:foreign,name:'Other project',description:''}]);
  await db.insert(schema.members).values([{project,user:owner,role:'owner'},{project,user:viewer,role:'viewer'},{project:foreign,user:other,role:'owner'}]);
  await db.insert(schema.files).values([{id:source,project,path:'src/index.ts',state:encode(sourceText)},
    {project,path:'README.md',state:encode('# River monitor')},{id:secret,project,path:'.env.local',state:encode('example fixture')}]);
  await db.insert(schema.tasks).values([{project,title:'Calibrate sensor',status:'done',createdAt:now,completedAt:now},{project,title:'Outside period',createdAt:new Date('2026-10-12')}]);
  await db.insert(schema.editingSignals).values({project,actor:owner,file:source,path:'src/index.ts',hour:now});
  await db.insert(schema.manualContributions).values({project,author:owner,day:'2026-11-20',category:'Research',title:'Sampled the bank',description:'Measured three locations.'});
},20000);
afterAll(()=>pg.close());

test('report queries match dates, consent, project scope and immutable history',async()=>{
  fixture.actor=owner;
  expect(await saveAcademicProfile(project,{institution:'Example Polytechnic',courseCode:'ENG101'},false)).toHaveProperty('data',true);
  fixture.actor=viewer;
  expect(await saveAcademicProfile(project,{name:'Riley',studentId:'EX-393',department:'',role:'',responsibility:'Testing',institution:''},true,false)).toHaveProperty('data',true);
  const first=await tx(t=>makeReport(t,project,owner,input,now));
  expect(JSON.stringify(first)).not.toContain('EX-393');
  expect(JSON.stringify(first)).not.toContain('Outside period');
  expect(first.groups.find(group=>group.title==='Task completion')?.rows?.[0]).toContain('Calibrate sensor');
  expect(first.groups.find(group=>group.title==='Approximate editing signals')?.rows).toEqual([['Morgan','1','1']]);
  expect(first.groups.find(group=>group.title==='Self-reported contributions')?.rows?.[0]).toContain('Sampled the bank — Measured three locations.');
  await saveAcademicProfile(project,{name:'Riley',studentId:'EX-393',department:'',role:'',responsibility:'Testing',institution:''},true,true);
  const saved=await saveReport(project,input,true);
  expect(saved.error).toBeUndefined();
  const id=saved.data!;
  fixture.actor=owner;
  expect(await readReport(project,id)).toHaveProperty('error');
  expect(await readReport(foreign,id)).toHaveProperty('error');
  fixture.actor=viewer;
  expect(JSON.stringify((await readReport(project,id)).data?.data)).toContain('EX-393');
  await saveAcademicProfile(project,{name:'Riley',studentId:'EX-393',department:'',role:'',responsibility:'Testing',institution:''},true,false);
  expect(JSON.stringify((await readReport(project,id)).data?.data)).toContain('EX-393');
  const report={...first,groups:[{title:'CSV',rows:[['=1+1',' @example','"text"']]}]};
  expect(csvReport(report)).toContain('"\'=1+1","\' @example","""text"""');
});

test('documentation uses collaborative file state and project roles',async()=>{
  const command={type:'create',name:'System plan',category:'Architecture',template:'System design'} as const;
  fixture.actor=viewer;
  expect(await changeDocumentation(project,command)).toHaveProperty('error');
  fixture.actor=owner;
  const created=await changeDocumentation(project,command);
  expect(created.error).toBeUndefined();
  const doc=created.data!;
  await db.update(schema.files).set({state:encode('# Updated architecture')}).where(eq(schema.files.id,doc.file));
  fixture.actor=viewer;
  expect(JSON.stringify(await readDocumentation(project,doc.id))).toContain('# Updated architecture');
  fixture.actor=other;
  expect(await readDocumentation(project,doc.id)).toHaveProperty('error');
});

test('submission excludes sensitive paths, packages saved bytes and detects source changes',async()=>{
  const options=submissionInput.parse({title:'Monitoring package',requireReadme:true});
  const plan=await tx(t=>assemblePackage(t,project,owner,packageId,options,now));
  expect(plan.validation.errors).toEqual([]);
  expect(plan.validation.excluded).toContain('source/.env.local');
  const zipBytes=await packageZip(plan);
  const zip=await JSZip.loadAsync(zipBytes,{checkCRC32:true});
  expect(await zip.file('CodeSync-Submission/source/src/index.ts')?.async('string')).toBe(sourceText);
  expect(JSON.parse((await zip.file('CodeSync-Submission/SUBMISSION-MANIFEST.json')!.async('string'))).files)
    .toContainEqual({path:'source/src/index.ts',bytes:Buffer.byteLength(sourceText),sha256:fingerprint(sourceText)});
  await expect(tx(t=>assemblePackage(t,project,viewer,packageId,options,now))).rejects.toThrow();
  const snapshot=await tx(t=>createSnapshot(t,project,owner,'Baseline',''));
  await db.update(schema.files).set({state:encode('export const state = 2;')}).where(eq(schema.files.id,source));
  const changed=await tx(t=>assemblePackage(t,project,owner,packageId,options,now));
  expect(changed.validation.identity).not.toBe(plan.validation.identity);
  const historic=await tx(t=>assemblePackage(t,project,owner,packageId,{...options,snapshot:snapshot.id},now));
  expect(historic.entries.find(entry=>entry.path==='source/src/index.ts')?.bytes.toString()).toBe(sourceText);
  const sampleDir=process.env.CODESYNC_ACADEMIC_SAMPLE_DIR;
  if(sampleDir){await mkdir(sampleDir,{recursive:true});await writeFile(join(sampleDir,'sample-submission.zip'),zipBytes);}
});

test('PDF uses the requested page size and paginates tables',async()=>{
  const data=await tx(t=>makeReport(t,project,owner,input,now));
  const report=await pdfReport(data);
  expect(report.subarray(0,4).toString()).toBe('%PDF');
  const long=await pdfReport({...data,size:'LETTER',groups:[{title:'Long table',columns:['Index','Notes'],rows:Array.from({length:180},(_,i)=>[String(i),'Recorded measurement '+i])}]});
  expect((long.toString('latin1').match(/\/Type \/Page\b/g)??[]).length).toBeGreaterThan(4);
  const sampleDir=process.env.CODESYNC_ACADEMIC_SAMPLE_DIR;
  const bengali=await pdfReport({...data,cover:false,contents:false,title:'শিক্ষার্থীর প্রকল্প প্রতিবেদন',
    groups:[{title:'পরীক্ষা',columns:['নাম','ফলাফল'],rows:[['বাংলা যুক্তাক্ষর পরীক্ষা','সম্পন্ন']]}]});
  expect(bengali.toString('latin1')).toContain('/Subtype /Type3');
  expect(bengali.toString('latin1')).toContain('/ToUnicode');
  if(sampleDir){
    await mkdir(sampleDir,{recursive:true});
    const english=await pdfReport({...data,cover:false,contents:false,
      groups:[{title:'English',paragraphs:['English sample for independent extraction.']}]});
    await Promise.all([writeFile(join(sampleDir,'sample-academic-report.pdf'),report),
      writeFile(join(sampleDir,'sample-academic-bengali.pdf'),bengali),
      writeFile(join(sampleDir,'sample-academic-english.pdf'),english)]);
  }
});

test('submission draft, validation and download enforce ownership and resist stale state',async()=>{
  fixture.actor=owner;
  const options=submissionInput.parse({title:'Controlled export',sourceFiles:[source]});
  const saved=await changePackage(project,{type:'save',configuration:options});
  expect(saved.error).toBeUndefined();
  const id=saved.data!.id;
  const url='https://codesync.example/api/projects/'+project+'/academic';
  const params={params:Promise.resolve({project})};
  const generate=(origin='https://codesync.example')=>POST(new Request(url,{method:'POST',headers:{origin},body:JSON.stringify({id})}),params);
  expect((await generate('https://other.example')).status).toBe(403);
  expect((await generate()).status).toBe(409);
  const validated=await changePackage(project,{type:'validate',id});
  expect(validated.data?.validation?.errors).toEqual([]);
  fixture.actor=viewer;
  expect(await readPackage(project,id)).toHaveProperty('error');
  expect((await generate()).status).toBeGreaterThanOrEqual(400);
  fixture.actor=owner;
  await db.update(schema.files).set({state:encode('export const state = 3;')}).where(eq(schema.files.id,source));
  expect((await generate()).status).toBe(409);
  await changePackage(project,{type:'validate',id});
  const response=await generate();
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  const zip=await JSZip.loadAsync(await response.arrayBuffer(),{checkCRC32:true});
  expect(await zip.file('CodeSync-Submission/source/src/index.ts')?.async('string')).toBe('export const state = 3;');
  expect((await readPackage(project,id)).data?.status).toBe('generated');
  expect((await GET(new Request(url+'?format=zip&id='+id),params)).status).toBe(404);
});

test('report review decisions and joined debugging summaries preserve visibility',async()=>{
  const [review]=await db.insert(schema.codeReviews).values({project,author:owner,title:'Check sensor rounding',description:'Review calculation',status:'approved',revision:'observed-revision',updatedAt:now}).returning();
  await db.insert(schema.reviewAssignments).values({review:review.id,user:viewer});
  await db.insert(schema.reviewDecisions).values({review:review.id,actor:viewer,status:'approved',revision:review.revision,createdAt:now});
  const [debug]=await db.insert(schema.debugSessions).values({project,author:owner,title:'Sensor timeout',problem:'Sensor response is delayed',createdAt:now}).returning();
  await db.insert(schema.debugParticipants).values([{session:debug.id,user:owner,joined:true},{session:debug.id,user:viewer,joined:false}]);
  try{
    const reviewOnly=reportInput.parse({title:'Reviewer report',kind:'individual',sections:['Reviews','Debugging'],contributors:[viewer],from:'2026-11-01',to:'2026-11-23'});
    const reviewer=await tx(t=>makeReport(t,project,viewer,reviewOnly,now));
    expect(reviewer.groups.find(group=>group.title==='Code reviews')?.rows?.[0]?.[2]).toContain('approved');
    expect(JSON.stringify(reviewer)).not.toContain('Sensor timeout');
    const creator=await tx(t=>makeReport(t,project,owner,input,now));
    expect(creator.groups.find(group=>group.title==='Invited debugging sessions')?.rows?.[0]).toContain('Sensor timeout');
  }finally{
    await db.delete(schema.codeReviews).where(eq(schema.codeReviews.id,review.id));
    await db.delete(schema.debugSessions).where(eq(schema.debugSessions.id,debug.id));
  }
});


test('report grants are recipient-bound, revocable and exclude sensitive sections',async()=>{
  fixture.actor=owner;
  const config={...input,identifiers:false,sections:['Tasks'],notes:'',technical:[],docs:[]};
  const created=await saveReport(project,config,true);
  const report=created.data!;
  expect(report).toBeDefined();
  const request=new Request('https://codesync.example/api/projects/'+project+'/academic?id='+report+'&format=json');
  const params={params:Promise.resolve({project})};
  fixture.actor=viewer;
  expect((await GET(request,params)).status).toBe(404);
  expect(await shareReport(project,report,other)).toHaveProperty('error');
  fixture.actor=owner;
  expect(await shareReport(project,report,other)).toHaveProperty('error');
  const sensitive=await saveReport(project,input,true);
  expect(await shareReport(project,sensitive.data!,viewer)).toHaveProperty('error');
  expect((await shareReport(project,report,viewer)).data).toBe(true);
  fixture.actor=viewer;
  expect((await GET(request,params)).status).toBe(200);
  fixture.actor=owner;
  await db.update(schema.projects).set({archivedAt:new Date()}).where(eq(schema.projects.id,project));
  try{expect((await shareReport(project,report,viewer,true)).data).toBe(true);}
  finally{await db.update(schema.projects).set({archivedAt:null}).where(eq(schema.projects.id,project));}
  fixture.actor=viewer;
  expect((await GET(request,params)).status).toBe(404);
});

test('reports remain scoped after membership revocation',async()=>{
  fixture.actor=viewer;
  const saved=await saveReport(project,input,true);
  const id=saved.data!;
  const path='https://codesync.example/api/projects/'+project+'/academic?format=csv&id='+id;
  const params={params:Promise.resolve({project})};
  expect((await GET(new Request(path),params)).status).toBe(200);
  await db.delete(schema.members).where(eq(schema.members.user,viewer));
  expect((await GET(new Request(path),params)).status).toBeGreaterThanOrEqual(400);
});

test('package validation blocks unavailable binaries, cross-project assets and unsafe paths',async()=>{
  const [binary]=await db.insert(schema.assets).values({project,url:'https://assets.example/missing.png',mime:'image/png',size:3}).returning();
  const [unrelated]=await db.insert(schema.assets).values({project:foreign,url:'https://assets.example/private.png',mime:'image/png',size:3}).returning();
  const selected=await db.insert(schema.files).values([
    {project,path:'image.png',asset:binary.id},{project,path:'foreign.png',asset:unrelated.id},
    {project,path:'../unsafe.md',state:encode('unsafe')},{project,path:'CON.md',state:encode('reserved')},
  ]).returning({id:schema.files.id});
  try{
    const options=submissionInput.parse({title:'Invalid package',sourceFiles:[...selected.map(file=>file.id),crypto.randomUUID()]});
    const reader=vi.fn(async()=>{throw new Error('fixture missing');});
    const plan=await tx(t=>assemblePackage(t,project,owner,packageId,options,now,reader));
    expect(plan.validation.errors).toEqual(expect.arrayContaining([
      'A selected source file is unavailable.','Private binary unavailable: source/image.png',
      'Unavailable or oversized binary: source/foreign.png','Unsafe archive path: source/../unsafe.md','Unsafe archive path: source/CON.md',
    ]));
    expect(reader).toHaveBeenCalledExactlyOnceWith(binary.url);
    await expect(packageZip(plan)).rejects.toThrow('blocking validation errors');
  }finally{
    for(const file of selected)await db.delete(schema.files).where(eq(schema.files.id,file.id));
  }
});

test('disabled users and quarantined projects cannot access retained report exports',async()=>{
  fixture.actor=owner;
  const saved=await saveReport(project,input,true);
  expect(saved.error).toBeUndefined();
  const request=new Request('https://codesync.example/api/projects/'+project+'/academic?format=json&id='+saved.data);
  const params={params:Promise.resolve({project})};
  expect((await GET(request,params)).status).toBe(200);
  await db.update(schema.users).set({disabledAt:now}).where(eq(schema.users.id,owner));
  try{expect((await GET(request,params)).status).toBeGreaterThanOrEqual(400);}
  finally{await db.update(schema.users).set({disabledAt:null}).where(eq(schema.users.id,owner));}
  await db.update(schema.projects).set({quarantinedAt:now}).where(eq(schema.projects.id,project));
  try{expect((await GET(request,params)).status).toBeGreaterThanOrEqual(400);}
  finally{await db.update(schema.projects).set({quarantinedAt:null}).where(eq(schema.projects.id,project));}
});

 test('Bengali CMap emits contiguous compound Unicode destinations',()=>{
  expect(unicodeCMap([[0x0995,0x09cd,0x09b7],[0x1f600]])).toContain('<0000> <099509cd09b7>');
  expect(unicodeCMap([[0x1f600]])).toContain('<0000> <d83dde00>');
 });

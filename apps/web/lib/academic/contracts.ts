import {z} from 'zod';
export const reportKinds=['team','individual','progress','tasks','reviews','debugging','activity','technical','custom'] as const;
export const sections=['Team','Tasks','Editing','Contributions','Reviews','Debugging','Milestones','Activity','Documentation'] as const;
export const categories=['Overview','Problem statement','Objectives','Requirements','Architecture','Technology stack','Installation','User guide','API','Database','Implementation','Testing','Security','Limitations','Future improvements','References'] as const;
const uuid=z.uuid();
export const projectProfile=z.object(Object.fromEntries(['institution','department','courseCode','courseTitle','semester','year','section','title','description','objectives','supervisor','team','deadline','type'].map(key=>[key,z.string().trim().max(key==='description'||key==='objectives'?1500:160).optional()])));
export const memberProfile=z.object({name:z.string().trim().max(100),studentId:z.string().trim().max(80),department:z.string().trim().max(100),role:z.string().trim().max(100),responsibility:z.string().trim().max(200),institution:z.string().trim().max(100)});
export const reportInput=z.object({
  title:z.string().trim().min(1).max(140),kind:z.enum(reportKinds),from:z.iso.date().optional(),to:z.iso.date().optional(),contributors:z.array(z.string().min(1).max(128)).max(20).default([]),
  sections:z.array(z.enum(sections)).max(9),cover:z.boolean().default(true),contents:z.boolean().default(false),charts:z.boolean().default(true),
  identifiers:z.boolean().default(false),size:z.enum(['A4','LETTER']).default('A4'),theme:z.enum(['ink','blue']).default('blue'),
  status:z.enum(['todo','doing','review','done']).optional(),priority:z.enum(['Low','Medium','High','Urgent']).optional(),
  notes:z.string().max(3000).default(''),technical:z.array(z.object({title:z.string().trim().min(1).max(100),body:z.string().max(6000),origin:z.enum(['User-written','Reviewed AI draft']).default('User-written')})).max(18).default([]),
  docs:z.array(uuid).max(12).default([]),
}).refine(r=>!r.from||!r.to||r.from<=r.to,'Start date must precede end date.').refine(r=>r.kind!=='individual'||r.contributors.length===1,'Choose exactly one contributor.');
export const submissionInput=z.object({title:z.string().trim().min(1).max(120),snapshot:uuid.optional(),source:z.boolean().default(true),sourceFiles:z.array(uuid).max(150).default([]),docs:z.array(uuid).max(16).default([]),
  reports:z.array(uuid).max(10).default([]),support:z.array(uuid).max(12).default([]),requireAcademic:z.boolean().default(false),requireReadme:z.boolean().default(false),retain:z.boolean().default(false)});
export type ReportInput=z.infer<typeof reportInput>;
export type SubmissionInput=z.infer<typeof submissionInput>;
export type ReportData={version:1;title:string;kind:string;project:string;generated:string;period:string;size:'A4'|'LETTER';theme:'ink'|'blue';cover:boolean;contents:boolean;
  groups:{title:string;note?:string;columns?:string[];rows?:string[][];paragraphs?:string[];bars?:{label:string;value:number}[]}[]};

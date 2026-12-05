'use server';

import {and,asc,count,desc,eq,gt,isNull,sql} from 'drizzle-orm';
import {z} from 'zod';
import * as Y from 'yjs';
import {academicMembers,academicProjects,academicReportGrants,academicReports,activity,database,documentation,files,PlatformError,projectScope,projectSnapshots,submissions,
  type Transaction} from '@codesync/db';
import {isSensitiveProjectPath,validTreePath} from '@codesync/shared';
import {session} from '../session';
import {ensureParents,treeState} from '../project-tree';
import {stateText} from '../collab-work/anchors';
import {redact} from '../ai/redaction';
import {categories,memberProfile,projectProfile,reportInput,submissionInput} from './contracts';
import {activeGrant,changeReportGrant} from './sharing';
import {makeReport} from './report';
import {assemblePackage,fingerprint} from './package';
import {templates,templateNames} from './templates';

const id=z.uuid();
async function request<T>(project:string,work:(tx:Transaction,user:string,p:string)=>Promise<T>){
  const actor=await session();
  if(!actor)return {error:'Account unavailable.'} as const;
  try{const p=id.parse(project);return {data:await database().transaction(tx=>work(tx,actor.id,p))} as const;}
  catch(error){
    if(error instanceof Error&&'status' in error&&typeof error.status==='number')return {error:error.message} as const;
    if(error instanceof z.ZodError)return {error:error.issues[0]?.message??'Check the supplied fields.'} as const;
    console.error('Academic operation failed',error instanceof Error?error.name:'Unknown');
    return {error:'The academic operation could not be completed.'} as const;
  }
}
export async function academicHome(project:string,page=1){
  return request(project,async(tx,user,p)=>{
    const scope=await projectScope(tx,p,user,'read');
    const offset=(z.number().int().min(1).max(40).parse(page)-1)*15;
    const [profile,personal,team,docs,snapshots,reports,packages,source,shared,outgoing]=await Promise.all([
      tx.select().from(academicProjects).where(eq(academicProjects.project,p)),
      tx.select().from(academicMembers).where(and(eq(academicMembers.project,p),eq(academicMembers.user,user))),
      tx.execute<{id:string;name:string}>(sql`select u.id,u.name from members m join users u on u.id=m."user" where m.project=${p} and u.disabled_at is null order by u.name`).then(r=>r.rows),
      tx.select({id:documentation.id,file:files.id,path:files.path,category:documentation.category,position:documentation.position}).from(documentation)
        .innerJoin(files,and(eq(files.id,documentation.file),eq(files.project,p),isNull(files.deletedAt))).where(eq(documentation.project,p)).orderBy(asc(documentation.position),asc(files.path)).limit(100),
      tx.select({id:projectSnapshots.id,name:projectSnapshots.name}).from(projectSnapshots).where(eq(projectSnapshots.project,p)).orderBy(desc(projectSnapshots.createdAt)).limit(30),
      tx.select({id:academicReports.id,title:academicReports.title,kind:academicReports.kind,generatedAt:academicReports.generatedAt,createdAt:academicReports.createdAt})
        .from(academicReports).where(and(eq(academicReports.project,p),eq(academicReports.creator,user))).orderBy(desc(academicReports.createdAt),desc(academicReports.id)).offset(offset).limit(16),
      tx.select({id:submissions.id,title:submissions.title,status:submissions.status,asset:submissions.asset,createdAt:submissions.createdAt})
        .from(submissions).where(and(eq(submissions.project,p),eq(submissions.creator,user))).orderBy(desc(submissions.createdAt),desc(submissions.id)).offset(offset).limit(16),
      tx.select({id:files.id,path:files.path}).from(files).where(and(eq(files.project,p),isNull(files.deletedAt))).orderBy(asc(files.path)).limit(150),
      tx.select({id:academicReports.id,title:academicReports.title}).from(academicReports).where(and(eq(academicReports.project,p),activeGrant(p,user))).orderBy(desc(academicReports.createdAt)).limit(30),
      tx.select({report:academicReportGrants.report,recipient:academicReportGrants.recipient,expires:academicReportGrants.expires}).from(academicReportGrants)
        .innerJoin(academicReports,and(eq(academicReports.id,academicReportGrants.report),eq(academicReports.creator,user)))
        .where(and(eq(academicReportGrants.project,p),gt(academicReportGrants.expires,new Date()))).limit(300),
    ]);
    return {shared,outgoing,canRevoke:scope.role==='owner',profile:profile[0]?.profile??{},personal:personal[0],name:scope.project.name,owner:scope.role==='owner'&&!scope.project.archivedAt,
      writable:scope.role!=='viewer'&&!scope.project.archivedAt,active:!scope.project.archivedAt,team,docs,snapshots,reports:reports.slice(0,15),packages:packages.slice(0,15),more:reports.length>15||packages.length>15,source};
  });
}
export async function saveAcademicProfile(project:string,input:unknown,personal:boolean,consent=false){
  return request(project,async(tx,user,p)=>{
    const scope=await projectScope(tx,p,user,personal?'read':'owner');
    if(scope.project.archivedAt)throw new PlatformError('Archived projects are read-only.',409);
    const profile=Object.fromEntries(Object.entries(personal?memberProfile.parse(input):projectProfile.parse(input)).filter(([,value])=>typeof value==='string'&&value).map(([key,value])=>[key,redact(String(value))]));
    if(personal)await tx.insert(academicMembers).values({project:p,user,profile,shareId:consent})
      .onConflictDoUpdate({target:[academicMembers.project,academicMembers.user],set:{profile,shareId:consent}});
    else await tx.insert(academicProjects).values({project:p,profile}).onConflictDoUpdate({target:academicProjects.project,set:{profile}});
    return true;
  });
}
export async function previewReport(project:string,input:unknown){
  return request(project,(tx,user,p)=>makeReport(tx,p,user,reportInput.parse(input)));
}
export async function saveReport(project:string,input:unknown,generate:boolean){
  return request(project,async(tx,user,p)=>{
    const scope=await projectScope(tx,p,user,'read');
    if(scope.project.archivedAt)throw new PlatformError('Archived projects are read-only.',409);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${p+user},7231))`);
    const [quota]=await tx.select({total:count()}).from(academicReports).where(and(eq(academicReports.project,p),eq(academicReports.creator,user)));
    if(quota.total>=30)throw new PlatformError('Remove an old report before saving another.',413);
    const configuration=reportInput.parse(input);
    const generatedAt=generate?new Date():undefined;
    const data=generate?await makeReport(tx,p,user,configuration,generatedAt):undefined;
    const [row]=await tx.insert(academicReports).values({project:p,creator:user,title:redact(configuration.title),kind:configuration.kind,configuration,data,
      fingerprint:data?fingerprint(JSON.stringify(data)):undefined,generatedAt}).returning({id:academicReports.id});
    return row.id;
  });
}
export async function readReport(project:string,value:string,remove=false){
  return request(project,async(tx,user,p)=>{
    const scope=await projectScope(tx,p,user,'read');
    const where=and(eq(academicReports.project,p),eq(academicReports.creator,user),eq(academicReports.id,id.parse(value)));
    const [row]=await tx.select().from(academicReports).where(where);
    if(!row)throw new PlatformError('Report unavailable.',404);
    if(remove){if(scope.project.archivedAt)throw new PlatformError('Archived projects are read-only.',409);await tx.delete(academicReports).where(where);}
    return row;
  });
}

const docCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('create'),name:z.string().trim().min(1).max(80),category:z.enum(categories),template:z.enum(templateNames)}),
  z.object({type:z.literal('organize'),id,category:z.enum(categories),position:z.number().int().min(0).max(100)}),
  z.object({type:z.literal('remove'),id}),
]);
export async function changeDocumentation(project:string,input:unknown){
  return request(project,async(tx,user,p)=>{
    await projectScope(tx,p,user,'write');
    const op=docCommand.parse(input);
    if(op.type==='create'){
      const path='docs/'+op.name.replace(/\.md$/i,'')+'.md';
      if(!validTreePath(path)||op.name.includes('/')||isSensitiveProjectPath(path))throw new PlatformError('Choose a valid documentation filename.');
      const tree=await treeState(tx,p);
      if(tree.documents.length>=150||tree.directories.length>=350&&!tree.directories.some(row=>row.path==='docs'))throw new PlatformError('Project file or folder limit reached.',413);
      if(tree.entries.some(entry=>entry.path===path||entry.path.startsWith(path+'/')||entry.kind==='file'&&path.startsWith(entry.path+'/')))throw new PlatformError('Documentation path exists.',409);
      const doc=new Y.Doc();
      try{
        doc.getText('content').insert(0,templates[op.template](op.name));
        await ensureParents(tx,p,[path]);
        const [file]=await tx.insert(files).values({project:p,path,state:Buffer.from(Y.encodeStateAsUpdate(doc))}).returning({id:files.id});
        const [entry]=await tx.insert(documentation).values({project:p,file:file.id,category:op.category,position:tree.documents.length}).returning({id:documentation.id});
        await tx.insert(activity).values({project:p,actor:user,kind:'documentation.create',subject:path,file:file.id});
        return {id:entry.id,file:file.id};
      }finally{doc.destroy();}
    }
    const [row]=await tx.select({id:documentation.id,file:documentation.file,path:files.path}).from(documentation)
      .innerJoin(files,and(eq(files.id,documentation.file),eq(files.project,p),isNull(files.deletedAt))).where(and(eq(documentation.project,p),eq(documentation.id,op.id)));
    if(!row)throw new PlatformError('Documentation unavailable.',404);
    if(op.type==='remove')await tx.delete(documentation).where(eq(documentation.id,row.id));
    else {
      await tx.update(documentation).set({category:op.category,position:op.position}).where(eq(documentation.id,row.id));
      await tx.insert(activity).values({project:p,actor:user,kind:'documentation.organize',subject:row.path,file:row.file});
    }
    return row;
  });
}
export async function readDocumentation(project:string,value:string){
  return request(project,async(tx,user,p)=>{
    await projectScope(tx,p,user,'read');
    const [row]=await tx.select({path:files.path,file:files.id,state:files.state,category:documentation.category,position:documentation.position}).from(documentation)
      .innerJoin(files,and(eq(files.id,documentation.file),eq(files.project,p),isNull(files.deletedAt))).where(and(eq(documentation.project,p),eq(documentation.id,id.parse(value))));
    if(!row)throw new PlatformError('Documentation unavailable.',404);
    return {path:row.path,file:row.file,category:row.category,position:row.position,text:stateText(row.state)};
  });
}

const packageCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('save'),configuration:submissionInput}),
  z.object({type:z.literal('update'),id,configuration:submissionInput}),
  z.object({type:z.literal('validate'),id}),
  z.object({type:z.literal('archive'),id}),
  z.object({type:z.literal('delete'),id}),
]);
export async function changePackage(project:string,input:unknown){
  return request(project,async(tx,user,p)=>{
    await projectScope(tx,p,user,'write');
    const command=packageCommand.parse(input);
    if(command.type==='save'){
      const [quota]=await tx.select({total:count()}).from(submissions).where(and(eq(submissions.project,p),eq(submissions.creator,user)));
      if(quota.total>=25)throw new PlatformError('Remove a prior package record before creating another.',413);
      const [row]=await tx.insert(submissions).values({project:p,creator:user,title:redact(command.configuration.title),configuration:command.configuration}).returning({id:submissions.id});
      return {id:row.id};
    }
    const match=and(eq(submissions.id,command.id),eq(submissions.project,p),eq(submissions.creator,user));
    const [row]=await tx.select().from(submissions).where(match);
    if(!row)throw new PlatformError('Package unavailable.',404);
    if(command.type==='delete')await tx.delete(submissions).where(match);
    else if(command.type==='archive')await tx.update(submissions).set({status:'archived',updatedAt:new Date()}).where(match);
    else if(command.type==='update'){
      if(row.status==='generated'||row.status==='archived')throw new PlatformError('Duplicate the generated or archived configuration to revise it.',409);
      await tx.update(submissions).set({title:redact(command.configuration.title),configuration:command.configuration,status:'draft',validation:null,updatedAt:new Date()}).where(match);
    }else{
      if(row.status==='generated'||row.status==='archived')throw new PlatformError('Duplicate this configuration to validate again.',409);
      const plan=await assemblePackage(tx,p,user,row.id,submissionInput.parse(row.configuration));
      await tx.update(submissions).set({validation:plan.validation,status:plan.validation.errors.length?'draft':'prepared',updatedAt:new Date()}).where(match);
      return {id:row.id,validation:plan.validation};
    }
    return {id:row.id};
  });
}
export async function readPackage(project:string,value:string){
  return request(project,async(tx,user,p)=>{
    await projectScope(tx,p,user,'read');
    const [row]=await tx.select().from(submissions).where(and(eq(submissions.id,id.parse(value)),eq(submissions.project,p),eq(submissions.creator,user)));
    if(!row)throw new PlatformError('Package unavailable.',404);
    return row;
  });
}

export async function shareReport(project:string,report:string,recipient:string,revoke=false){
 return request(project,async(tx,user,p)=>{await changeReportGrant(tx,p,user,id.parse(report),z.string().min(1).max(128).parse(recipient),revoke===true);return true;});
}

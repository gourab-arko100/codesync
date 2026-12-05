'use server';

import {and,asc,desc,eq,getTableColumns,gte,lt,isNull,sql} from 'drizzle-orm';
import {z} from 'zod';
import * as Y from 'yjs';
import {
  activity, changeTask, database, debugParticipants, debugSessions, editingSignals, files, folders, manualContributions, members, projectPreferences,
  projectScope, ProjectFeatureError, projectSnapshots, removeSnapshot, restoreSnapshot, createSnapshot,
  snapshotContents, snapshotEntries, snapshotEntryState, snapshotRow, taskActivity, taskAssignments, taskAttachments,
  taskComments, taskDependencies, taskFiles, taskItems, taskRow, tasks, users, type Transaction,
} from '@codesync/db';
import {canWrite,contributionFields,filePath,id,taskCommand,taskViews,title,userKey} from '@codesync/shared';
import {session} from './session';
import {cleanupUncommitted,openAsset,readBounded} from './blob-assets';

const historyCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('create'),name:title,description:z.string().trim().max(500)}),
  z.object({type:z.literal('delete'),snapshot:id}),
  z.object({type:z.literal('restore'),snapshot:id,entry:id.optional(),path:filePath.optional(),replace:z.boolean().optional()}),
]);
const contributionCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('save'),record:id.optional(),fields:contributionFields}),
  z.object({type:z.literal('delete'),record:id}),
]);
const filter=z.object({actor:userKey.optional(),from:z.iso.date().optional(),until:z.iso.date().optional(),page:z.number().int().min(1).max(100).default(1)});

async function scoped<T>(value:string,work:(tx:Transaction,project:string,user:string)=>Promise<T>){
  const user=await session();
  const project=id.safeParse(value);
  if(!user||!project.success)return {error:'Project unavailable.'} as const;
  try {
    const data=await database().transaction(tx=>work(tx,project.data,user.id));
    return {data} as const;
  } catch(error){
    if(error instanceof ProjectFeatureError)return {error:error.message} as const;
    if(error instanceof z.ZodError)return {error:error.issues[0]?.message??'Invalid request.'} as const;
    console.error('Project management request failed',error instanceof Error?error.name:'Unknown error');
    return {error:'The project request could not be completed.'} as const;
  }
}

export async function loadWork(project:string){
  return scoped(project,async(tx,project,user)=>{
    const scope=await projectScope(tx,project,user,'read');
    const [rows,team,documents,assignments,preferences,items,dependencies]=await Promise.all([
      tx.select().from(tasks).where(eq(tasks.project,project)).orderBy(asc(tasks.position),asc(tasks.id)),
      tx.select({id:users.id,name:users.name,role:members.role}).from(members).innerJoin(users,eq(users.id,members.user)).where(eq(members.project,project)).orderBy(asc(users.name)),
      tx.select({id:files.id,path:files.path}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path)),
      tx.select({task:taskAssignments.task,user:taskAssignments.user}).from(taskAssignments).innerJoin(tasks,eq(tasks.id,taskAssignments.task)).where(eq(tasks.project,project)),
      tx.select({view:projectPreferences.taskView}).from(projectPreferences).where(and(eq(projectPreferences.project,project),eq(projectPreferences.user,user))),
      tx.select({task:taskItems.task,checked:taskItems.checked}).from(taskItems).innerJoin(tasks,eq(tasks.id,taskItems.task)).where(eq(tasks.project,project)),
      tx.select({task:taskDependencies.task,prerequisite:taskDependencies.prerequisite}).from(taskDependencies).innerJoin(tasks,eq(tasks.id,taskDependencies.task)).where(eq(tasks.project,project)),
    ]);
    const byId=new Map(rows.map(row=>[row.id,row]));
    return {rows:rows.map(row=>{
      const checklist=items.filter(item=>item.task===row.id);
      const blocked=dependencies.some(link=>{const prerequisite=byId.get(link.prerequisite);return link.task===row.id&&(!prerequisite||prerequisite.status!=='done'||prerequisite.deletedAt);});
      return {...row,blocked,assignees:assignments.filter(link=>link.task===row.id).map(link=>link.user),itemCount:checklist.length,checkedCount:checklist.filter(item=>item.checked).length};
    }),team,documents,user,view:z.enum(taskViews).catch('Kanban').parse(preferences[0]?.view),editable:canWrite(scope.role)&&!scope.project.archivedAt};
  });
}

export async function loadTask(project:string,value:string){
  return scoped(project,async(tx,project,user)=>{
    const scope=await projectScope(tx,project,user,'read');
    const task=id.parse(value);
    await taskRow(tx,project,task);
    const [items,comments,dependencies,links,attachments,events,relatedReviews]=await Promise.all([
      tx.select().from(taskItems).where(eq(taskItems.task,task)).orderBy(asc(taskItems.createdAt),asc(taskItems.id)),
      tx.select({id:taskComments.id,name:users.name,body:taskComments.body,at:taskComments.createdAt}).from(taskComments).innerJoin(users,eq(users.id,taskComments.author)).where(eq(taskComments.task,task)).orderBy(desc(taskComments.createdAt)).limit(100),
      tx.select({id:tasks.id,title:tasks.title,status:tasks.status,deleted:tasks.deletedAt}).from(taskDependencies).innerJoin(tasks,and(eq(tasks.id,taskDependencies.prerequisite),eq(tasks.project,project))).where(eq(taskDependencies.task,task)),
      tx.select().from(taskFiles).where(eq(taskFiles.task,task)),
      tx.select({id:taskAttachments.id,name:taskAttachments.name}).from(taskAttachments).where(eq(taskAttachments.task,task)),
      taskActivity(tx,project,task),
      tx.execute<{id:string;title:string;thread:string|null}>(sql`select r.id,r.title,t.id thread from code_reviews r left join review_threads t on t.review=r.id and t.task=${task} where r.project=${project} and (r.task=${task} or t.id is not null) and (r.status<>'draft' or r.author=${user} or ${scope.role}='owner') order by r.updated_at desc limit 50`).then(value=>value.rows),
    ]);
    return {items,comments,dependencies,links,attachments,events,relatedReviews};
  });
}
export async function updateTask(project:string,command:unknown){
  return scoped(project,(tx,project,user)=>changeTask(tx,project,user,taskCommand.parse(command)));
}
export async function saveTaskView(project:string,value:string){
  return scoped(project,async(tx,project,user)=>{
    await projectScope(tx,project,user,'read');
    const taskView=z.enum(taskViews).parse(value);
    await tx.insert(projectPreferences).values({project,user,taskView})
      .onConflictDoUpdate({target:[projectPreferences.project,projectPreferences.user],set:{taskView}});
    return taskView;
  });
}

export async function loadHistory(project:string,selection?:{snapshot:string},activeFile?:string){
  return scoped(project,async(tx,project,user)=>{
    const scope=await projectScope(tx,project,user,'read');
    const snapshots=await tx.select({...getTableColumns(projectSnapshots),creatorName:users.name}).from(projectSnapshots).innerJoin(users,eq(users.id,projectSnapshots.creator)).where(eq(projectSnapshots.project,project)).orderBy(desc(projectSnapshots.createdAt));
    const documents=await tx.select({id:files.id,path:files.path,lineage:files.lineage}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path));
    const current=documents.find(item=>item.id===activeFile);
    const selected=selection?await snapshotRow(tx,project,id.parse(selection.snapshot)):undefined;
    const entries=selected?await tx.select().from(snapshotEntries).where(and(eq(snapshotEntries.snapshot,selected.id),current?eq(snapshotEntries.original,current.lineage??current.id):undefined)).orderBy(asc(snapshotEntries.path)):[];
    return {snapshots,documents,entries,editable:canWrite(scope.role)&&!scope.project.archivedAt,owner:scope.role==='owner'&&!scope.project.archivedAt};
  });
}

export async function snapshotText(project:string,selection:unknown){
  return scoped(project,async(tx,project,user)=>{
    await projectScope(tx,project,user,'read');
    const selected=z.union([z.object({current:id}),z.object({snapshot:id,entry:id})]).parse(selection);
    let data:Buffer|null,path:string,binary:boolean;
    if('current' in selected){
      const [row]=await tx.select().from(files).where(and(eq(files.id,selected.current),eq(files.project,project),isNull(files.deletedAt)));
      if(!row)throw new ProjectFeatureError('File unavailable.',404);
      ({state:data,path}=row);binary=Boolean(row.asset);
    }else{
      await snapshotRow(tx,project,selected.snapshot);
      const [row]=await tx.select().from(snapshotEntries).where(and(eq(snapshotEntries.snapshot,selected.snapshot),eq(snapshotEntries.id,selected.entry),eq(snapshotEntries.kind,'file')));
      if(!row)throw new ProjectFeatureError('Version unavailable.',404);
      ({path}=row);binary=Boolean(row.asset);data=await snapshotEntryState(tx,project,row);
    }
    if(binary)return {path,binary,text:''};
    const doc=new Y.Doc();
    try {
      if(data)Y.applyUpdate(doc,new Uint8Array(data));
      return {path,binary,text:doc.getText('content').toString()};
    }finally{doc.destroy();}
  });
}

export async function updateHistory(project:string,command:unknown){
  const retired:string[]=[];
  const result=await scoped(project,async(tx,project,user)=>{
    const op=historyCommand.parse(command);
    if(op.type==='create')return (await createSnapshot(tx,project,user,op.name,op.description,retired)).id;
    if(op.type==='delete'){await removeSnapshot(tx,project,user,op.snapshot,retired);return op.snapshot;}
    await restoreSnapshot(tx,project,user,op,async(url,size)=>{
      try{
        const bytes=await readBounded(await openAsset(url),size);
        if(bytes.byteLength!==size)throw new Error('Size mismatch');
      }catch{throw new ProjectFeatureError('A historical binary is unavailable. No files were restored.',409);}
    },retired);
    return op.snapshot;
  });
  if(result.data&&retired.length)await cleanupUncommitted(retired);
  return result;
}

export async function loadContributions(project:string,selection:unknown){
  return scoped(project,async(tx,project,user)=>{
    const scope=await projectScope(tx,project,user,'read');
    const {actor,from,until,page}=filter.parse(selection);
    const pageSize=100;
    const offset=(page-1)*pageSize;
    if(from&&until&&from>until)throw new ProjectFeatureError('End date must be on or after the start date.');
    const start=from?new Date(from+'T00:00:00Z'):undefined;
    const end=until?new Date(new Date(until+'T00:00:00Z').getTime()+86400000):undefined;
    const [manual,events,editing,team,taskOptions,documents,debugMembership,assigned]=await Promise.all([
      tx.select({row:manualContributions,name:users.name}).from(manualContributions).innerJoin(users,eq(users.id,manualContributions.author)).where(and(eq(manualContributions.project,project),actor?eq(manualContributions.author,actor):undefined,from?gte(manualContributions.day,from):undefined,end?lt(manualContributions.day,end.toISOString().slice(0,10)):undefined)).orderBy(desc(manualContributions.day),desc(manualContributions.createdAt),desc(manualContributions.id)).limit(pageSize+1).offset(offset),
      tx.select({row:activity,name:users.name}).from(activity).innerJoin(users,eq(users.id,activity.actor)).where(and(eq(activity.project,project),actor?eq(activity.actor,actor):undefined,start?gte(activity.createdAt,start):undefined,end?lt(activity.createdAt,end):undefined)).orderBy(desc(activity.createdAt),desc(activity.id)).limit(pageSize+1).offset(offset),
      tx.select({row:editingSignals,name:users.name}).from(editingSignals).innerJoin(users,eq(users.id,editingSignals.actor)).where(and(eq(editingSignals.project,project),actor?eq(editingSignals.actor,actor):undefined,start?gte(editingSignals.hour,start):undefined,end?lt(editingSignals.hour,end):undefined)).orderBy(desc(editingSignals.hour),asc(editingSignals.actor),asc(editingSignals.file)).limit(pageSize+1).offset(offset),
      tx.select({id:users.id,name:users.name,role:members.role}).from(members).innerJoin(users,eq(users.id,members.user)).where(eq(members.project,project)).orderBy(asc(users.name)),
      tx.select({id:tasks.id,title:tasks.title}).from(tasks).where(and(eq(tasks.project,project),isNull(tasks.deletedAt))).orderBy(asc(tasks.title)),
      tx.select({id:files.id,path:files.path}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt))).orderBy(asc(files.path)),
      tx.select({id:debugSessions.id}).from(debugParticipants).innerJoin(debugSessions,and(eq(debugSessions.id,debugParticipants.session),eq(debugSessions.project,project))).where(eq(debugParticipants.user,user)),
      tx.select({id:tasks.id,title:tasks.title,status:tasks.status,user:taskAssignments.user}).from(taskAssignments).innerJoin(tasks,eq(tasks.id,taskAssignments.task)).where(and(eq(tasks.project,project),isNull(tasks.deletedAt),isNull(tasks.archivedAt),actor?eq(taskAssignments.user,actor):undefined)).orderBy(asc(tasks.title)),
    ]);
    const visibleDebug=new Set(debugMembership.map(item=>item.id));
    const safeEvents=events.slice(0,pageSize).map(event=>({...event,row:{...event.row,debugging:event.row.debugging&&visibleDebug.has(event.row.debugging)?event.row.debugging:null}}));
    return {manual:manual.slice(0,pageSize),events:safeEvents,editing:editing.slice(0,pageSize),page,hasNext:page<100&&[manual,events,editing].some(rows=>rows.length>pageSize),team,taskOptions,documents,assigned,user,editable:canWrite(scope.role)&&!scope.project.archivedAt};
  });
}

export async function updateContribution(project:string,command:unknown){
  return scoped(project,async(tx,project,user)=>{
    await projectScope(tx,project,user,'write');
    const op=contributionCommand.parse(command);
    const match=op.record?and(eq(manualContributions.id,op.record),eq(manualContributions.project,project),eq(manualContributions.author,user)):undefined;
    if(op.type==='delete'){
      const [row]=await tx.delete(manualContributions).where(match).returning({id:manualContributions.id});
      if(!row)throw new ProjectFeatureError('Contribution unavailable.',404);
      await tx.insert(activity).values({project,actor:user,kind:'contribution.delete',subject:'Self-reported record removed'});
      return row.id;
    }
    if(op.fields.task){const task=await taskRow(tx,project,op.fields.task);if(task.deletedAt)throw new ProjectFeatureError('Task unavailable.',404);}
    if(op.fields.file){
      const [row]=await tx.select({id:files.id}).from(files).where(and(eq(files.project,project),eq(files.id,op.fields.file),isNull(files.deletedAt)));
      if(!row)throw new ProjectFeatureError('File unavailable.',404);
    }
    if(!match){
      const retained=await tx.select({id:manualContributions.id}).from(manualContributions).where(eq(manualContributions.project,project)).limit(1000);
      if(retained.length>=1000)throw new ProjectFeatureError('The project has reached its 1,000 contribution limit.',413);
    }
    const [row]=match
      ?await tx.update(manualContributions).set({...op.fields,updatedAt:new Date()}).where(match).returning({id:manualContributions.id})
      :await tx.insert(manualContributions).values({...op.fields,project,author:user}).returning({id:manualContributions.id});
    if(!row)throw new ProjectFeatureError('Contribution unavailable.',404);
    await tx.insert(activity).values({project,actor:user,kind:match?'contribution.edit':'contribution.create',subject:'Self-reported record',task:op.fields.task,file:op.fields.file});
    return row.id;
  });
}

export async function compareProjectVersions(project:string,sourceInput:string,targetInput:string){
  return scoped(project,async(tx,project,user)=>{
    await projectScope(tx,project,user,'read');
    const source=id.parse(sourceInput);
    const target=z.union([z.literal('current'),id]).parse(targetInput);
    type Entry={path:string;kind:'file'|'folder';signature:string|null;asset:string|null};
    async function entries(selection:string):Promise<Entry[]>{
      if(selection==='current'){
        const documents=await tx.select({path:files.path,signature:sql<string|null>`md5(${files.state})`,asset:files.asset}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt)));
        const directories=await tx.select({path:folders.path}).from(folders).where(and(eq(folders.project,project),isNull(folders.deletedAt)));
        return [...documents.map(row=>({...row,kind:'file' as const})),...directories.map(row=>({...row,kind:'folder' as const,asset:null,signature:null}))];
      }
      await snapshotRow(tx,project,selection);
      return tx.select({path:snapshotEntries.path,kind:snapshotEntries.kind,asset:snapshotEntries.asset,signature:sql<string|null>`md5(${snapshotContents.state})`})
        .from(snapshotEntries).leftJoin(snapshotContents,and(eq(snapshotEntries.content,snapshotContents.id),eq(snapshotContents.project,project)))
        .where(eq(snapshotEntries.snapshot,selection));
    }
    const before=new Map((await entries(source)).map(row=>[row.path,row]));
    const after=new Map((await entries(target)).map(row=>[row.path,row]));
    return [...new Set([...before.keys(),...after.keys()])].sort().flatMap(path=>{
      const old=before.get(path),current=after.get(path);
      const change=!old?'Added':!current?'Removed':old.kind!==current.kind||old.signature!==current.signature||old.asset!==current.asset?'Changed':null;
      return change?[{path,change}]:[];
    });
  });
}

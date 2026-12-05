import {and,asc,count,desc,eq,inArray,isNull,or} from 'drizzle-orm';
import {activity,debugEntries,debugParticipants,debugSessions,files,members,PlatformError,projectScope,revisionHash,taskRow,tasks,users,type Transaction} from '@codesync/db';
import {redact,sensitivePath} from '../ai/context';
import {activePeople} from './reviews';
import {stateText} from './anchors';
import {createHash} from 'node:crypto';
import type {DebugCommand} from './contracts';

export async function debugAccess(tx:Transaction,project:string,user:string,id:string,write=false){
  const scope=await projectScope(tx,project,user,write?'write':'read');
  const [session]=await tx.select().from(debugSessions).where(and(eq(debugSessions.project,project),eq(debugSessions.id,id)));
  if(!session)throw new PlatformError('Debugging session unavailable.',404);
  const [participant]=await tx.select().from(debugParticipants).where(and(eq(debugParticipants.session,id),eq(debugParticipants.user,user)));
  if(!participant)throw new PlatformError('This debugging session is available to invited project members.',404);
  return {session,participant,writable:scope.role!=='viewer'&&!scope.project.archivedAt};
}
async function debugActivity(tx:Transaction,project:string,user:string,session:string,kind:string,task?:string){
  await tx.insert(activity).values({project,actor:user,kind:'debug.'+kind,subject:'Shared debugging activity',debugging:session,task});
}
export async function writeDebug(tx:Transaction,project:string,user:string,op:DebugCommand){
  if(op.type==='create'){
    await projectScope(tx,project,user,'write');
    const team=await activePeople(tx,project,[user,...op.participants]);
    const [n]=await tx.select({total:count()}).from(debugSessions).where(eq(debugSessions.project,project));
    if(n.total>=60)throw new PlatformError('The project has reached its debugging session limit.',413);
    const [row]=await tx.insert(debugSessions).values({project,author:user,title:redact(op.title),problem:redact(op.problem)}).returning();
    await tx.insert(debugParticipants).values(team.map(person=>({session:row.id,user:person,joined:person===user})));
    await debugActivity(tx,project,user,row.id,'create');
    return {id:row.id};
  }
  const {session,participant}=await debugAccess(tx,project,user,op.session,true);
  if(op.type==='invite'){
    if(session.author!==user||session.status!=='open')throw new PlatformError('Only the active session organizer can invite participants.',403);
    const team=await activePeople(tx,project,op.participants);
    const current=await tx.select({id:debugParticipants.user}).from(debugParticipants).where(eq(debugParticipants.session,session.id));
    if(new Set([...team,...current.map(row=>row.id)]).size>20)throw new PlatformError('A debugging session supports up to 20 participants.',413);
    if(team.length)await tx.insert(debugParticipants).values(team.map(person=>({session:session.id,user:person}))).onConflictDoNothing();
  }else if(op.type==='join'){
    if(participant.joined===op.joined)return {id:session.id};
    await tx.update(debugParticipants).set({joined:op.joined}).where(and(eq(debugParticipants.session,session.id),eq(debugParticipants.user,user)));
  }else{
    if(!participant.joined)throw new PlatformError('Join the session before sharing or updating context.',403);
    if(op.type==='reopen'){
      if(session.status!=='resolved'||session.author!==user)throw new PlatformError('Only the organizer can reopen a resolved session.',403);
      await tx.update(debugSessions).set({status:'open'}).where(eq(debugSessions.id,session.id));
    }else{
      if(session.status!=='open')throw new PlatformError('Reopen this debugging session before posting.',409);
      if(op.type==='resolve'){
        const evidence=[...new Set(op.evidence)];
        if(evidence.length){
          const rows=await tx.select({id:debugEntries.id}).from(debugEntries).where(and(eq(debugEntries.session,session.id),inArray(debugEntries.id,evidence)));
          if(rows.length!==evidence.length)throw new PlatformError('Select evidence from this debugging session.',409);
        }
        await tx.update(debugSessions).set({status:'resolved',resolution:{cause:redact(op.cause),solution:redact(op.solution),remaining:redact(op.remaining),summary:op.summary?redact(op.summary):undefined,evidence},
          resolvedBy:user,resolvedAt:new Date()}).where(eq(debugSessions.id,session.id));
      }else if(op.type==='annotation'){
        const [entry]=await tx.select().from(debugEntries).where(and(eq(debugEntries.session,session.id),eq(debugEntries.id,op.entry)));
        if(!entry||!['bookmark','diagnostic','fix'].includes(entry.kind)||entry.author!==user&&session.author!==user)
          throw new PlatformError('This annotation is unavailable.',404);
        await tx.update(debugEntries).set({resolvedAt:op.resolved?new Date():null}).where(eq(debugEntries.id,entry.id));
      }else{
        if(op.kind==='execution'&&(!op.executionSource||!op.observedRevision))throw new PlatformError('Share a recorded browser output with its source revision.');
        if(op.kind==='bookmark'&&(!op.file||!op.line))throw new PlatformError('A bookmark requires a file and line.');
        if(op.line&&!op.file)throw new PlatformError('A line reference requires a project file.');
        const [n]=await tx.select({total:count()}).from(debugEntries).where(eq(debugEntries.session,session.id));
        if(n.total>=240)throw new PlatformError('The session has reached its shared item limit.',413);
        if(op.task){
          const linked=await taskRow(tx,project,op.task);
          if(linked.deletedAt)throw new PlatformError('Task unavailable.',404);
        }
        const [file]=op.file?await tx.select({path:files.path,state:files.state}).from(files)
          .where(and(eq(files.id,op.file),eq(files.project,project),isNull(files.deletedAt),isNull(files.asset))):[];
        if(op.file&&(!file||sensitivePath(file.path)))throw new PlatformError('This project file is unavailable for sharing.',404);
        if(op.line&&file&&op.line>stateText(file.state).split('\n').length)throw new PlatformError('The saved file has no such line.',409);
        const [entry]=await tx.insert(debugEntries).values({session:session.id,author:user,kind:op.kind,body:redact(op.body),file:op.file,
          path:file?redact(file.path):null,line:op.line,revision:op.kind==='execution'?op.observedRevision:file?revisionHash(file.state):null,
          executionSource:op.kind==='execution'?op.executionSource:null,task:op.task}).returning({id:debugEntries.id});
        await debugActivity(tx,project,user,session.id,op.kind,op.task);
        return {id:session.id,entry:entry.id};
      }
    }
  }
  await debugActivity(tx,project,user,session.id,op.type);
  return {id:session.id};
}
export async function listDebug(tx:Transaction,project:string,user:string,page:number){
  const scope=await projectScope(tx,project,user,'read');
  const [sessions,team,documents]=await Promise.all([
    tx.select({row:debugSessions,joined:debugParticipants.joined}).from(debugParticipants)
      .innerJoin(debugSessions,and(eq(debugSessions.id,debugParticipants.session),eq(debugSessions.project,project)))
      .where(eq(debugParticipants.user,user)).orderBy(desc(debugSessions.createdAt),desc(debugSessions.id)).limit(16).offset((page-1)*15),
    tx.select({id:users.id,name:users.name}).from(members).innerJoin(users,eq(users.id,members.user))
      .where(and(eq(members.project,project),isNull(users.disabledAt))).orderBy(asc(users.name)),
    tx.select({id:files.id,path:files.path}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt),isNull(files.asset))).orderBy(asc(files.path)),
  ]);
  return {sessions:sessions.slice(0,15),more:sessions.length>15,team,documents:documents.filter(file=>!sensitivePath(file.path)),
    user,writable:scope.role!=='viewer'&&!scope.project.archivedAt};
}
export async function readDebug(tx:Transaction,project:string,user:string,id:string){
  const access=await debugAccess(tx,project,user,id);
  const [participants,entries,linkedTasks]=await Promise.all([
    tx.select({id:users.id,name:users.name,joined:debugParticipants.joined}).from(debugParticipants)
      .innerJoin(members,and(eq(members.project,project),eq(members.user,debugParticipants.user)))
      .innerJoin(users,and(eq(users.id,members.user),isNull(users.disabledAt))).where(eq(debugParticipants.session,id)),
    tx.select({row:debugEntries,name:users.name,activeFile:files.id}).from(debugEntries)
      .innerJoin(users,eq(users.id,debugEntries.author))
      .leftJoin(files,and(eq(files.id,debugEntries.file),eq(files.project,project),isNull(files.deletedAt)))
      .where(eq(debugEntries.session,id)).orderBy(desc(debugEntries.createdAt),desc(debugEntries.id)).limit(240),
    tx.select({id:tasks.id,title:tasks.title,status:tasks.status}).from(tasks).where(and(eq(tasks.project,project),isNull(tasks.deletedAt))).limit(400),
  ]);
  return {...access,participants,entries,linkedTasks,user};
}

export async function readDebugMarks(tx:Transaction,project:string,user:string,file:string){
  await projectScope(tx,project,user,'read');
  const [source]=await tx.select({state:files.state}).from(files).where(and(eq(files.id,file),eq(files.project,project),isNull(files.deletedAt)));
  if(!source)return [];
  const hash=revisionHash(source.state);
  const marks=await tx.select({id:debugEntries.id,session:debugEntries.session,line:debugEntries.line})
    .from(debugEntries).innerJoin(debugSessions,and(eq(debugSessions.id,debugEntries.session),eq(debugSessions.project,project)))
    .innerJoin(debugParticipants,and(eq(debugParticipants.session,debugEntries.session),eq(debugParticipants.user,user)))
    .where(and(eq(debugEntries.file,file),eq(debugEntries.revision,hash),isNull(debugEntries.resolvedAt),
      or(eq(debugEntries.kind,'bookmark'),eq(debugEntries.kind,'diagnostic'),eq(debugEntries.kind,'fix')))).limit(50);
  if(!marks.length)return [];
  const sourceHash=createHash('sha256').update(stateText(source.state)).digest('hex');
  return marks.map(mark=>({...mark,sourceHash}));
}

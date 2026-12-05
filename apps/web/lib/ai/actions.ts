'use server';

import {updateClock} from './viva-clock';

import {and,asc,count,desc,eq,gte,isNull,sql} from 'drizzle-orm';
import {aiConversations,aiMessages,aiPolicy,aiPreferences,aiUsage,audit,database,files,members,membership,PlatformError,platformActor,platformRoles,
  projects,vivaAnswers,vivaQuestions,vivaSessions,vivaSets,type Transaction} from '@codesync/db';
import {z} from 'zod';
import {session} from '../session';
import {generation,feedbackOutput,question} from './contracts';
import {ownedConversation,ownedSession,ownedSet,prepareAi,questionsForSet} from './service';
import {userUsage} from './usage';
import {redact,sensitivePath} from './context';

async function signedIn<T>(work:(tx:Transaction,user:string)=>Promise<T>){
  const user=await session();
  if(!user)return {error:'Account unavailable.'} as const;
  try{return {data:await database().transaction(tx=>work(tx,user.id))} as const;}
  catch(error){
    if(error instanceof PlatformError)return {error:error.message} as const;
    if(error instanceof z.ZodError)return {error:'Check the supplied values.'} as const;
    console.error('AI storage operation failed',error instanceof Error?error.name:'Unknown');
    return {error:'This operation could not be completed.'} as const;
  }
}
const identifier=z.uuid();
export async function previewAi(input:unknown){
  return signedIn(async(tx,user)=>{
    if(!input||typeof input!=='object')throw new PlatformError('Invalid request.');
    const value=generation.parse({...input,preview:'0'.repeat(64),consent:true});
    const {context,system,content,approval}=await prepareAi(tx,user,value);
    return {context,system,content,approval};
  });
}
export async function listAi(project?:string,page=1){
  return signedIn(async(tx,user)=>{
    const usage=await userUsage(tx,user);
    const offset=(z.number().int().min(1).max(100).parse(page)-1)*20;
    if(project&&(!identifier.safeParse(project).success||!await membership(project,user,tx)))throw new PlatformError('Project unavailable.',404);
    const sameProject=(col:typeof aiConversations.project|typeof vivaSets.project|typeof vivaSessions.project)=>project?eq(col,project):isNull(col);
    const [choices,entries,conversations,sets,sessions]=await Promise.all([
      tx.select({id:projects.id,name:projects.name}).from(members).innerJoin(projects,eq(projects.id,members.project))
        .where(and(eq(members.user,user),isNull(projects.quarantinedAt))).orderBy(asc(projects.name)).limit(100),
      project?tx.select({id:files.id,path:files.path}).from(files).where(and(eq(files.project,project),isNull(files.deletedAt),isNull(files.asset))).orderBy(asc(files.path)).limit(150):[],
      tx.select().from(aiConversations).where(and(eq(aiConversations.owner,user),sameProject(aiConversations.project))).orderBy(desc(aiConversations.updatedAt),desc(aiConversations.id)).limit(21).offset(offset),
      tx.select().from(vivaSets).where(and(eq(vivaSets.owner,user),sameProject(vivaSets.project))).orderBy(desc(vivaSets.createdAt),desc(vivaSets.id)).limit(21).offset(offset),
      tx.select({id:vivaSessions.id,title:vivaSessions.title,status:vivaSessions.status,createdAt:vivaSessions.createdAt,completedAt:vivaSessions.completedAt})
        .from(vivaSessions).where(and(eq(vivaSessions.owner,user),sameProject(vivaSessions.project))).orderBy(desc(vivaSessions.createdAt),desc(vivaSessions.id)).limit(21).offset(offset),
    ]);
    const [totals]=await tx.select({
      completed:sql<number>`(select count(*)::int from viva_sessions where owner=${user} and status='complete' and project is not distinct from ${project??null}::uuid)`,
      attempted:sql<number>`(select count(*)::int from viva_answers a join viva_sessions s on s.id=a.session where s.owner=${user} and a.answer is not null and s.project is not distinct from ${project??null}::uuid)`,
      skipped:sql<number>`(select count(*)::int from viva_answers a join viva_sessions s on s.id=a.session where s.owner=${user} and a.answer is null and s.project is not distinct from ${project??null}::uuid)`,
      questions:sql<number>`(select count(*)::int from viva_questions q join viva_sets s on s.id=q."set" where s.owner=${user} and s.project is not distinct from ${project??null}::uuid)`,
    }).from(sql`(select 1) as seed`);
    const [practiceDays,practicedCategories]=await Promise.all([
      tx.select({day:sql<string>`(${vivaSessions.completedAt} at time zone 'UTC')::date::text`,total:count()})
        .from(vivaSessions).where(and(eq(vivaSessions.owner,user),sameProject(vivaSessions.project),gte(vivaSessions.completedAt,new Date(Date.now()-30*86400000))))
        .groupBy(sql`(${vivaSessions.completedAt} at time zone 'UTC')::date`).orderBy(asc(sql`(${vivaSessions.completedAt} at time zone 'UTC')::date`)).limit(30),
      tx.select({category:sql<string>`${vivaSessions.questions}->${vivaAnswers.position}->>'category'`,total:count()})
        .from(vivaAnswers).innerJoin(vivaSessions,eq(vivaSessions.id,vivaAnswers.session))
        .where(and(eq(vivaSessions.owner,user),sameProject(vivaSessions.project),sql`${vivaAnswers.answer} is not null`))
        .groupBy(sql`${vivaSessions.questions}->${vivaAnswers.position}->>'category'`).limit(12),
    ]);
    return {usage,choices,practiceDays,practicedCategories,files:entries.filter(row=>!sensitivePath(row.path)),conversations:conversations.slice(0,20),sets:sets.slice(0,20),sessions:sessions.slice(0,20),
      totals,more:[conversations,sets,sessions].some(rows=>rows.length>20)};
  });
}
export async function readConversation(id:string,page=1){
  return signedIn(async(tx,user)=>{
    await platformActor(tx,user);
    const row=await ownedConversation(tx,user,identifier.parse(id));
    const pageNumber=z.number().int().min(1).max(100).parse(page);
    const messages=await tx.select().from(aiMessages).where(eq(aiMessages.conversation,row.id))
      .orderBy(desc(aiMessages.sequence)).limit(41).offset((pageNumber-1)*40);
    return {row,messages:messages.slice(0,40).reverse(),more:messages.length>40};
  });
}
export async function readQuestionSet(id:string){
  return signedIn(async(tx,user)=>{
    await platformActor(tx,user);
    const row=await ownedSet(tx,user,identifier.parse(id));
    return {row,questions:await questionsForSet(tx,row.id)};
  });
}
export async function readMock(id:string){
  return signedIn(async(tx,user)=>{
    await platformActor(tx,user);
    const row=await ownedSession(tx,user,identifier.parse(id));
    const questions=question.array().parse(row.questions);
    const answers=await tx.select().from(vivaAnswers).where(eq(vivaAnswers.session,row.id)).orderBy(asc(vivaAnswers.position));
    return {row:{...row,questions:undefined},questions:questions.map(({question,category,difficulty})=>({question,category,difficulty})),
      answers:answers.map(item=>({...item,feedback:item.feedback?feedbackOutput.parse(item.feedback):null}))};
  });
}

const title=z.string().trim().min(1).max(100);
const operation=z.discriminatedUnion('type',[
  z.object({type:z.literal('rename-conversation'),id:identifier,title}),
  z.object({type:z.literal('delete-conversation'),id:identifier}),
  z.object({type:z.literal('rename-set'),id:identifier,title}),
  z.object({type:z.literal('delete-set'),id:identifier}),
  z.object({type:z.literal('question'),id:identifier,set:identifier,action:z.enum(['update','delete']),favorite:z.boolean().optional(),study:z.enum(['new','studied','revise']).optional(),notes:z.string().max(1600).optional()}),
  z.object({type:z.literal('start'),set:identifier,count:z.number().int().min(1).max(40),timerMinutes:z.number().int().min(1).max(120).nullable()}),
  z.object({type:z.literal('mock'),id:identifier,action:z.enum(['pause','resume','skip','advance','end','delete']),position:z.number().int().min(0).max(80).optional()}),
  z.object({type:z.literal('preferences'),disabled:z.boolean(),history:z.boolean()}),
  z.object({type:z.literal('clear'),confirmation:z.literal('DELETE PRIVATE AI HISTORY')}),
]);
export async function updateAi(input:unknown){
  return signedIn(async(tx,user)=>{
    await platformActor(tx,user);
    const command=operation.parse(input);
    if(command.type==='preferences'){
      const {disabled,history}=command;
      await tx.insert(aiPreferences).values({user,disabled,history}).onConflictDoUpdate({target:aiPreferences.user,set:{disabled,history}});
      return {ok:true};
    }
    if(command.type==='clear'){
      await tx.update(aiUsage).set({status:'cancelled'}).where(and(eq(aiUsage.owner,user),eq(aiUsage.status,'running')));
      await tx.delete(aiConversations).where(eq(aiConversations.owner,user));
      await tx.delete(vivaSets).where(eq(vivaSets.owner,user));
      await tx.delete(vivaSessions).where(eq(vivaSessions.owner,user));
      return {ok:true};
    }
    if(command.type==='rename-conversation'||command.type==='delete-conversation'){
      const row=await ownedConversation(tx,user,command.id);
      if(command.type==='rename-conversation')await tx.update(aiConversations).set({title:redact(command.title)}).where(eq(aiConversations.id,row.id));
      else await tx.delete(aiConversations).where(eq(aiConversations.id,row.id));
      return {ok:true};
    }
    if(command.type==='rename-set'||command.type==='delete-set'){
      const row=await ownedSet(tx,user,command.id);
      if(command.type==='rename-set')await tx.update(vivaSets).set({title:redact(command.title)}).where(eq(vivaSets.id,row.id));
      else await tx.delete(vivaSets).where(eq(vivaSets.id,row.id));
      return {ok:true};
    }
    if(command.type==='question'){
      const set=await ownedSet(tx,user,command.set);
      const filter=and(eq(vivaQuestions.set,set.id),eq(vivaQuestions.id,command.id));
      if(command.action==='delete')await tx.delete(vivaQuestions).where(filter);
      else await tx.update(vivaQuestions).set({favorite:command.favorite,study:command.study,notes:command.notes}).where(filter);
      return {ok:true};
    }
    if(command.type==='start'){
      const set=await ownedSet(tx,user,command.set);
      const questions=(await questionsForSet(tx,set.id)).slice(0,command.count).map(row=>row.content);
      if(!questions.length)throw new PlatformError('Save a question set first.',409);
      await tx.execute(sql`select pg_advisory_xact_lock(104192609)`);
      const [total]=await tx.select({total:count()}).from(vivaSessions).where(eq(vivaSessions.owner,user));
      if(total.total>=100)throw new PlatformError('Delete an old practice session before starting another.',413);
      const [created]=await tx.insert(vivaSessions).values({owner:user,project:set.project,title:set.title,questions,timerMinutes:command.timerMinutes}).returning({id:vivaSessions.id});
      return {ok:true,id:created.id};
    }
    const row=await ownedSession(tx,user,command.id,true);
    if(command.action==='delete'){await tx.delete(vivaSessions).where(eq(vivaSessions.id,row.id));return {ok:true};}
    if(row.status==='complete')throw new PlatformError('This session is complete.',409);
    if(command.action==='pause'||command.action==='resume'){
      await tx.update(vivaSessions).set(updateClock(row,command.action==='pause'?'paused':'active',new Date())).where(eq(vivaSessions.id,row.id));return {ok:true};
    }
    if(command.action==='end'){
      await tx.update(vivaSessions).set({...updateClock(row,'complete',new Date()),completedAt:new Date()}).where(eq(vivaSessions.id,row.id));return {ok:true};
    }
    if(row.status!=='active'||command.position!==row.position)throw new PlatformError('Refresh the current question and try again.',409);
    if(command.action==='skip')await tx.insert(vivaAnswers).values({session:row.id,position:row.position}).onConflictDoNothing();
    else{
      const [answer]=await tx.select({session:vivaAnswers.session}).from(vivaAnswers).where(and(eq(vivaAnswers.session,row.id),eq(vivaAnswers.position,row.position)));
      if(!answer)throw new PlatformError('Submit or skip the current question first.',409);
    }
    const complete=row.position+1>=question.array().parse(row.questions).length;
    await tx.update(vivaSessions).set({position:row.position+1,...(complete?{...updateClock(row,'complete',new Date()),completedAt:new Date()}: {})}).where(eq(vivaSessions.id,row.id));
    return {ok:true};
  });
}

export async function aiAdmin(){
  return signedIn(async(tx,user)=>{
    await platformActor(tx,user,'administrator');
    const [policy]=await tx.select().from(aiPolicy).where(eq(aiPolicy.id,1));
    const rows=await tx.select({feature:aiUsage.feature,status:aiUsage.status,count:count(),
      input:sql<string|null>`sum(${aiUsage.inputTokens})`,output:sql<string|null>`sum(${aiUsage.outputTokens})`}).from(aiUsage).groupBy(aiUsage.feature,aiUsage.status);
    const daily=await tx.select({day:sql<string>`(${aiUsage.createdAt} at time zone 'UTC')::date::text`,count:count()})
       .from(aiUsage).where(gte(aiUsage.createdAt,new Date(Date.now()-30*86400000))).groupBy(sql`(${aiUsage.createdAt} at time zone 'UTC')::date`).orderBy(desc(sql`(${aiUsage.createdAt} at time zone 'UTC')::date`)).limit(30);
    return {policy,usage:(await userUsage(tx,user)).settings,rows,daily};
  });
}
export async function saveAiPolicy(value:unknown){
  return signedIn(async(tx,user)=>{
    const actor=await platformActor(tx,user,'administrator');
    const command=z.discriminatedUnion('type',[
      z.object({type:z.literal('policy'),enabled:z.boolean(),daily:z.number().int().min(1).max(200),monthly:z.number().int().min(1).max(2000),globalDaily:z.number().int().min(1).max(2000),reason:z.string().trim().min(5).max(500)}),
      z.object({type:z.literal('account'),target:z.string().regex(/^user_[a-zA-Z0-9]+$/),restricted:z.boolean(),reason:z.string().trim().min(5).max(500)}),
    ]).parse(value);
    if(command.type==='policy'){
      const {enabled,daily,monthly,globalDaily}=command;
      await tx.insert(aiPolicy).values({id:1,enabled,daily,monthly,globalDaily}).onConflictDoUpdate({target:aiPolicy.id,set:{enabled,daily,monthly,globalDaily}});
      await audit(tx,user,'ai.policy','platform','ai',command.reason);
    }else{
      const target=await platformActor(tx,command.target);
      if(platformRoles.indexOf(target.role)>=platformRoles.indexOf(actor.role))throw new PlatformError('Only a higher platform role can restrict this account.',403);
      await tx.insert(aiPreferences).values({user:command.target,restricted:command.restricted}).onConflictDoUpdate({target:aiPreferences.user,set:{restricted:command.restricted}});
      await audit(tx,user,'ai.restriction','user',command.target,command.reason);
    }
    return {ok:true};
  });
}

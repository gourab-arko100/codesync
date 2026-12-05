import {and,asc,desc,eq,sql} from 'drizzle-orm';
import {aiConversations,aiMessages,aiUsage,database,membership,users,PlatformError,platformActor,vivaAnswers,vivaQuestions,vivaSessions,vivaSets,type Transaction} from '@codesync/db';
import {z} from 'zod';
import {collectContext,digest,redact,systemInstructions} from './context';
import {feedbackOutput,question,questionOutput,type Generation} from './contracts';
import {aiAvailability,reserveAi} from './usage';
import {gemini,type Provider} from './provider';

export async function ownedConversation(tx:Transaction,user:string,id:string){
  const [row]=await tx.select().from(aiConversations).where(and(eq(aiConversations.id,id),eq(aiConversations.owner,user)));
  if(!row||row.project&&!await membership(row.project,user,tx))throw new PlatformError('Conversation unavailable.',404);
  return row;
}
export async function ownedSet(tx:Transaction,user:string,id:string){
  const [row]=await tx.select().from(vivaSets).where(and(eq(vivaSets.id,id),eq(vivaSets.owner,user)));
  if(!row||row.project&&!await membership(row.project,user,tx))throw new PlatformError('Question set unavailable.',404);
  return row;
}
export async function ownedSession(tx:Transaction,user:string,id:string,lock=false){
  const query=tx.select().from(vivaSessions).where(and(eq(vivaSessions.id,id),eq(vivaSessions.owner,user)));
  const [row]=await (lock?query.for('update'):query);
  if(!row||row.project&&!await membership(row.project,user,tx))throw new PlatformError('Practice session unavailable.',404);
  return row;
}
const jsonSchema=(validator:z.ZodType)=>z.toJSONSchema(validator,{target:'openapi-3.0'});
export async function prepareAi(tx:Transaction,user:string,input:Generation){
  await platformActor(tx,user);
  const availability=await aiAvailability(tx,user);
  const context=await collectContext(tx,user,input.scope,Math.max(1000,availability.context-3000));
  const system=systemInstructions+(input.feature==='coding'?' Use Markdown and fenced code blocks. Suggestions will be reviewed before any edit.':
    input.feature==='questions'?' Respond only with structured viva questions. Use only supplied paths as references. Mark general explanations as such.':
      ' Respond with formative feedback only. Assess technical correctness, understanding, relevance, completeness, and clarity. No grade or inferred contribution.');
  let request:unknown,schema:Record<string,unknown>|undefined,personal='';
  if(input.feature==='coding'){
    const conversation=input.conversation?await ownedConversation(tx,user,input.conversation):null;
    if(conversation&&(conversation.project??undefined)!==input.scope.project)throw new PlatformError('Conversation and context must use the same project.',409);
    const previous=conversation?await tx.select({role:aiMessages.role,body:aiMessages.body}).from(aiMessages)
      .where(eq(aiMessages.conversation,conversation.id)).orderBy(desc(aiMessages.sequence)).limit(6):[];
    personal=redact(input.prompt);
    request={action:input.action,prompt:personal,previous:previous.reverse().map(row=>({...row,body:redact(row.body).slice(0,600)}))};
  }else if(input.feature==='questions'){
    if(input.set){
      const set=await ownedSet(tx,user,input.set);
      if((set.project??undefined)!==input.scope.project)throw new PlatformError('Question set and context must use the same project.',409);
      if(input.replace){
        const [existing]=await tx.select({id:vivaQuestions.id}).from(vivaQuestions).where(and(eq(vivaQuestions.id,input.replace),eq(vivaQuestions.set,set.id)));
        if(!existing||input.count!==1)throw new PlatformError('Question unavailable.',404);
      }
    }
    request={task:'Generate viva questions',count:input.count,difficulty:input.difficulty,categories:input.categories};
    schema=jsonSchema(questionOutput);
  }else{
    const session=await ownedSession(tx,user,input.session);
    if(session.status!=='active'||session.position!==input.position)throw new PlatformError('Resume or refresh the current question.',409);
    if((session.project??undefined)!==input.scope.project)throw new PlatformError('Session and project do not match.',409);
    const questions=question.array().max(80).parse(session.questions);
    if(!questions[input.position])throw new PlatformError('Question unavailable.',404);
    const [old]=await tx.select({position:vivaAnswers.position}).from(vivaAnswers).where(and(eq(vivaAnswers.session,session.id),eq(vivaAnswers.position,input.position)));
    if(old)throw new PlatformError('This question already has a saved response.',409);
    personal=redact(input.answer);
    request={task:'Evaluate a written practice answer',question:questions[input.position],studentAnswer:personal};
    schema=jsonSchema(feedbackOutput);
  }
  const body={request,untrustedContext:context.items};
  const content=JSON.stringify(body);
  if(content.length>availability.context)throw new PlatformError('Request exceeds the context limit. Remove context or shorten the prompt.',413);
  return {context,system,content,personal,schema,approval:digest({system,body,schema}),availability};
}

async function persist(tx:Transaction,user:string,reservation:string,input:Generation,prepared:Awaited<ReturnType<typeof prepareAi>>,text:string){
  const [active]=await tx.select({id:aiUsage.id}).from(aiUsage).where(and(eq(aiUsage.id,reservation),eq(aiUsage.status,'running'))).for('update');
  if(!active)throw new PlatformError('This request was cancelled or its history was cleared.',409);
  await tx.select({id:users.id}).from(users).where(eq(users.id,user)).for('update');
  const currentAvailability=await aiAvailability(tx,user);
  if(!currentAvailability.enabled)throw new PlatformError('AI access changed during generation.',403);
  if(input.scope.project&&!await membership(input.scope.project,user,tx))throw new PlatformError('Project access changed during generation.',403);
  if(input.feature==='coding'){
    if(!prepared.availability.history||!currentAvailability.history)return {};
    const current=input.conversation?await ownedConversation(tx,user,input.conversation):undefined;
    if(!current){const [cap]=await tx.select({total:sql<number>`count(*)::int`}).from(aiConversations).where(eq(aiConversations.owner,user));
      if(cap.total>=200)throw new PlatformError('Delete an old conversation before saving another.',413);}
    const [created]=current?[]:await tx.insert(aiConversations).values({owner:user,project:input.scope.project,title:prepared.personal.slice(0,80)}).returning({id:aiConversations.id});
    const conversation=(current??created).id;
    await tx.insert(aiMessages).values([{conversation,role:'user',body:prepared.personal},{conversation,role:'assistant',body:text}]);
    await tx.update(aiConversations).set({updatedAt:new Date()}).where(eq(aiConversations.id,conversation));
    return {conversation};
  }
  if(input.feature==='questions'){
    const output=questionOutput.parse(JSON.parse(text));
    if(output.questions.length!==input.count)throw new PlatformError('Gemini returned a different number of questions. Try a smaller set.',422);
    if(output.questions.some(item=>!input.categories.includes(item.category)||(input.difficulty!=='Mixed'&&item.difficulty!==input.difficulty)))
      throw new PlatformError('Gemini returned categories or difficulty outside the request.',422);
    const safePaths=new Set(prepared.context.items.flatMap(item=>item.label.startsWith('Saved file · ')?[item.label.slice(13)]:item.label.startsWith('Editor selection · ')?[item.label.slice(19)]:item.label.startsWith('Live editor buffer · ')?[item.label.slice(21)]:[]));
    const questions=output.questions.map(item=>({...item,references:item.references.filter(path=>safePaths.has(path)),
      explanation:safePaths.size?item.explanation:'General practice. '+item.explanation.slice(0,1182)}));
    const current=input.set?await ownedSet(tx,user,input.set):undefined;
    if(!current){const [cap]=await tx.select({total:sql<number>`count(*)::int`}).from(vivaSets).where(eq(vivaSets.owner,user));
      if(cap.total>=100)throw new PlatformError('Delete an old question set before saving another.',413);}
    const [created]=current?[]:await tx.insert(vivaSets).values({owner:user,project:input.scope.project,title:redact(input.title)}).returning({id:vivaSets.id});
    const set=(current??created).id;
    await tx.select({id:vivaSets.id}).from(vivaSets).where(eq(vivaSets.id,set)).for('update');
    if(input.replace){
      const [updated]=await tx.update(vivaQuestions).set({content:questions[0],study:'revise'}).where(and(eq(vivaQuestions.id,input.replace),eq(vivaQuestions.set,set))).returning({id:vivaQuestions.id});
      if(!updated)throw new PlatformError('The original question is unavailable.',404);
    }else{
      const [position]=await tx.select({last:sql<number>`coalesce(max(${vivaQuestions.position}),-1)::int`}).from(vivaQuestions).where(eq(vivaQuestions.set,set));
      if(position.last+1+questions.length>80)throw new PlatformError('A question set supports up to 80 generated questions.',413);
      await tx.insert(vivaQuestions).values(questions.map((content,i)=>({set,content,position:position.last+i+1})));
    }
    return {set};
  }
  const feedback=feedbackOutput.parse(JSON.parse(text));
  const session=await ownedSession(tx,user,input.session,true);
  if(session.status!=='active'||session.position!==input.position)throw new PlatformError('The session changed during generation.',409);
  const [added]=await tx.insert(vivaAnswers).values({session:session.id,position:session.position,answer:prepared.personal,feedback}).onConflictDoNothing().returning();
  if(!added)throw new PlatformError('Feedback was already saved for this question.',409);
  return {session:session.id,feedback};
}

export async function* runAi(user:string,input:Generation,signal:AbortSignal,provider:Provider=gemini){
  const initial=await database().transaction(async tx=>{
    const prepared=await prepareAi(tx,user,input);
    if(prepared.approval!==input.preview)throw new PlatformError('The outgoing context changed. Review it again before sending.',409);
    const reserved=await reserveAi(tx,user,input.nonce,input.feature);
    return {prepared,reserved};
  });
  if(initial.reserved.error)throw new PlatformError(initial.reserved.error,initial.reserved.status);
  const id=initial.reserved.id;
  const {prepared}=initial;
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(45000)]);
  let text='',inputTokens:number|undefined,outputTokens:number|undefined;
  let status:'failed'|'cancelled'|'success'='failed';
  try{
    deadline.throwIfAborted();
    for await(const chunk of provider({system:prepared.system,content:prepared.content,schema:prepared.schema,output:prepared.availability.output,signal:deadline})){
      deadline.throwIfAborted();
      inputTokens=chunk.inputTokens??inputTokens;
      outputTokens=chunk.outputTokens??outputTokens;
      text+=chunk.text??'';
      if(text.length>48000)throw new PlatformError('Gemini response exceeds the supported size.',413);
      if(input.feature==='coding'&&chunk.text)yield {type:'delta' as const,text:chunk.text};
    }
    deadline.throwIfAborted();
    if(!text.trim())throw new PlatformError('Gemini returned an empty or blocked response.',422);
    const result=await database().transaction(tx=>persist(tx,user,id,input,prepared,redact(text)));
    status='success';
    yield {type:'result' as const,result};
  }catch(error){
    if(deadline.aborted){status='cancelled';throw new PlatformError('Generation was stopped or timed out.',408);}
    if(error instanceof z.ZodError||error instanceof SyntaxError)throw new PlatformError('Gemini did not return a usable structured response.',422);
    throw error;
  }finally{
    if(deadline.aborted&&status!=='success')status='cancelled';
    try{await database().update(aiUsage).set({status,inputTokens,outputTokens}).where(and(eq(aiUsage.id,id),eq(aiUsage.status,'running')));}
    catch{console.error('AI request accounting finalization failed');}
  }
}

export async function questionsForSet(tx:Transaction,setId:string){
  const rows=await tx.select().from(vivaQuestions).where(eq(vivaQuestions.set,setId)).orderBy(asc(vivaQuestions.position)).limit(80);
  return rows.map(row=>({...row,content:question.parse(row.content)}));
}

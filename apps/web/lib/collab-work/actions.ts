'use server';

import {and,eq,isNull,sql} from 'drizzle-orm';
import {codeReviews,database,PlatformError,projectScope,reviewFiles,reviewThreads,type Transaction} from '@codesync/db';
import {id} from '@codesync/shared';
import {z} from 'zod';
import {session} from '../session';
import {debugCommand,replayFilter,reviewCommand,reviewFilter} from './contracts';
import {listDebug,readDebug,readDebugMarks,writeDebug} from './debugging';
import {compareReviewFile,listReviews,readReview,writeReview} from './reviews';
import {currentLineage,readReplay,readReplayFrame} from './replay';

async function scoped<T>(projectInput:string,operation:(tx:Transaction,project:string,user:string)=>Promise<T>){
  const user=await session();
  const project=id.safeParse(projectInput);
  if(!user||!project.success)return {error:'Project unavailable.'} as const;
  try{return {data:await database().transaction(tx=>operation(tx,project.data,user.id))} as const;}
  catch(error){
    if(error instanceof PlatformError||error instanceof Error&&error.name==='ProjectFeatureError')return {error:error.message} as const;
    if(error instanceof z.ZodError)return {error:'Check the supplied fields and try again.'} as const;
    if(error instanceof Error&&'status' in error&&typeof error.status==='number')return {error:error.message} as const;
    console.error('Project collaboration request failed',error instanceof Error?error.name:'Unknown');
    return {error:'The collaboration request could not be completed.'} as const;
  }
}
export async function loadReviews(project:string,input:unknown={}){
  return scoped(project,(tx,p,user)=>listReviews(tx,p,user,reviewFilter.parse(input)));
}
export async function loadReview(project:string,review:string){
  return scoped(project,(tx,p,user)=>readReview(tx,p,user,id.parse(review)));
}
export async function loadReviewFile(project:string,review:string,file:string){
  return scoped(project,(tx,p,user)=>compareReviewFile(tx,p,user,id.parse(review),id.parse(file)));
}
export async function changeReview(project:string,input:unknown){
  return scoped(project,(tx,p,user)=>writeReview(tx,p,user,reviewCommand.parse(input)));
}
export async function loadDebug(project:string,page=1){
  return scoped(project,(tx,p,user)=>listDebug(tx,p,user,z.number().int().min(1).max(100).parse(page)));
}
export async function loadDebugSession(project:string,identifier:string){
  return scoped(project,(tx,p,user)=>readDebug(tx,p,user,id.parse(identifier)));
}
export async function changeDebug(project:string,input:unknown){
  return scoped(project,(tx,p,user)=>writeDebug(tx,p,user,debugCommand.parse(input)));
}
export async function loadReplay(project:string,input:unknown={},file?:string){
  return scoped(project,async(tx,p,user)=>{
    const query=replayFilter.parse(input);
    if(file&&!query.lineage){const generation=id.parse(file);query.lineage=await currentLineage(tx,p,user,generation)??generation;}
    const result=await readReplay(tx,p,user,query);
    return {...result,activeFilter:query};
  });
}
export async function loadReplayFrame(project:string,kind:string,identifier:string){
  return scoped(project,(tx,p,user)=>readReplayFrame(tx,p,user,z.enum(['snapshot','recorded']).parse(kind),id.parse(identifier)));
}
export async function loadEditorMarks(project:string,value:string){
  return scoped(project,async(tx,p,user)=>{
    const file=id.parse(value);
    const scope=await projectScope(tx,p,user,'read');
    const reviews=await tx.select({id:reviewThreads.id,review:codeReviews.id,start:reviewThreads.startAnchor,end:reviewThreads.endAnchor,
      quote:reviewThreads.quote,replacement:reviewThreads.replacement,suggestion:reviewThreads.suggestion})
      .from(reviewThreads).innerJoin(reviewFiles,and(eq(reviewFiles.id,reviewThreads.file),eq(reviewFiles.file,file)))
      .innerJoin(codeReviews,and(eq(codeReviews.id,reviewThreads.review),eq(codeReviews.project,p)))
      .where(and(isNull(reviewThreads.resolvedAt),isNull(codeReviews.archivedAt),
        sql`(${codeReviews.status}<>'draft' or ${codeReviews.author}=${user} or ${scope.role}='owner')`)).limit(60);
    const debugging=await readDebugMarks(tx,p,user,file);
    return {reviews,debugging};
  });
}

export async function compareReplay(project:string,input:unknown){
  const checkpoint=z.object({id,kind:z.enum(['recorded','snapshot'])});
  return scoped(project,async(tx,p,user)=>{
    const {from,to}=z.object({from:checkpoint,to:checkpoint}).parse(input);
    const left=await readReplayFrame(tx,p,user,from.kind,from.id);
    const right=await readReplayFrame(tx,p,user,to.kind,to.id);
    if(left.binary||right.binary)throw new PlatformError('Binary checkpoints cannot be compared as text.',409);
    return {left,right};
  });
}

'use server';

import {and,eq,isNull,sql} from 'drizzle-orm';
import {z} from 'zod';
import {database,PlatformError,projectScope,users,workspaceRunSettings} from '@codesync/db';
import {id} from '@codesync/shared';
import {session} from '../session';
import {runPresets,testCases} from './preferences';

const contract=z.object({tests:testCases,presets:runPresets});
const visibility=z.enum(['private','shared']);

export async function workspaceExecutionSettings(project:string,scope:unknown,command?:unknown){
  const actor=await session();
  if(!actor)return {error:'Workspace unavailable.'} as const;
  try{
    const projectId=id.parse(project);
    const shared=visibility.parse(scope)==='shared';
    const write=command===undefined?undefined:z.object({revision:z.number().int().min(0).max(1000000),configuration:contract}).parse(command);
    return {data:await database().transaction(async tx=>{
      const [account]=await tx.select({id:users.id}).from(users).where(and(eq(users.id,actor.id),isNull(users.disabledAt))).for('share');
      if(!account)throw new PlatformError('Workspace unavailable.',404);
      const access=await projectScope(tx,projectId,actor.id,write&&shared?'write':'read');
      const key=shared?'shared':'user:'+actor.id;
      if(write){
        if(shared&&write.configuration.presets.length)throw new PlatformError('Project suites cannot include private presets.',409);
        if(access.project.archivedAt)throw new PlatformError('Archived workspaces are read-only.',409);
        if(Buffer.byteLength(JSON.stringify(write.configuration))>160000)throw new PlatformError('Execution settings exceed 160 KB.',413);
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${projectId+':'+key},62214))`);
      }
      const match=and(eq(workspaceRunSettings.project,projectId),eq(workspaceRunSettings.scope,key));
      const [prior]=await tx.select().from(workspaceRunSettings).where(match);
      if(!write)return {revision:prior?.revision??0,configuration:prior?contract.parse(prior.configuration):{tests:[],presets:[]}};
      if((prior?.revision??0)!==write.revision)throw new PlatformError('Execution settings changed. Load the latest saved version before replacing it.',409);
      const revision=write.revision+1;
      const configuration=write.configuration;
      await tx.insert(workspaceRunSettings).values({project:projectId,scope:key,revision,configuration})
        .onConflictDoUpdate({target:[workspaceRunSettings.project,workspaceRunSettings.scope],set:{revision,configuration,updatedAt:new Date()}});
      return {revision,configuration};
    })} as const;
  }catch(error){
    return {error:error instanceof Error&&'status' in error?error.message:'Invalid execution settings or unavailable workspace.'} as const;
  }
}

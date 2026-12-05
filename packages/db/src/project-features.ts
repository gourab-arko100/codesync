import {and,eq,ne} from 'drizzle-orm';
import {canWrite} from '@codesync/shared';
import {membership,type Transaction} from './index.ts';
import {members,projects} from './schema.ts';

export class ProjectFeatureError extends Error {
  constructor(message:string,readonly status=400){super(message);}
}
export async function projectScope(tx:Transaction,project:string,user:string,mode:'read'|'write'|'owner'){
  const [row]=await tx.select().from(projects).where(eq(projects.id,project)).for(mode==='read'?'share':'update');
  const role=row&&await membership(project,user,tx);
  if(!row||!role)throw new ProjectFeatureError('Project unavailable.',404);
  if(mode==='owner'&&role!=='owner')throw new ProjectFeatureError('Project owner access required.',403);
  if(mode==='write'&&!canWrite(role))throw new ProjectFeatureError('Project editor access required.',403);
  if(mode!=='read'&&row.archivedAt)throw new ProjectFeatureError('Restore this archived project before making changes.',409);
  return {project:row,role};
}

/** The caller holds the project write lock while checking and replacing source. */
export async function assertExclusiveSourceReplacement(tx:Transaction,project:string,user:string){
  const [otherWriter]=await tx.select({user:members.user}).from(members)
    .where(and(eq(members.project,project),ne(members.user,user),ne(members.role,'viewer'))).limit(1);
  if(otherWriter)throw new ProjectFeatureError('This shared project may contain unsaved edits. Restore to a new path or import without replacing files.',409);
}

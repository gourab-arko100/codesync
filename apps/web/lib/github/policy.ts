import {eq} from 'drizzle-orm';
import {audit,githubPolicy,PlatformError,platformActor,type Transaction} from '@codesync/db';

export async function githubPolicyEnabled(tx:Transaction,lock=false){
  const query=tx.select({enabled:githubPolicy.enabled}).from(githubPolicy).where(eq(githubPolicy.id,1));
  const [row]=await (lock?query.for('share'):query);
  return row?.enabled===true;
}
export async function requireGithubEnabled(tx:Transaction){
  if(!await githubPolicyEnabled(tx,true))throw new PlatformError('GitHub operations are paused by an administrator.',503);
}
export async function setGithubPolicy(tx:Transaction,user:string,enabled:boolean,reason:string){
  await platformActor(tx,user,'administrator');
  await tx.insert(githubPolicy).values({id:1,enabled}).onConflictDoUpdate({target:githubPolicy.id,set:{enabled}});
  await audit(tx,user,'github.policy','platform','github',reason);
}

import {and,asc,count,desc,eq,inArray,isNull,max,sql} from 'drizzle-orm';
import type {z} from 'zod';
import type {taskCommand} from '@codesync/shared';
import type {Transaction} from './index.ts';
import {activity,files,members,taskAssignments,taskComments,taskDependencies,taskFiles,taskItems,tasks,users} from './schema.ts';
import {ProjectFeatureError,projectScope} from './project-features.ts';
export type TaskCommand=z.infer<typeof taskCommand>;
type Fields=Extract<TaskCommand,{type:'create'}>['fields'];

export function wouldCycle(edges:{task:string;prerequisite:string}[],task:string,prerequisite:string) {
  const seen=new Set<string>();
  const queue=[prerequisite];
  while(queue.length){
    const item=queue.pop()!;
    if(item===task)return true;
    if(seen.has(item))continue;
    seen.add(item);
    for(const edge of edges)if(edge.task===item)queue.push(edge.prerequisite);
  }
  return false;
}

async function validAssignments(tx:Transaction,project:string,ids:string[]){
  const values=[...new Set(ids)];
  if(!values.length)return values;
  const rows=await tx.select({id:members.user}).from(members).innerJoin(users,eq(users.id,members.user))
    .where(and(eq(members.project,project),inArray(members.user,values),isNull(users.disabledAt)));
  if(rows.length!==values.length)throw new ProjectFeatureError('Assignees must be active project members.',409);
  return values;
}

export async function taskRow(tx:Transaction,project:string,task:string){
  const [row]=await tx.select().from(tasks).where(and(eq(tasks.project,project),eq(tasks.id,task)));
  if(!row)throw new ProjectFeatureError('Task unavailable.',404);
  return row;
}
async function fileLink(tx:Transaction,project:string,task:string,file:string,startLine?:number,endLine?:number){
  if(endLine!==undefined&&(startLine===undefined||endLine<startLine))throw new ProjectFeatureError('Choose a valid line range.');
  const [row]=await tx.select({path:files.path}).from(files).where(and(eq(files.project,project),eq(files.id,file),isNull(files.deletedAt)));
  if(!row)throw new ProjectFeatureError('Project file unavailable.',404);
  const [quota]=await tx.select({total:count()}).from(taskFiles).where(eq(taskFiles.task,task));
  if(quota.total>=30)throw new ProjectFeatureError('A task can link up to 30 files.',413);
  await tx.insert(taskFiles).values({task,file,path:row.path,startLine,endLine});
}
async function nextPosition(tx:Transaction,project:string,status:(typeof tasks.$inferSelect)['status']){
  const [place]=await tx.select({last:max(tasks.position)}).from(tasks)
    .where(and(eq(tasks.project,project),eq(tasks.status,status),isNull(tasks.archivedAt),isNull(tasks.deletedAt)));
  return (place.last??0)+1;
}

async function createTask(tx:Transaction,project:string,user:string,fields:Fields){
  const [quota]=await tx.select({total:count()}).from(tasks).where(eq(tasks.project,project));
  if(quota.total>=400)throw new ProjectFeatureError('This project has reached its 400-task limit.',413);
  const {assignees,...values}=fields;
  const people=await validAssignments(tx,project,assignees);
  const position=await nextPosition(tx,project,'todo');
  const [row]=await tx.insert(tasks).values({...values,labels:[...new Set(values.labels)],project,creator:user,position}).returning();
  if(people.length)await tx.insert(taskAssignments).values(people.map(person=>({task:row.id,user:person})));
  return row;
}
async function prerequisites(tx:Transaction,project:string,task:string){
  return tx.select({id:tasks.id,status:tasks.status,deletedAt:tasks.deletedAt}).from(taskDependencies)
    .innerJoin(tasks,and(eq(tasks.id,taskDependencies.prerequisite),eq(tasks.project,project))).where(eq(taskDependencies.task,task));
}
async function moveTask(tx:Transaction,project:string,current:typeof tasks.$inferSelect,command:Extract<TaskCommand,{type:'move'}>){
  if(command.status==='done'&&current.status!=='done'&&(await prerequisites(tx,project,current.id)).some(row=>row.status!=='done'||row.deletedAt))
    throw new ProjectFeatureError('Complete all prerequisites before completing this task.',409);
  if(command.before===current.id&&command.status===current.status)return false;
  const column=await tx.select({id:tasks.id}).from(tasks).where(and(eq(tasks.project,project),eq(tasks.status,command.status),isNull(tasks.archivedAt),isNull(tasks.deletedAt)))
    .orderBy(asc(tasks.position),asc(tasks.createdAt),asc(tasks.id));
  const order=column.filter(item=>item.id!==current.id).map(item=>item.id);
  const at=command.before?order.indexOf(command.before):order.length;
  if(at<0)throw new ProjectFeatureError('The drop target moved. Refresh and try again.',409);
  order.splice(at,0,current.id);
  const changed=command.status!==current.status;
  const now=new Date();
  await tx.update(tasks).set({status:command.status,updatedAt:now,
    ...(changed?{completedAt:command.status==='done'?now:null,firstCompletedAt:command.status==='done'?(current.firstCompletedAt??now):current.firstCompletedAt}:{}),
  }).where(eq(tasks.id,current.id));
  await tx.execute(sql`update tasks as target set position=rank.position from (values ${sql.join(order.map((id,i)=>sql`(${id}::uuid,${i+1}::int)`),sql`, `)}) rank(id,position) where target.id=rank.id`);
  return changed&&command.status==='done'&&!current.firstCompletedAt;
}
export async function changeTask(tx:Transaction,project:string,user:string,command:TaskCommand){
  await projectScope(tx,project,user,'write');
  let id:string,title:string,kind='task.'+command.type,detail:string|undefined;
  if(command.type==='create'){
    const row=await createTask(tx,project,user,command.fields);
    id=row.id;title=row.title;
    if(command.reference)await fileLink(tx,project,id,command.reference,command.startLine,command.endLine);
  }else{
    const row=await taskRow(tx,project,command.task);
    id=row.id;title=row.title;
    if(row.deletedAt&&command.type!=='restore')throw new ProjectFeatureError('Restore this task before editing.',409);
    if(row.archivedAt&&!['archive','delete','restore'].includes(command.type))throw new ProjectFeatureError('Unarchive this task before editing.',409);
    switch(command.type){
      case 'edit': {
        const {assignees,...fields}=command.fields;
        const people=await validAssignments(tx,project,assignees);
        const prior=await tx.select({user:taskAssignments.user}).from(taskAssignments).where(eq(taskAssignments.task,id));
        const removed=prior.map(item=>item.user).filter(person=>!people.includes(person));
        const added=people.filter(person=>!prior.some(item=>item.user===person));
        if(removed.length)await tx.delete(taskAssignments).where(and(eq(taskAssignments.task,id),inArray(taskAssignments.user,removed)));
        if(added.length)await tx.insert(taskAssignments).values(added.map(person=>({task:id,user:person})));
        await tx.update(tasks).set({...fields,labels:[...new Set(fields.labels)],updatedAt:new Date()}).where(eq(tasks.id,id));
        if(prior.map(item=>item.user).sort().join()!==[...people].sort().join())kind='task.assignment';
        title=fields.title;
        break;
      }
      case 'move': {
        const first=await moveTask(tx,project,row,command);
        if(first)kind='task.complete';
        else if(row.status===command.status)kind='task.reorder';
        else if(command.status==='review')kind='task.review';
        detail=row.status+' → '+command.status;
        break;
      }
      case 'duplicate': {
        const copy=await createTask(tx,project,user,{title:row.title.slice(0,95)+' copy',description:row.description,
          priority:row.priority as Fields['priority'],deadline:row.deadline,labels:row.labels,category:row.category,assignees:[]});
        const items=await tx.select().from(taskItems).where(eq(taskItems.task,id));
        if(items.length)await tx.insert(taskItems).values(items.map(item=>({task:copy.id,kind:item.kind,title:item.title})));
        id=copy.id;title=copy.title;
        break;
      }
      case 'archive': {
        const position=!command.enabled&&row.archivedAt?await nextPosition(tx,project,row.status):row.position;
        await tx.update(tasks).set({archivedAt:command.enabled?new Date():null,position,updatedAt:new Date()}).where(eq(tasks.id,id));
        break;
      }
      case 'delete':
        await tx.update(tasks).set({deletedAt:new Date(),updatedAt:new Date()}).where(eq(tasks.id,id));break;
      case 'restore': {
        if(!row.deletedAt)throw new ProjectFeatureError('Task is not in Trash.',409);
        const position=row.archivedAt?row.position:await nextPosition(tx,project,row.status);
        await tx.update(tasks).set({deletedAt:null,position,updatedAt:new Date()}).where(eq(tasks.id,id));
        break;
      }
      case 'comment': {
        const [quota]=await tx.select({total:count()}).from(taskComments).where(eq(taskComments.task,id));
        if(quota.total>=300)throw new ProjectFeatureError('Comment limit reached.',413);
        await tx.insert(taskComments).values({task:id,author:user,body:command.body});break;
      }
      case 'add-item': {
        const [quota]=await tx.select({total:count()}).from(taskItems).where(eq(taskItems.task,id));
        if(quota.total>=80)throw new ProjectFeatureError('A task can have up to 80 checklist items and subtasks.',413);
        await tx.insert(taskItems).values({task:id,kind:command.kind,title:command.title});break;
      }
      case 'item':
        if(command.remove)await tx.delete(taskItems).where(and(eq(taskItems.task,id),eq(taskItems.id,command.item)));
        else if(command.checked!==undefined)await tx.update(taskItems).set({checked:command.checked}).where(and(eq(taskItems.task,id),eq(taskItems.id,command.item)));
        break;
      case 'dependency': {
        const link=and(eq(taskDependencies.task,id),eq(taskDependencies.prerequisite,command.prerequisite));
        if(!command.enabled){await tx.delete(taskDependencies).where(link);break;}
        const other=await taskRow(tx,project,command.prerequisite);
        if(other.deletedAt)throw new ProjectFeatureError('Choose a prerequisite that is not deleted.');
        if(row.status==='done'&&other.status!=='done')throw new ProjectFeatureError('Reopen this task before adding an incomplete prerequisite.',409);
        const edges=await tx.select().from(taskDependencies).innerJoin(tasks,and(eq(tasks.id,taskDependencies.task),eq(tasks.project,project)));
        if(edges.filter(edge=>edge.task_dependencies.task===id).length>=30)throw new ProjectFeatureError('Dependency limit reached.',413);
        if(wouldCycle(edges.map(edge=>edge.task_dependencies),id,other.id))throw new ProjectFeatureError('This dependency would create a cycle.',409);
        await tx.insert(taskDependencies).values({task:id,prerequisite:other.id}).onConflictDoNothing();break;
      }
      case 'link-file':
        await fileLink(tx,project,id,command.file,command.startLine,command.endLine);break;
      case 'unlink-file':
        await tx.delete(taskFiles).where(and(eq(taskFiles.task,id),eq(taskFiles.id,command.link)));break;
    }
  }
  await tx.insert(activity).values({project,actor:user,kind,subject:detail?title+' · '+detail:title,task:id});
  return {id};
}
export async function taskActivity(tx:Transaction,project:string,task:string){
  return tx.select({id:activity.id,kind:activity.kind,subject:activity.subject,at:activity.createdAt,name:users.name}).from(activity)
    .innerJoin(users,eq(users.id,activity.actor)).where(and(eq(activity.project,project),eq(activity.task,task)))
    .orderBy(desc(activity.createdAt),desc(activity.id)).limit(40);
}

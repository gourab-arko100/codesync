'use server';

import { createHash, randomBytes } from 'node:crypto';
import { and, count, eq, gt, inArray, isNull, isNotNull, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import * as Y from 'yjs';
import { activity, assets, assertExclusiveSourceReplacement, database, files, folders, invites, members, membership, sendChat, projects, changeTask, ProjectFeatureError, snapshotEntries, taskAttachments, submissions, users } from '@codesync/db';
import { canWrite, columns, filePath, id, pathConflict, validTreePath, parentPaths, messageInput, newProjectInput, textLimit, title } from '@codesync/shared';
import {starterFiles} from './project-templates';
import { session } from './session';
import {cleanupUncommitted} from './blob-assets';
import { bulkFiles,restoreFiles, ensureParents, folderOperation, mutateFolder, treeState } from './project-tree';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

async function actor() {
  const user = await session();
  if (!user) throw new Error('Account unavailable');
  return user.id;
}

const operation = z.discriminatedUnion('type', [
  folderOperation,
  z.object({type:z.literal('trash.purge'),id,kind:z.enum(['folder','file'])}),
  z.object({type:z.literal('member.transfer'),user:z.string().min(1).max(128)}),
  z.object({type:z.literal('member.leave')}),
  z.object({type: z.literal('file.create'), path: filePath}),
  z.object({type: z.literal('file.rename'), file: id, path: filePath}),
  z.object({type:z.literal('file.bulkOrganize'),ids:z.array(id).min(1).max(150),destination:z.union([z.literal(''),filePath]),operation:z.enum(['move','duplicate'])}),
  z.object({type:z.literal('file.bulkRestore'),ids:z.array(id).min(1).max(150)}),
  z.object({type:z.literal('file.bulkDelete'),ids:z.array(id).min(1).max(150)}),
  z.object({type: z.literal('file.delete'), file: id}),
  z.object({type: z.literal('file.restore'), file: id, path: filePath}),
  z.object({type: z.literal('file.duplicate'), file: id, path: filePath}),
  z.object({type: z.literal('file.upload'), path: filePath, text: z.string().max(textLimit)}),
  z.object({type: z.literal('member.role'), user: z.string().min(1).max(128), role: z.enum(['editor','viewer'])}),
  z.object({type: z.literal('invite.revoke'), hash: z.string().regex(/^[0-9a-f]{64}$/)}),
  z.object({type: z.literal('task.create'), title}),
  z.object({type: z.literal('task.move'), task: id, status: z.enum(columns)}),
  z.object({type: z.literal('task.delete'), task: id}),
  z.object({type: z.literal('invite.create'), role: z.enum(['editor', 'viewer'])}),
  z.object({type: z.literal('member.remove'), user: z.string().min(1).max(128)}),
]);

export async function createProject(input: unknown) {
  const {template,...values} = newProjectInput.parse(input);
  const user = await actor();
  const project = await database().transaction(async tx => {
    await tx.select({id: users.id}).from(users).where(eq(users.id, user)).for('update');
    const [quota] = await tx.select({total: count()}).from(members).where(and(eq(members.user, user), eq(members.role, 'owner')));
    if (quota.total >= 30) throw new Error('Project limit reached');
    const [row] = await tx.insert(projects).values({...values,deadline:values.deadline||null,language:values.language==='Mixed'&&template!=='Blank'?(template==='Website'?'HTML':template):values.language}).returning({id: projects.id});
    await tx.insert(members).values({project: row.id, user, role: 'owner'});
    const starters=starterFiles(template,values.name);
    await ensureParents(tx,row.id,starters.map(([path])=>path));
    await tx.insert(files).values(starters.map(([path,text])=>{
      const doc=new Y.Doc();
      try{doc.getText('content').insert(0,text);return {project:row.id,path,state:Buffer.from(Y.encodeStateAsUpdate(doc))};}
      finally{doc.destroy();}
    }));
    return row.id;
  });
  redirect('/workspace/' + project);
}

export async function mutateProject(projectArg: unknown, input: unknown) {
  const project = id.parse(projectArg);
  const op = operation.parse(input);
  const user = await actor();
  const retired:string[]=[];
  const result = await database().transaction(async tx => {
    const [locked] = await tx.select({id:projects.id,archivedAt:projects.archivedAt}).from(projects).where(eq(projects.id, project)).for('update');
    const role = locked && await membership(project, user, tx);
    if (!role || (!canWrite(role) && op.type!=='member.leave')) throw new Error('Edit access required');
    if(locked.archivedAt && /^(file|folder|task|trash)\./.test(op.type))return {error:'Restore this archived project before editing.'};
    if(op.type==='file.delete'||op.type==='file.bulkDelete'||op.type==='folder.delete'){
      try{await assertExclusiveSourceReplacement(tx,project,user);}
      catch(error){
        if(error instanceof ProjectFeatureError)return {error:'This shared project may contain unsaved edits. Moving live files to Trash is blocked.'};
        throw error;
      }
    }
    const fileFilter = (file: string) => and(eq(files.id, file), eq(files.project, project), isNull(files.deletedAt));
    let relatedFile:string|undefined;
    let subject: string;
    switch (op.type) {
      case 'trash.purge': {
        if(role!=='owner')throw new Error('Owner access required');
        const dir=op.kind==='folder'?await tx.query.folders.findFirst({where:and(eq(folders.project,project),eq(folders.id,op.id),isNotNull(folders.deletedAt))}):null;
        if(op.kind==='folder'&&!dir?.trashGroup)return {error:'Trash folder unavailable.'};
        const filter=dir?.trashGroup?eq(files.trashGroup,dir.trashGroup):and(eq(files.id,op.id),isNull(files.trashGroup));
        const deleted=await tx.delete(files).where(and(eq(files.project,project),isNotNull(files.deletedAt),filter)).returning({asset:files.asset});
        if(dir?.trashGroup)await tx.delete(folders).where(and(eq(folders.project,project),eq(folders.trashGroup,dir.trashGroup)));
        else if(!deleted.length)return {error:'Trash file unavailable.'};
        for(const asset of new Set(deleted.flatMap(row=>row.asset?[row.asset]:[]))) {
          const linked=await tx.query.files.findFirst({columns:{id:true},where:eq(files.asset,asset)});
          const retained=await tx.query.snapshotEntries.findFirst({columns:{id:true},where:eq(snapshotEntries.asset,asset)});
          const attachment=await tx.query.taskAttachments.findFirst({columns:{id:true},where:eq(taskAttachments.asset,asset)});
          const packaged=await tx.query.submissions.findFirst({columns:{id:true},where:eq(submissions.asset,asset)});
          if(!linked&&!retained&&!attachment&&!packaged){
            const [removed]=await tx.delete(assets).where(and(eq(assets.id,asset),eq(assets.project,project))).returning({url:assets.url});
            if(removed)retired.push(removed.url);
          }
        }
        subject='Trash entry permanently removed';
        break;
      }
      case 'folder.create':
      case 'folder.move':
      case 'folder.duplicate':
      case 'folder.delete':
      case 'folder.restore': {
        const outcome = await mutateFolder(tx,project,op);
        if (!outcome.subject) return {error:outcome.error};
        subject=outcome.subject;
        break;
      }
      case 'member.leave': {
        if (role==='owner') return {error:'Transfer ownership before leaving.'};
        await tx.delete(members).where(and(eq(members.project,project),eq(members.user,user)));
        subject='Project member left';
        break;
      }
      case 'member.transfer': {
        if (role!=='owner' || user===op.user) throw new Error('Owner access required');
        await tx.select({id:users.id}).from(users).where(eq(users.id,op.user)).for('update');
        const next = await membership(project,op.user,tx);
        if (!next || next==='owner') return {error:'Choose an active editor or viewer.'};
        const [quota] = await tx.select({total:count()}).from(members).where(and(eq(members.user,op.user),eq(members.role,'owner')));
        if (quota.total>=30) return {error:'The new owner has reached their project limit.'};
        await tx.update(members).set({role:'editor'}).where(and(eq(members.project,project),eq(members.user,user)));
        await tx.update(members).set({role:'owner'}).where(and(eq(members.project,project),eq(members.user,op.user)));
        subject='Project ownership transferred';
        break;
      }
      case 'file.restore':
      case 'file.duplicate':
      case 'file.upload':
      case 'file.create': {
        const [quota] = await tx.select({total: count()}).from(files).where(and(eq(files.project, project),isNull(files.deletedAt)));
        if (quota.total >= 150) throw new Error('File limit reached');
        const active = await treeState(tx,project);
        if (!validTreePath(op.path) || pathConflict(active.entries,{kind:'file',path:op.path})) return {error:'That file path is invalid or occupied.'};
        if (active.directories.length+parentPaths(op.path).filter(path=>!active.directories.some(folder=>folder.path===path)).length>350) return {error:'Folder limit reached.'};
        let state: Buffer | null = null;
        let asset: string | null = null;
        let lineage:string|null=null;
        if (op.type === 'file.restore' || op.type === 'file.duplicate') {
          const filter = op.type === 'file.restore'
            ? and(eq(files.id, op.file), eq(files.project, project), isNotNull(files.deletedAt), isNull(files.trashGroup))
            : fileFilter(op.file);
          const [source] = await tx.select({state:files.state,asset:files.asset,lineage:files.lineage,id:files.id}).from(files).where(filter).for('update');
          if (!source) return {error:'The source file is no longer available.'};
          state = source.state;
          asset = source.asset;
          if(op.type==='file.restore')lineage=source.lineage??source.id;
        } else if (op.type === 'file.upload') {
          if (Buffer.byteLength(op.text) > textLimit) return {error:'The text file exceeds 128 KiB.'};
          const doc = new Y.Doc();
          try {
            doc.getText('content').insert(0, op.text);
            state = Buffer.from(Y.encodeStateAsUpdate(doc));
          } finally { doc.destroy(); }
        }
        await ensureParents(tx,project,[op.path]);
        const [file] = await tx.insert(files).values({project, path: op.path, state, asset,lineage}).onConflictDoNothing().returning({id:files.id,path:files.path});
        if (file && op.type === 'file.restore') await tx.delete(files).where(and(eq(files.id, op.file),eq(files.project, project),isNotNull(files.deletedAt)));
        if (!file) return {error: 'That path already exists.'};
        subject = file.path;
        relatedFile=file.id;
        break;
      }
      case 'file.rename': {
        const active = await treeState(tx,project);
        if (!validTreePath(op.path) || pathConflict(active.entries.filter(row=>row.id!==op.file),{kind:'file',path:op.path})) return {error:'That file path is invalid or occupied.'};
        if (active.directories.length+parentPaths(op.path).filter(path=>!active.directories.some(folder=>folder.path===path)).length>350) return {error:'Folder limit reached.'};
        if (!active.documents.some(file=>file.id===op.file)) return {error:'File unavailable.'};
        await ensureParents(tx,project,[op.path]);
        const [file] = await tx.update(files).set({path: op.path,updatedAt:new Date()}).where(fileFilter(op.file)).returning();
        if (!file) throw new Error('File unavailable');
        subject = file.path;
        break;
      }
      case 'file.bulkOrganize': {
        const result=await bulkFiles(tx,project,op.ids,op.destination,op.operation);
        if(!result.subject)return {error:result.error};
        subject=result.subject;
        break;
      }
      case 'file.bulkRestore': {
        const result=await restoreFiles(tx,project,op.ids);
        if(!result.subject)return {error:result.error};
        subject=result.subject;break;
      }
      case 'file.bulkDelete': {
        const ids=[...new Set(op.ids)];
        const active=await treeState(tx,project);
        if (!ids.every(id=>active.documents.some(row=>row.id===id))) return {error:'One or more files are unavailable.'};
        const [trash]=await tx.select({total:count()}).from(files).where(and(eq(files.project,project),isNotNull(files.deletedAt)));
        if(trash.total+ids.length>150) return {error:'Trash does not have room for these files.'};
        await tx.update(files).set({deletedAt:new Date()}).where(and(eq(files.project,project),inArray(files.id,ids)));
        subject=ids.length+' files';
        break;
      }
      case 'file.delete': {
        const [trash] = await tx.select({total:count()}).from(files).where(and(eq(files.project,project),isNotNull(files.deletedAt)));
        if (trash.total >= 150) return {error:'Trash is full. Restore a file before deleting another.'};
        const [file] = await tx.update(files).set({deletedAt:new Date()}).where(fileFilter(op.file)).returning({path: files.path});
        if (!file) throw new Error('File unavailable');
        subject = file.path;
        break;
      }
      case 'task.create':
      case 'task.move':
      case 'task.delete': {
        try {
          if(op.type==='task.create')await changeTask(tx,project,user,{type:'create',fields:{title:op.title,description:'',priority:'Medium',deadline:null,category:'',labels:[],assignees:[]}});
          if(op.type==='task.move')await changeTask(tx,project,user,{type:'move',task:op.task,status:op.status});
          if(op.type==='task.delete')await changeTask(tx,project,user,{type:'delete',task:op.task});
        } catch(error) {
          if(error instanceof ProjectFeatureError)return {error:error.message};
          throw error;
        }
        return {};
      }
      case 'invite.create': {
        if (role !== 'owner') throw new Error('Owner access required');
        const [quota] = await tx.select({total: count()}).from(invites)
          .where(and(eq(invites.project, project), gt(invites.expiresAt, new Date())));
        if (quota.total >= 20) throw new Error('Invitation limit reached');
        const token = randomBytes(32).toString('base64url');
        await tx.insert(invites).values({project, hash: hash(token), role: op.role, expiresAt: new Date(Date.now() + 86400000)});
        return {token};
      }
      case 'invite.revoke': {
        if (role !== 'owner') throw new Error('Owner access required');
        await tx.delete(invites).where(and(eq(invites.project, project), eq(invites.hash, op.hash)));
        subject = 'Invitation';
        break;
      }
      case 'member.role': {
        if (role !== 'owner' || user === op.user) throw new Error('Owner access required');
        const [updated] = await tx.update(members).set({role:op.role})
          .where(and(eq(members.project,project),eq(members.user,op.user),sql`role <> 'owner'`)).returning({user:members.user});
        if (!updated) return {error:'The member is unavailable.'};
        subject = 'Project member';
        break;
      }
      case 'member.remove': {
        if (role !== 'owner' || user === op.user) throw new Error('Owner access required');
        await tx.delete(members).where(and(eq(members.project, project), eq(members.user, op.user),sql`role <> 'owner'`));
        subject = 'Project member';
        break;
      }
    }
    await tx.insert(activity).values({project, actor: user, kind: op.type, subject,file:relatedFile??('file' in op?op.file:undefined)});
    return {};
  });
  if(retired.length)await cleanupUncommitted(retired);
  revalidatePath('/workspace/' + project);
  return result;
}

export async function acceptInvite(tokenArg: unknown) {
  const token = z.string().regex(/^[\w-]{43}$/).parse(tokenArg);
  const user = await actor();
  const project = await database().transaction(async tx => {
    const where = and(eq(invites.hash, hash(token)), gt(invites.expiresAt, new Date()));
    const [candidate] = await tx.select().from(invites).where(where);
    if (!candidate) return null;
    const [scope]=await tx.select({quarantined:projects.quarantinedAt,archived:projects.archivedAt}).from(projects).where(eq(projects.id,candidate.project)).for('update');
    if(!scope||scope.quarantined||scope.archived)return null;
    const [invite] = await tx.delete(invites).where(where).returning();
    if (!invite || invite.role === 'owner') return null;
    const [quota] = await tx.select({total: count()}).from(members).where(eq(members.project, invite.project));
    if (quota.total >= 20) throw new Error('Membership limit reached');
    await tx.insert(members).values({project: invite.project, user, role: invite.role}).onConflictDoNothing();
    return invite.project;
  });
  if (project) redirect('/workspace/' + project);
  return {error: 'This invitation has expired or has already been used.'};
}

export async function sendMessage(input: unknown) {
  const values=messageInput.parse(input);
  const user=await actor();
  await database().transaction(tx=>sendChat(tx,user,{conversation:values.project,nonce:values.nonce,body:values.body,attachments:[]}));
  revalidatePath('/workspace/' + values.project);
}

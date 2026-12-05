'use server';

import {and,count,desc,eq,gte,ilike,isNull,or,sql} from 'drizzle-orm';
import {z} from 'zod';
import {
  abuseReports,activeAnnouncements,activity,announcements,assets,audit,database,files,folders,maintenanceRuns,members,membership,
  messageAttachments,messages,moderateAccount,moderateProject,noticeDestination,noticeFeed,notificationKinds,notificationMutes,
  notifications,notificationSettings,platformActor,platformAudit,PlatformError,platformRoles,projects,
  projectSnapshots,recoverProjectOwner,setPlatformRole,tasks,trustedAdministrators,users,type Transaction,
} from '@codesync/db';
import {id,userKey} from '@codesync/shared';
import {session} from './session';

const pageNumber=z.number().int().min(1).max(400);
const reason=z.string().trim().min(5).max(500);
async function authenticated<T>(operation:(tx:Transaction,user:string)=>Promise<T>){
  const account=await session();
  if(!account)return {error:'Account unavailable.'} as const;
  try{return {data:await database().transaction(tx=>operation(tx,account.id))} as const;}
  catch(error){
    if(error instanceof PlatformError)return {error:error.message} as const;
    if(error instanceof z.ZodError)return {error:'Check the supplied values and try again.'} as const;
    console.error('Platform request failed',error instanceof Error?error.name:'Unknown');
    return {error:'The request could not be completed.'} as const;
  }
}

export async function loadNotices(page:number,category:string,unread:boolean){
  return authenticated(async(tx,user)=>noticeFeed(tx,user,pageNumber.parse(page),z.union([z.literal(''),z.enum(notificationKinds)]).parse(category),unread));
}
export async function noticePreferences(){
  return authenticated(async(tx,user)=>{
    await platformActor(tx,user);
    const [values,mutes,choices,news]=await Promise.all([
      tx.select().from(notificationSettings).where(eq(notificationSettings.user,user)),
      tx.select({project:notificationMutes.project}).from(notificationMutes).where(eq(notificationMutes.user,user)),
      tx.select({id:projects.id,name:projects.name}).from(members).innerJoin(projects,eq(projects.id,members.project))
        .where(and(eq(members.user,user),isNull(projects.quarantinedAt))).orderBy(projects.name).limit(100),
      activeAnnouncements(tx),
    ]);
    return {settings:values[0],muted:mutes.map(row=>row.project),projects:choices,announcements:values[0]?.disabled.includes('system')?news.filter(item=>item.severity==='critical'):news};
  });
}
const noticeCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('open'),notice:id}),
  z.object({type:z.literal('state'),ids:z.array(id).min(1).max(100),action:z.enum(['read','unread','dismiss'])}),
  z.object({type:z.literal('read-all')}),
  z.object({type:z.literal('mute'),project:id,enabled:z.boolean()}),
  z.object({type:z.literal('preferences'),disabled:z.array(z.enum(notificationKinds)).max(8),reminderDays:z.number().int().min(1).max(30),
    desktop:z.boolean(),quietStart:z.number().int().min(0).max(23).nullable(),quietEnd:z.number().int().min(0).max(23).nullable()}),
]);
export async function changeNotice(input:unknown){
  return authenticated(async(tx,user)=>{
    await platformActor(tx,user);
    const command=noticeCommand.parse(input);
    const mine=and(eq(notifications.recipient,user),isNull(notifications.dismissedAt));
    const now=new Date();
    if(command.type==='open'){
      const href=await noticeDestination(tx,user,command.notice);
      await tx.update(notifications).set({readAt:now}).where(and(mine,eq(notifications.id,command.notice)));
      return href;
    }
    if(command.type==='read-all')await tx.update(notifications).set({readAt:now}).where(and(mine,isNull(notifications.readAt)));
    if(command.type==='state'){
      const set=command.action==='dismiss'?{dismissedAt:now}:{readAt:command.action==='read'?now:null};
      await tx.update(notifications).set(set).where(and(mine,or(...command.ids.map(value=>eq(notifications.id,value)))));
    }
    if(command.type==='mute'){
      if(!await membership(command.project,user,tx))throw new PlatformError('Project unavailable.',404);
      if(command.enabled)await tx.insert(notificationMutes).values({user,project:command.project}).onConflictDoNothing();
      else await tx.delete(notificationMutes).where(and(eq(notificationMutes.user,user),eq(notificationMutes.project,command.project)));
    }
    if(command.type==='preferences'){
      const values={disabled:[...new Set(command.disabled.filter(value=>value!=='security'))],reminderDays:command.reminderDays,
        desktop:command.desktop,quietStart:command.quietStart,quietEnd:command.quietEnd};
      await tx.insert(notificationSettings).values({user,...values}).onConflictDoUpdate({target:notificationSettings.user,set:values});
    }
    return 'ok';
  });
}

const adminCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('role'),target:userKey,role:z.enum(platformRoles),reason}),
  z.object({type:z.literal('account'),target:userKey,operation:z.enum(['suspend','restore','restrict','unrestrict']),hours:z.number().int().min(1).max(720).optional(),reason}),
  z.object({type:z.literal('project'),project:id,quarantine:z.boolean(),reason}),
  z.object({type:z.literal('recover-owner'),project:id,target:userKey,reason}),
  z.object({type:z.literal('report-measure'),report:id,action:z.enum(['warn','restrict']),reason}),
  z.object({type:z.literal('report'),report:id,status:z.enum(['open','review','resolved','dismissed']),priority:z.enum(['normal','high']),assign:z.boolean(),reason}),
  z.object({type:z.literal('evidence'),report:id,reason}),
  z.object({type:z.literal('announcement'),title:z.string().trim().min(1).max(120),body:z.string().trim().min(1).max(2000),severity:z.enum(['info','warning','critical']),publish:z.boolean(),expiry:z.iso.date().nullable()}),
  z.object({type:z.literal('announcement-state'),announcement:id,status:z.enum(['published','archived']),reason}),
]);
export async function changePlatform(input:unknown){
  return authenticated(async(tx,user)=>{
    const op=adminCommand.parse(input);
    await platformActor(tx,user,'moderator');
    await tx.select({id:users.id}).from(users).where(eq(users.id,user)).for('update');
    await platformActor(tx,user,'moderator');
    const [volume]=await tx.select({total:count()}).from(platformAudit)
      .where(and(eq(platformAudit.actor,user),gte(platformAudit.createdAt,new Date(Date.now()-60000))));
    if(volume.total>=30)throw new PlatformError('Too many administrative actions.',429);
    if(op.type==='role')await setPlatformRole(tx,user,op.target,op.role,op.reason);
    if(op.type==='account')await moderateAccount(tx,user,op.target,op.operation,op.reason,op.hours);
    if(op.type==='project')await moderateProject(tx,user,op.project,op.quarantine,op.reason);
    if(op.type==='recover-owner')await recoverProjectOwner(tx,user,op.project,op.target,op.reason);
    if(op.type==='report'||op.type==='evidence'||op.type==='report-measure'){
      const [report]=await tx.select().from(abuseReports).where(eq(abuseReports.id,op.report)).for('update');
      if(!report)throw new PlatformError('Report unavailable.',404);
      if(op.type==='evidence'){
        await audit(tx,user,'report.evidence','report',report.id,op.reason);
        return report.evidence??'No evidence captured.';
      }
      if(op.type==='report-measure'){
        let target=report.kind==='profile'?report.target:undefined;
        if(report.kind==='message')target=(await tx.select({id:messages.author}).from(messages).where(eq(messages.id,report.target)))[0]?.id;
        if(report.kind==='attachment')target=(await tx.select({id:messageAttachments.user}).from(messageAttachments).where(eq(messageAttachments.id,report.target)))[0]?.id;
        if(!target||target===user)throw new PlatformError('A separate account subject is unavailable.',409);
        const actor=await platformActor(tx,user,'moderator');
        const [subject]=await tx.select({role:users.platformRole}).from(users).where(and(eq(users.id,target),isNull(users.disabledAt)));
        if(!subject||trustedAdministrators().has(target)||platformRoles.indexOf(subject.role)>=platformRoles.indexOf(actor.role))throw new PlatformError('Your role cannot moderate this account.',403);
        if(op.action==='restrict')await moderateAccount(tx,user,target,'restrict',op.reason,24);
        const entry=await audit(tx,user,'report.'+op.action,'report',report.id,op.reason);
        if(op.action==='warn')await tx.insert(notifications).values({recipient:target,key:'warning:'+entry,category:'security',event:'security.warning'});
        return 'ok';
      }
      await tx.update(abuseReports).set({status:op.status,priority:op.priority,updatedAt:new Date(),
        ...(op.assign?{assignee:user}:{}),resolution:op.reason}).where(eq(abuseReports.id,report.id));
      await audit(tx,user,'report.'+op.status,'report',report.id,op.reason);
    }
    if(op.type==='announcement'||op.type==='announcement-state'){
      await platformActor(tx,user,'administrator');
      if(op.type==='announcement'){
        const [row]=await tx.insert(announcements).values({author:user,title:op.title,body:op.body,severity:op.severity,status:op.publish?'published':'draft',
          publishedAt:op.publish?new Date():null,expiresAt:op.expiry?new Date(op.expiry+'T23:59:59Z'):null}).returning({id:announcements.id});
        await audit(tx,user,op.publish?'announcement.publish':'announcement.draft','announcement',row.id,'');
      }else{
        const [row]=await tx.update(announcements).set({status:op.status,...(op.status==='published'?{publishedAt:new Date()}:{})})
          .where(eq(announcements.id,op.announcement)).returning({id:announcements.id});
        if(!row)throw new PlatformError('Announcement unavailable.',404);
        await audit(tx,user,'announcement.'+op.status,'announcement',row.id,op.reason);
      }
    }
    return 'ok';
  });
}

async function realtimeHealth(){
  if(!process.env.NEXT_PUBLIC_WS_URL)return 'Unconfigured';
  try{
    const health=new URL('/health',process.env.NEXT_PUBLIC_WS_URL);
    if(!['ws:','wss:'].includes(health.protocol))return 'Unconfigured';
    health.protocol=health.protocol==='wss:'?'https:':'http:';
    const response=await fetch(health,{signal:AbortSignal.timeout(1500),cache:'no-store',redirect:'error'});
    return response.ok?'Available':'Unavailable';
  }catch{return 'Unavailable';}
}
export async function loadPlatform(section:string,page:number,search:string){
  return authenticated(async(tx,user)=>{
    const actor=await platformActor(tx,user,'moderator');
    const area=z.enum(['overview','users','projects','reports','audit','announcements']).parse(section);
    if(area!=='reports')await platformActor(tx,user,'administrator');
    const limit=25,offset=(pageNumber.parse(page)-1)*limit;
    const term='%'+z.string().trim().max(70).parse(search).replace(/[\\%_]/g,'\\$&')+'%';
    const base={role:actor.role,section:area,users:undefined,projects:undefined,reports:undefined,audit:undefined,announcements:undefined,metrics:undefined,diagnostics:undefined};
    if(area==='users')return {...base,users:await tx.select({id:users.id,name:users.name,username:users.username,role:users.platformRole,
      joined:users.registeredAt,disabled:users.disabledAt,restricted:users.messagingRestrictedUntil,
      memberships:sql<number>`(select count(*)::int from members m where m."user"=${users.id})`,
      authored:sql<number>`(select count(*)::int from messages m where m.author=${users.id} and m.deleted_at is null)`})
      .from(users).where(or(ilike(users.name,term),ilike(users.id,term))).orderBy(users.name,users.id).limit(limit+1).offset(offset)};
    if(area==='projects')return {...base,projects:await tx.select({id:projects.id,name:projects.name,createdAt:projects.createdAt,archived:projects.archivedAt,quarantined:projects.quarantinedAt,
      ownerAvailable:sql<boolean>`exists(select 1 from members m join users u on u.id=m."user" where m.project=${projects.id} and m.role='owner' and u.disabled_at is null)`,
      owner:sql<string|null>`(select u.name from members m join users u on u.id=m."user" where m.project=${projects.id} and m.role='owner' limit 1)`,
      files:sql<number>`(select count(*)::int from files f where f.project=${projects.id} and f.deleted_at is null)`,
      members:sql<number>`(select count(*)::int from members m where m.project=${projects.id})`,
      snapshots:sql<number>`(select count(*)::int from project_snapshots s where s.project=${projects.id})`,
      storage:sql<string>`(select coalesce(sum(a.size),0) from assets a where a.project=${projects.id})`,
    }).from(projects).where(ilike(projects.name,term)).orderBy(desc(projects.createdAt),desc(projects.id)).limit(limit+1).offset(offset)};
    if(area==='reports')return {...base,reports:await tx.select({id:abuseReports.id,kind:abuseReports.kind,category:abuseReports.category,status:abuseReports.status,
      priority:abuseReports.priority,createdAt:abuseReports.createdAt,updatedAt:abuseReports.updatedAt,assigned:abuseReports.assignee,
      description:abuseReports.description,resolution:abuseReports.resolution})
      .from(abuseReports).where(or(ilike(abuseReports.status,term),ilike(abuseReports.category,term))).orderBy(desc(abuseReports.createdAt),desc(abuseReports.id)).limit(limit+1).offset(offset)};
    if(area==='audit')return {...base,audit:await tx.select().from(platformAudit).where(ilike(platformAudit.action,term)).orderBy(desc(platformAudit.createdAt),desc(platformAudit.id)).limit(limit+1).offset(offset)};
    if(area==='announcements')return {...base,announcements:await tx.select().from(announcements).orderBy(desc(announcements.createdAt),desc(announcements.id)).limit(limit+1).offset(offset)};
    const [metrics]=await tx.select({
      registered:sql<number>`(select count(*)::int from ${users})`,
      active30:sql<number>`(select count(distinct actor)::int from ${activity} where created_at>now()-interval '30 days')`,
      projects:sql<number>`(select count(*)::int from ${projects})`,
      activeProjects:sql<number>`(select count(*)::int from ${projects} where archived_at is null and quarantined_at is null)`,
      archived:sql<number>`(select count(*)::int from ${projects} where archived_at is not null)`,
      files:sql<number>`(select count(*)::int from ${files})`,
      folders:sql<number>`(select count(*)::int from ${folders})`,
      tasks:sql<number>`(select count(*)::int from ${tasks} where deleted_at is null)`,
      completed:sql<number>`(select count(*)::int from ${tasks} where status='done' and deleted_at is null)`,
      messages:sql<number>`(select count(*)::int from ${messages} where deleted_at is null)`,
      snapshots:sql<number>`(select count(*)::int from ${projectSnapshots})`,
      bytes:sql<string>`(select coalesce(sum(size),0) from ${assets})+(select coalesce(sum(size),0) from message_attachments)`,
      activeAssets:sql<number>`(select count(distinct asset)::int from files where asset is not null and deleted_at is null)`,
      trashAssets:sql<number>`(select count(distinct asset)::int from files where asset is not null and deleted_at is not null)`,
      snapshotAssets:sql<number>`(select count(*)::int from snapshot_entries where asset is not null)`,
      taskAttachments:sql<number>`(select count(*)::int from task_attachments)`,
      messageAttachments:sql<number>`(select count(*)::int from message_attachments)`,
      failedStorageCleanup:sql<number>`(select count(*)::int from storage_cleanup where attempts>0)`,
      openReports:sql<number>`(select count(*)::int from ${abuseReports} where status in ('open','review'))`,
      resolvedReports:sql<number>`(select count(*)::int from ${abuseReports} where status='resolved')`,
    }).from(sql`(select 1) as summary`);
    const [last]=await tx.select({kind:maintenanceRuns.kind,outcome:maintenanceRuns.outcome,at:maintenanceRuns.createdAt}).from(maintenanceRuns).orderBy(desc(maintenanceRuns.createdAt)).limit(1);
    return {...base,metrics,diagnostics:{database:'Available',blob:Boolean(process.env.BLOB_READ_WRITE_TOKEN),realtime:await realtimeHealth(),uptime:Math.round(process.uptime()),
      version:process.env.CODESYNC_VERSION??'phase-1g',maintenance:last??null}};
  });
}

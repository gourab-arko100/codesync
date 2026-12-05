import {sql} from 'drizzle-orm';
import {maintenanceRuns} from './schema.ts';
import {replaySettings} from './replay.ts';
import type {Transaction} from './index.ts';

export const maintenanceKinds=['reminders','retention','replay','integrity'] as const;
type Kind=typeof maintenanceKinds[number];
type Row={id:string};

export async function maintainPlatform(tx:Transaction,kind:Kind,dryRun=true,now=new Date()){
  const day=now.toISOString().slice(0,10);
  const invitations=new Date(now.getTime()-86400000);
  const oldNotifications=new Date(now.getTime()-90*86400000);
  const oldEvidence=new Date(now.getTime()-180*86400000);
  const batch=200;
  const [lock]= (await tx.execute<{locked:boolean}>(sql`select pg_try_advisory_xact_lock(1200921570) as locked`)).rows;
  if(!lock.locked)throw new Error('Platform maintenance is already running.');
  let counts:Record<string,number>;
  if(kind==='reminders'){
    const eligible=sql`
      with due as (
        select a."user" recipient,t.project,t.id task,
          case when t.deadline<${day}::date then 'task.overdue' else 'task.upcoming' end event,
          'task-deadline:'||t.id||':'||t.deadline||':'||(t.deadline<${day}::date)::text key
        from tasks t join task_assignments a on a.task=t.id join projects p on p.id=t.project
        join members m on m.project=p.id and m."user"=a."user" join users u on u.id=a."user"
        left join notification_settings s on s."user"=u.id
        where t.deadline is not null and t.deadline<=${day}::date+coalesce(s.reminder_days,3)
          and t.status<>'done' and t.deleted_at is null and t.archived_at is null and p.archived_at is null and p.quarantined_at is null
          and u.disabled_at is null and not ('deadline'=any(coalesce(s.disabled,array[]::text[])))
        union all
        select m."user",p.id,null::uuid,'project.upcoming','project-deadline:'||p.id||':'||p.deadline
        from projects p join members m on m.project=p.id join users u on u.id=m."user"
        left join notification_settings s on s."user"=u.id
        where p.deadline between ${day}::date and ${day}::date+coalesce(s.reminder_days,3)
          and p.archived_at is null and p.quarantined_at is null and u.disabled_at is null
          and not ('deadline'=any(coalesce(s.disabled,array[]::text[])))
      ), batch as (
        select d.* from due d
        where not exists(select 1 from notification_mutes m where m."user"=d.recipient and m.project=d.project)
          and not exists(select 1 from notifications n where n.recipient=d.recipient and n.key=d.key)
        order by d.key,d.recipient limit ${batch}
      )`;
    const result=dryRun
      ?await tx.execute<Row>(sql`${eligible} select key as id from batch`)
      :await tx.execute<Row>(sql`${eligible} insert into notifications(recipient,key,category,event,project,task)
        select recipient,key,'deadline',event,project,task from batch on conflict(recipient,key) do nothing returning id`);
    const candidates=sql`
      with announcement_candidates as (
        select u.id recipient,a.id announcement,'announcement:'||a.id key from announcements a cross join users u
        left join notification_settings preferences on preferences."user"=u.id
        where a.status='published' and (a.expires_at is null or a.expires_at>${now})
          and u.disabled_at is null and (a.severity='critical' or not ('system'=any(coalesce(preferences.disabled,array[]::text[]))))
          and not exists(select 1 from notifications n where n.recipient=u.id and n.key='announcement:'||a.id)
        order by a.id,u.id limit ${batch}
      )`;
    const published=dryRun
      ?await tx.execute<Row>(sql`${candidates} select key id from announcement_candidates`)
      :await tx.execute<Row>(sql`${candidates} insert into notifications(recipient,key,category,event,announcement)
        select recipient,key,'system','system.announcement',announcement from announcement_candidates
        on conflict(recipient,key) do nothing returning id`);

    const classroomNotices=sql`
      with access as (
        select c.id classroom,m."user" recipient,coalesce(p.disabled,array[]::text[]) disabled,
          coalesce(p.reminder_days,3) days
        from classrooms c join classroom_members m on m.classroom=c.id join users u on u.id=m."user"
        left join notification_settings p on p."user"=u.id
        where c.archived_at is null and c.quarantined_at is null and m.role='student' and m.status='active' and u.disabled_at is null
      ), courses as (
        select access.*,a.id assignment,
          greatest((a.policy->>'deadline')::timestamptz,coalesce(x.deadline,(a.policy->>'deadline')::timestamptz)) due
        from access join classroom_assignments a on a.classroom=access.classroom and a.status='published'
        left join assignment_team_members t on t.assignment=a.id and t."user"=access.recipient
        left join assignment_extensions x on x.assignment=a.id and x.subject=case when a.mode='team' then t.team::text else access.recipient end
        where a.policy->>'publishAt' is null or (a.policy->>'publishAt')::timestamptz<=${now}
      ), eligible as (
        select access.recipient,access.classroom,'classroom:'||a.id key,'system' category,'classroom.announcement' event
        from access join classroom_announcements a on a.classroom=access.classroom
        where a.archived_at is null and a.publish_at<=${now} and (a.expires is null or a.expires>${now}) and not ('system'=any(access.disabled))
        union all
        select recipient,classroom,'classroom:'||assignment,'system','classroom.assignment'
        from courses where not ('system'=any(disabled))
        union all
        select recipient,classroom,'classroom:deadline:'||assignment||':'||extract(epoch from due),'deadline','classroom.deadline'
        from courses where due>=${now} and due<=${now}::timestamptz+days*interval '1 day' and not ('deadline'=any(disabled))
          and not exists(select 1 from classroom_attempts attempt where attempt.assignment=courses.assignment and attempt.roster ? courses.recipient)
      ), selected as (
        select * from eligible e where not exists(select 1 from notifications n where n.recipient=e.recipient and n.key=e.key)
        order by key,recipient limit ${batch}
      )`;
    const classResults=dryRun
      ?await tx.execute<Row>(sql`${classroomNotices} select key id from selected`)
      :await tx.execute<Row>(sql`${classroomNotices} insert into notifications(recipient,key,category,event,announcement)
        select recipient,key,category,event,classroom from selected on conflict(recipient,key) do nothing returning id`);
    counts={reminders:result.rows.length,announcements:published.rows.length,classroomNotices:classResults.rows.length};
  }else if(kind==='replay'){
    const expired=new Date(now.getTime()-replaySettings().days*86400000);
    const rows=dryRun
      ?await tx.execute<Row>(sql`select id from replay_checkpoints where created_at<${expired} order by created_at limit ${batch}`)
      :await tx.execute<Row>(sql`delete from replay_checkpoints where id in(select id from replay_checkpoints where created_at<${expired} order by created_at limit ${batch} for update skip locked) returning id`);
    counts={expiredReplay:rows.rows.length};
  }else if(kind==='retention'){
    const invitationRows=dryRun
      ?await tx.execute<Row>(sql`select hash id from invites where expires_at<${invitations} limit ${batch}`)
      :await tx.execute<Row>(sql`delete from invites where hash in(select hash from invites where expires_at<${invitations} order by expires_at limit ${batch} for update skip locked) returning hash id`);
    const noticeRows=dryRun
      ?await tx.execute<Row>(sql`select id from notifications where category not in ('deadline','security') and (announcement is null or not exists(select 1 from announcements a where a.id=notifications.announcement and a.status='published' and (a.expires_at is null or a.expires_at>now()))) and created_at<${oldNotifications} limit ${batch}`)
      :await tx.execute<Row>(sql`delete from notifications where id in(select id from notifications where category not in ('deadline','security') and (announcement is null or not exists(select 1 from announcements a where a.id=notifications.announcement and a.status='published' and (a.expires_at is null or a.expires_at>now()))) and created_at<${oldNotifications} order by created_at limit ${batch} for update skip locked) returning id`);
    const evidenceRows=dryRun
      ?await tx.execute<Row>(sql`select id from abuse_reports where evidence is not null and status in ('resolved','dismissed') and updated_at<${oldEvidence} limit ${batch}`)
      :await tx.execute<Row>(sql`update abuse_reports set evidence=null,description='' where id in(select id from abuse_reports where evidence is not null and status in ('resolved','dismissed') and updated_at<${oldEvidence} order by updated_at limit ${batch} for update skip locked) returning id`);

    const configured=Number(process.env.CODESYNC_AI_USAGE_RETENTION_DAYS);
    const days=Number.isInteger(configured)&&configured>=35&&configured<=365?configured:90;
    const cutoff=new Date(now.getTime()-days*86400000);
    const ledger=sql`select id from ai_usage where created_at<${cutoff} order by created_at,id limit ${batch}`;
    const oauth=sql`select hash from github_oauth_states where expires<${now} order by expires limit ${batch}`;
    const ledgerRows=dryRun?await tx.execute<Row>(ledger):
      await tx.execute<Row>(sql`delete from ai_usage where id in(${ledger} for update skip locked) returning id`);
    const stateRows=dryRun?await tx.execute<{hash:string}>(oauth):
      await tx.execute<{hash:string}>(sql`delete from github_oauth_states where hash in(${oauth} for update skip locked) returning hash`);
    counts={oldAiUsage:ledgerRows.rows.length,expiredGithubStates:stateRows.rows.length,expiredInvitations:invitationRows.rows.length,oldNotifications:noticeRows.rows.length,purgedEvidence:evidenceRows.rows.length};
  }else{
    const [result]= (await tx.execute<{unreferencedAssets:number;stagedAttachments:number;ownerlessProjects:number}>(sql`
      select
      (select count(*)::int from assets a where not exists(select 1 from files f where f.asset=a.id)
        and not exists(select 1 from snapshot_entries e where e.asset=a.id)
        and not exists(select 1 from task_attachments t where t.asset=a.id) and not exists(select 1 from submissions sub where sub.asset=a.id)) as "unreferencedAssets",
      (select count(*)::int from message_attachments m where m.message is null and m.created_at<now()-interval '1 day') as "stagedAttachments",
      (select count(*)::int from projects p where not exists(select 1 from members m where m.project=p.id and m.role='owner')) as "ownerlessProjects"
    `)).rows;
    counts=result;
  }
  if(!dryRun&&kind!=='integrity')await tx.insert(maintenanceRuns).values({kind,outcome:'success',dryRun,counts});
  return counts;
}

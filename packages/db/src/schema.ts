import { sql } from 'drizzle-orm';
import { pgTable, pgEnum, text, uuid, timestamp, primaryKey, foreignKey, unique, uniqueIndex, index, integer, boolean, check, date, jsonb, customType, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { roles, columns } from '@codesync/shared';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const created = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
export const role = pgEnum('project_role', roles);
export const taskStatus = pgEnum('task_status', columns);
export const platformRoles = ['user','moderator','administrator','super'] as const;
export const users = pgTable('users', {
  id: text().primaryKey(),
  name: text().notNull(),
  image: text(),
  biography: text().default('').notNull(),
  github: text(),
  portfolio: text(),
  editorSettings: jsonb('editor_settings'),
  username: text().unique(),
  allowRequests: boolean('allow_requests').default(true).notNull(),
  showPresence: boolean('show_presence').default(true).notNull(),
  deletionRequestedAt:timestamp('deletion_requested_at',{withTimezone:true}),
  registeredAt:timestamp('registered_at',{withTimezone:true}),
  platformRole:text('platform_role',{enum:platformRoles}).default('user').notNull(),
  messagingRestrictedUntil:timestamp('messaging_restricted_until',{withTimezone:true}),
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
});
export const projects = pgTable('projects', {
  id: uuid().defaultRandom().primaryKey(),
  name: text().notNull(),
  description: text().notNull(),
  language: text().default('Mixed').notNull(),
  status: text().default('Planning').notNull(),
  tags: text().array().default([]).notNull(),
  deadline: date(),
  quarantinedAt:timestamp('quarantined_at',{withTimezone:true}),
  archivedAt: timestamp('archived_at',{withTimezone:true}),
  updatedAt: timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
  createdAt: created(),
});
export const members = pgTable('members', {
  project: uuid().notNull().references(() => projects.id, { onDelete: 'cascade' }),
  user: text().notNull().references(() => users.id),
  role: role().notNull(),
}, t => [primaryKey({columns: [t.project, t.user]}), index().on(t.user)]);
export const projectPreferences = pgTable('project_preferences', {
  project: uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  user: text().notNull().references(()=>users.id,{onDelete:'cascade'}),
  favorite: boolean().default(false).notNull(),
  taskView: text('task_view').default('Kanban').notNull(),
  lastOpened: timestamp('last_opened',{withTimezone:true}),
},t=>[primaryKey({columns:[t.project,t.user]}),index().on(t.user)]);

export const invites = pgTable('invites', {
  hash: text().primaryKey(),
  project: uuid().notNull().references(() => projects.id, { onDelete: 'cascade' }),
  role: role().notNull(),
  expiresAt: timestamp('expires_at', {withTimezone: true}).notNull(),
}, t => [index().on(t.project)]);
export const folders = pgTable('folders', {
  id: uuid().defaultRandom().primaryKey(),
  project: uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  path: text().notNull(),
  deletedAt: timestamp('deleted_at',{withTimezone:true}),
  trashGroup: uuid('trash_group'),
}, t=>[uniqueIndex('folders_active_path_idx').on(t.project,t.path).where(sql`deleted_at IS NULL`)]);

export const assets = pgTable('assets', {
  id: uuid().defaultRandom().primaryKey(),
  project: uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  url: text().notNull().unique(),
  mime: text().notNull(),
  size: integer().notNull(),
  createdAt: created(),
}, t=>[index().on(t.project)]);

export const files = pgTable('files', {
  id: uuid().defaultRandom().primaryKey(),
  project: uuid().notNull().references(() => projects.id, { onDelete: 'cascade' }),
  path: text().notNull(),
  state: bytea(),
  asset: uuid().references(()=>assets.id),
  lineage: uuid(),
  trashGroup: uuid('trash_group'),
  updatedAt: timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
  deletedAt: timestamp('deleted_at', {withTimezone:true}),
  createdAt: created(),
}, t => [uniqueIndex('files_active_path_idx').on(t.project, t.path).where(sql`deleted_at IS NULL`), index('files_project_deleted_idx').on(t.project, t.deletedAt)]);
export const tasks = pgTable('tasks', {
  id: uuid().defaultRandom().primaryKey(),
  project: uuid().notNull().references(() => projects.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  status: taskStatus().default('todo').notNull(),
  creator: text().references(()=>users.id),
  description: text().default('').notNull(),
  priority: text().default('Medium').notNull(),
  deadline: date(),
  category: text().default('').notNull(),
  labels: text().array().default([]).notNull(),
  position: integer().default(0).notNull(),
  updatedAt: timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
  completedAt: timestamp('completed_at',{withTimezone:true}),
  firstCompletedAt: timestamp('first_completed_at',{withTimezone:true}),
  archivedAt: timestamp('archived_at',{withTimezone:true}),
  deletedAt: timestamp('deleted_at',{withTimezone:true}),
  createdAt: created(),
}, t => [index().on(t.project, t.createdAt)]);
export const conversations = pgTable('conversations', {
  id: uuid().defaultRandom().primaryKey(),
  project: uuid().unique().references(()=>projects.id,{onDelete:'cascade'}),
  firstUser: text('first_user').references(()=>users.id),
  secondUser: text('second_user').references(()=>users.id),
  requester: text().references(()=>users.id),
  request: text().$type<'pending'|'accepted'|'declined'|'cancelled'>().default('accepted').notNull(),
  revision: integer().default(0).notNull(),
  updatedAt: timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
  createdAt: created(),
},t=>[
  unique().on(t.firstUser,t.secondUser),index().on(t.secondUser),
  check('conversation_scope',sql`(${t.project} IS NOT NULL AND ${t.firstUser} IS NULL AND ${t.secondUser} IS NULL AND ${t.requester} IS NULL AND ${t.request}='accepted') OR (${t.project} IS NULL AND ${t.firstUser} IS NOT NULL AND ${t.secondUser} IS NOT NULL AND ${t.firstUser} <> ${t.secondUser} AND coalesce(${t.requester} IN (${t.firstUser},${t.secondUser}),false) AND ${t.request} IN ('pending','accepted','declined','cancelled'))`),
]);

export const conversationSettings = pgTable('conversation_settings', {
  conversation: uuid().notNull().references(()=>conversations.id,{onDelete:'cascade'}),
  user: text().notNull().references(()=>users.id),
  readThrough: integer('read_through').default(0).notNull(),
  muted: boolean().default(false).notNull(),
  archived: boolean().default(false).notNull(),
},t=>[primaryKey({columns:[t.conversation,t.user]}),index().on(t.user)]);

export const blockedUsers = pgTable('blocked_users', {
  user: text().notNull().references(()=>users.id),
  target: text().notNull().references(()=>users.id),
  createdAt: created(),
},t=>[primaryKey({columns:[t.user,t.target]}),index().on(t.target)]);

export const messages = pgTable('messages', {
  id: uuid().defaultRandom().primaryKey(),
  conversation: uuid().references(()=>conversations.id,{onDelete:'cascade'}),
  sequence: integer().generatedByDefaultAsIdentity(),
  reply: uuid().references(():AnyPgColumn=>messages.id,{onDelete:'set null'}),
  snippet: text(),
  language: text(),
  reference: uuid(),
  referenceLine: integer('reference_line'),
  editedAt: timestamp('edited_at',{withTimezone:true}),
  deletedAt: timestamp('deleted_at',{withTimezone:true}),
  pinnedAt: timestamp('pinned_at',{withTimezone:true}),
  project: uuid().references(() => projects.id, { onDelete: 'cascade' }),
  author: text().notNull().references(() => users.id),
  nonce: uuid().notNull(),
  body: text().notNull(),
  createdAt: created(),
}, t => [unique().on(t.project, t.author, t.nonce), unique().on(t.conversation,t.author,t.nonce), index().on(t.project, t.createdAt), uniqueIndex('message_conversation_sequence_idx').on(t.conversation,t.sequence), index().on(t.author,t.createdAt)]);
export const messageReactions = pgTable('message_reactions', {
  message: uuid().notNull().references(()=>messages.id,{onDelete:'cascade'}),
  user: text().notNull().references(()=>users.id),
  emoji: text().notNull(),
},t=>[primaryKey({columns:[t.message,t.user,t.emoji]})]);

export const messageReports = pgTable('message_reports', {
  message: uuid().notNull().references(()=>messages.id,{onDelete:'cascade'}),
  user: text().notNull().references(()=>users.id),
  reason: text().notNull(),
  createdAt: created(),
},t=>[primaryKey({columns:[t.message,t.user]})]);

export const messageAttachments = pgTable('message_attachments', {
  id: uuid().defaultRandom().primaryKey(),
  conversation: uuid().notNull().references(()=>conversations.id,{onDelete:'cascade'}),
  message: uuid().references(()=>messages.id,{onDelete:'cascade'}),
  user: text().notNull().references(()=>users.id),
  name: text().notNull(),
  url: text().notNull().unique(),
  mime: text().notNull(),
  size: integer().notNull(),
  createdAt: created(),
},t=>[index().on(t.conversation),index().on(t.message),index().on(t.user)]);

export const taskAssignments = pgTable('task_assignments',{
  task:uuid().notNull().references(()=>tasks.id,{onDelete:'cascade'}),
  user:text().notNull().references(()=>users.id),
},t=>[primaryKey({columns:[t.task,t.user]}),index().on(t.user)]);
export const taskItems = pgTable('task_items',{
  id:uuid().defaultRandom().primaryKey(),
  task:uuid().notNull().references(()=>tasks.id,{onDelete:'cascade'}),
  title:text().notNull(),
  kind:text().$type<'subtask'|'checklist'>().notNull(),
  checked:boolean().default(false).notNull(),
  createdAt:created(),
},t=>[index().on(t.task)]);
export const taskDependencies = pgTable('task_dependencies',{
  task:uuid().notNull().references(()=>tasks.id,{onDelete:'cascade'}),
  prerequisite:uuid().notNull().references(()=>tasks.id,{onDelete:'cascade'}),
},t=>[primaryKey({columns:[t.task,t.prerequisite]}),index().on(t.prerequisite),check('task_dependency_not_self',sql`${t.task}<>${t.prerequisite}`)]);
export const taskComments = pgTable('task_comments',{
  id:uuid().defaultRandom().primaryKey(),
  task:uuid().notNull().references(()=>tasks.id,{onDelete:'cascade'}),
  author:text().notNull().references(()=>users.id),
  body:text().notNull(),
  createdAt:created(),
},t=>[index().on(t.task,t.createdAt)]);
export const taskAttachments = pgTable('task_attachments',{
  id:uuid().defaultRandom().primaryKey(),
  task:uuid().notNull().references(()=>tasks.id,{onDelete:'cascade'}),
  asset:uuid().notNull().references(()=>assets.id),
  name:text().notNull(),
  createdAt:created(),
},t=>[index().on(t.task),index().on(t.asset)]);
export const taskFiles = pgTable('task_files',{
  id:uuid().defaultRandom().primaryKey(),
  task:uuid().notNull().references(()=>tasks.id,{onDelete:'cascade'}),
  file:uuid().references(()=>files.id,{onDelete:'set null'}),
  path:text().notNull(),
  startLine:integer('start_line'),
  endLine:integer('end_line'),
},t=>[index().on(t.task)]);
export const manualContributions = pgTable('manual_contributions',{
  id:uuid().defaultRandom().primaryKey(),
  project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  author:text().notNull().references(()=>users.id),
  title:text().notNull(),
  description:text().notNull(),
  category:text().notNull(),
  day:date().notNull(),
  minutes:integer(),
  task:uuid().references(()=>tasks.id,{onDelete:'set null'}),
  file:uuid().references(()=>files.id,{onDelete:'set null'}),
  createdAt:created(),
  updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[index().on(t.project,t.day),index().on(t.project,t.author)]);
export const editingSignals = pgTable('editing_signals',{
  project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  file:uuid().notNull(),
  actor:text().notNull().references(()=>users.id),
  hour:timestamp({withTimezone:true}).notNull(),
  path:text().notNull(),
},t=>[primaryKey({columns:[t.project,t.file,t.actor,t.hour]}),index().on(t.project,t.hour)]);
export const projectSnapshots = pgTable('project_snapshots',{
  id:uuid().defaultRandom().primaryKey(),
  project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  creator:text().notNull().references(()=>users.id),
  name:text().notNull(),
  description:text().notNull(),
  automatic:boolean().default(false).notNull(),
  fingerprint:text().notNull(),
  fileCount:integer('file_count').notNull(),
  logicalBytes:integer('logical_bytes').notNull(),
  createdAt:created(),
},t=>[index().on(t.project,t.createdAt)]);
export const snapshotContents = pgTable('snapshot_contents',{
  id:uuid().defaultRandom().primaryKey(),
  project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  hash:text().notNull(),
  state:bytea().notNull(),
  size:integer().notNull(),
},t=>[unique().on(t.project,t.hash)]);
export const snapshotEntries = pgTable('snapshot_entries',{
  id:uuid().defaultRandom().primaryKey(),
  snapshot:uuid().notNull().references(()=>projectSnapshots.id,{onDelete:'cascade'}),
  original:uuid(),
  kind:text().$type<'file'|'folder'>().notNull(),
  path:text().notNull(),
  content:uuid().references(()=>snapshotContents.id),
  asset:uuid().references(()=>assets.id),
  savedAt:timestamp('saved_at',{withTimezone:true}),
},t=>[unique().on(t.snapshot,t.kind,t.path),index().on(t.original),index().on(t.content),index().on(t.asset)]);

export const activity = pgTable('activity', {
  id: uuid().defaultRandom().primaryKey(),
  project: uuid().notNull().references(() => projects.id, { onDelete: 'cascade' }),
  actor: text().notNull().references(() => users.id),
  kind: text().notNull(),
  subject: text().notNull(),
  task: uuid(),
  file: uuid(),
  snapshot: uuid(),
  review: uuid(),
  debugging: uuid(),
  createdAt: created(),
}, t => [index().on(t.project, t.createdAt)]);

export const notificationKinds = ['project','message','task','deadline','mention','contribution','version','system','security'] as const;
export const notifications = pgTable('notifications',{
  id:uuid().defaultRandom().primaryKey(),
  recipient:text().notNull().references(()=>users.id,{onDelete:'cascade'}),
  key:text().notNull(),
  category:text({enum:notificationKinds}).notNull(),
  event:text().notNull(),
  project:uuid(),
  conversation:uuid(),
  task:uuid(),
  announcement:uuid(),
  review:uuid(),
  discussion:uuid(),
  createdAt:created(),
  readAt:timestamp('read_at',{withTimezone:true}),
  dismissedAt:timestamp('dismissed_at',{withTimezone:true}),
},t=>[unique().on(t.recipient,t.key),index().on(t.recipient,t.createdAt,t.id),index().on(t.recipient,t.readAt),index().on(t.createdAt)]);
export const notificationSettings=pgTable('notification_settings',{
  user:text().primaryKey().references(()=>users.id,{onDelete:'cascade'}),
  disabled:text().array().default([]).notNull(),
  reminderDays:integer('reminder_days').default(3).notNull(),
  desktop:boolean().default(false).notNull(),
  quietStart:integer('quiet_start'),
  quietEnd:integer('quiet_end'),
},t=>[check('notification_days_range',sql`${t.reminderDays} between 1 and 30`)]);
export const notificationMutes=pgTable('notification_mutes',{
  user:text().notNull().references(()=>users.id,{onDelete:'cascade'}),
  project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
},t=>[primaryKey({columns:[t.user,t.project]})]);
export const platformAudit=pgTable('platform_audit',{
  id:uuid().defaultRandom().primaryKey(),
  actor:text().notNull().references(()=>users.id),
  action:text().notNull(),
  targetType:text('target_type').notNull(),
  target:text().notNull(),
  reason:text().notNull(),
  outcome:text().default('success').notNull(),
  createdAt:created(),
},t=>[index().on(t.createdAt,t.id),index().on(t.targetType,t.target)]);
export const abuseReports=pgTable('abuse_reports',{
  id:uuid().defaultRandom().primaryKey(),
  reporter:text().notNull().references(()=>users.id),
  kind:text({enum:['message','profile','project','attachment']}).notNull(),
  target:text().notNull(),
  category:text().notNull(),
  description:text().notNull(),
  status:text({enum:['open','review','resolved','dismissed']}).default('open').notNull(),
  assignee:text().references(()=>users.id),
  priority:text({enum:['normal','high']}).default('normal').notNull(),
  evidence:text(),
  resolution:text(),
  createdAt:created(),
  updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[unique().on(t.reporter,t.kind,t.target),index().on(t.status,t.createdAt),index().on(t.reporter,t.createdAt)]);
export const announcements=pgTable('announcements',{
  id:uuid().defaultRandom().primaryKey(),
  author:text().notNull().references(()=>users.id),
  title:text().notNull(),
  body:text().notNull(),
  severity:text({enum:['info','warning','critical']}).notNull(),
  status:text({enum:['draft','published','archived']}).default('draft').notNull(),
  publishedAt:timestamp('published_at',{withTimezone:true}),
  expiresAt:timestamp('expires_at',{withTimezone:true}),
  createdAt:created(),
},t=>[index().on(t.status,t.publishedAt)]);
export const maintenanceRuns=pgTable('maintenance_runs',{
  id:uuid().defaultRandom().primaryKey(),
  kind:text().notNull(),
  outcome:text().notNull(),
  dryRun:boolean('dry_run').notNull(),
  counts:jsonb().$type<Record<string,number>>().notNull(),
  createdAt:created(),
},t=>[index().on(t.createdAt)]);

export const storageCleanup=pgTable('storage_cleanup',{
  id:uuid().defaultRandom().primaryKey(),
  url:text().notNull().unique(),
  attempts:integer().default(0).notNull(),
  lastAttempt:timestamp('last_attempt',{withTimezone:true}),
  createdAt:created(),
},t=>[index().on(t.createdAt)]);

export const aiConversations=pgTable('ai_conversations',{
  id:uuid().defaultRandom().primaryKey(),owner:text().notNull().references(()=>users.id),project:uuid().references(()=>projects.id,{onDelete:'cascade'}),
  title:text().notNull(),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),createdAt:created(),
},t=>[index().on(t.owner,t.updatedAt)]);
export const aiMessages=pgTable('ai_messages',{
  id:uuid().defaultRandom().primaryKey(),conversation:uuid().notNull().references(()=>aiConversations.id,{onDelete:'cascade'}),
  role:text({enum:['user','assistant']}).notNull(),body:text().notNull(),sequence:integer().generatedByDefaultAsIdentity(),createdAt:created(),
},t=>[index().on(t.conversation,t.sequence)]);
export const aiUsage=pgTable('ai_usage',{
  id:uuid().defaultRandom().primaryKey(),owner:text().notNull().references(()=>users.id),nonce:uuid().notNull(),feature:text().notNull(),
  status:text({enum:['running','success','failed','cancelled','limited']}).notNull(),inputTokens:integer('input_tokens'),outputTokens:integer('output_tokens'),
  createdAt:created(),
},t=>[unique().on(t.owner,t.nonce),index().on(t.owner,t.createdAt),index().on(t.createdAt,t.status)]);
export const aiPolicy=pgTable('ai_policy',{
  id:integer().primaryKey(),enabled:boolean().default(true).notNull(),daily:integer(),monthly:integer(),globalDaily:integer('global_daily'),
});
export const aiPreferences=pgTable('ai_preferences',{
  user:text().primaryKey().references(()=>users.id,{onDelete:'cascade'}),history:boolean().default(true).notNull(),
  disabled:boolean().default(false).notNull(),restricted:boolean().default(false).notNull(),
});
export const vivaSets=pgTable('viva_sets',{
  id:uuid().defaultRandom().primaryKey(),owner:text().notNull().references(()=>users.id),project:uuid().references(()=>projects.id,{onDelete:'cascade'}),
  title:text().notNull(),createdAt:created(),
},t=>[index().on(t.owner,t.createdAt)]);
export const vivaQuestions=pgTable('viva_questions',{
  id:uuid().defaultRandom().primaryKey(),set:uuid().notNull().references(()=>vivaSets.id,{onDelete:'cascade'}),
  position:integer().notNull(),content:jsonb().notNull(),favorite:boolean().default(false).notNull(),
  study:text({enum:['new','studied','revise']}).default('new').notNull(),notes:text().default('').notNull(),
},t=>[index().on(t.set,t.position)]);
export const vivaSessions=pgTable('viva_sessions',{
  id:uuid().defaultRandom().primaryKey(),owner:text().notNull().references(()=>users.id),project:uuid().references(()=>projects.id,{onDelete:'cascade'}),
  title:text().notNull(),questions:jsonb().notNull(),position:integer().default(0).notNull(),
  status:text({enum:['active','paused','complete']}).default('active').notNull(),timerMinutes:integer('timer_minutes'),
  createdAt:created(),completedAt:timestamp('completed_at',{withTimezone:true}),
  activeSince:timestamp('active_since',{withTimezone:true}),activeMillis:integer('active_millis').notNull().default(0),
},t=>[index().on(t.owner,t.createdAt)]);
export const vivaAnswers=pgTable('viva_answers',{
  session:uuid().notNull().references(()=>vivaSessions.id,{onDelete:'cascade'}),position:integer().notNull(),
  answer:text(),feedback:jsonb(),createdAt:created(),
},t=>[primaryKey({columns:[t.session,t.position]})]);

export const reviewStatuses=['draft','open','in-review','changes-requested','approved','closed'] as const;
export const codeReviews=pgTable('code_reviews',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  author:text().notNull().references(()=>users.id),title:text().notNull(),description:text().notNull(),
  status:text({enum:reviewStatuses}).default('draft').notNull(),task:uuid().references(()=>tasks.id,{onDelete:'set null'}),
  baseSnapshot:uuid('base_snapshot'), targetSnapshot:uuid('target_snapshot'),
  revision:text().notNull(),archivedAt:timestamp('archived_at',{withTimezone:true}),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),createdAt:created(),
},t=>[index().on(t.project,t.updatedAt),index().on(t.task)]);
export const reviewAssignments=pgTable('review_assignments',{
  review:uuid().notNull().references(()=>codeReviews.id,{onDelete:'cascade'}),user:text().notNull().references(()=>users.id),
},t=>[primaryKey({columns:[t.review,t.user]}),index().on(t.user)]);
export const reviewFiles=pgTable('review_files',{
  id:uuid().defaultRandom().primaryKey(),review:uuid().notNull().references(()=>codeReviews.id,{onDelete:'cascade'}),
  file:uuid(),lineage:uuid(),path:text().notNull(),basePath:text('base_path'),baseState:bytea(),state:bytea(),
  exists:boolean().default(true).notNull(),baseExists:boolean('base_exists').default(false).notNull(),
  binary:boolean().default(false).notNull(),baseBinary:boolean('base_binary').default(false).notNull(),hash:text().notNull(),baseHash:text('base_hash'),
  startLine:integer('start_line'),endLine:integer('end_line'),
},t=>[index().on(t.review),index().on(t.file)]);
export const reviewThreads=pgTable('review_threads',{
  id:uuid().defaultRandom().primaryKey(),review:uuid().notNull().references(()=>codeReviews.id,{onDelete:'cascade'}),
  file:uuid().references(()=>reviewFiles.id,{onDelete:'cascade'}),author:text().notNull().references(()=>users.id),
  startLine:integer('start_line'),endLine:integer('end_line'),startAnchor:text('start_anchor'),endAnchor:text('end_anchor'),quote:text(),
  task:uuid().references(()=>tasks.id,{onDelete:'set null'}),replacement:text(),suggestion:text({enum:['pending','rejected','outdated','applied']}),
  applyBy:text('apply_by').references(()=>users.id),applyHash:text('apply_hash'),applyOffset:integer('apply_offset'),applyUntil:timestamp('apply_until',{withTimezone:true}),
  resolvedAt:timestamp('resolved_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.review,t.createdAt),index().on(t.task)]);
export const reviewComments=pgTable('review_comments',{
  id:uuid().defaultRandom().primaryKey(),thread:uuid().notNull().references(()=>reviewThreads.id,{onDelete:'cascade'}),
  actor:text().notNull().references(()=>users.id),body:text().notNull(),editedAt:timestamp('edited_at',{withTimezone:true}),deletedAt:timestamp('deleted_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.thread,t.createdAt)]);
export const reviewDecisions=pgTable('review_decisions',{
  id:uuid().defaultRandom().primaryKey(),review:uuid().notNull().references(()=>codeReviews.id,{onDelete:'cascade'}),
  actor:text().notNull().references(()=>users.id),status:text({enum:reviewStatuses}).notNull(),revision:text().notNull(),createdAt:created(),
},t=>[index().on(t.review,t.createdAt)]);
export const replayCheckpoints=pgTable('replay_checkpoints',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  generation:uuid().notNull(),lineage:uuid().notNull(),path:text().notNull(),state:bytea().notNull(),hash:text().notNull(),
  bytes:integer().notNull(),bucket:integer().notNull(),createdAt:created(),
},t=>[unique().on(t.generation,t.bucket),index().on(t.project,t.createdAt),index().on(t.project,t.lineage,t.createdAt),index().on(t.createdAt)]);
export const debugSessions=pgTable('debug_sessions',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  author:text().notNull().references(()=>users.id),title:text().notNull(),problem:text().notNull(),
  status:text({enum:['open','resolved']}).default('open').notNull(),resolution:jsonb().$type<{cause:string;solution:string;remaining:string;summary?:string;evidence?:string[]}>(),
  resolvedBy:text('resolved_by').references(()=>users.id),resolvedAt:timestamp('resolved_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.project,t.createdAt)]);
export const debugParticipants=pgTable('debug_participants',{
  session:uuid().notNull().references(()=>debugSessions.id,{onDelete:'cascade'}),
  user:text().notNull().references(()=>users.id),joined:boolean().default(false).notNull(),
},t=>[primaryKey({columns:[t.session,t.user]}),index().on(t.user)]);
export const debugEntries=pgTable('debug_entries',{
  id:uuid().defaultRandom().primaryKey(),session:uuid().notNull().references(()=>debugSessions.id,{onDelete:'cascade'}),
  author:text().notNull().references(()=>users.id),kind:text({enum:['note','discussion','diagnostic','execution','bookmark','fix','source']}).notNull(),
  body:text().notNull(),file:uuid(),path:text(),line:integer(),revision:text(),executionSource:text('execution_source'),task:uuid().references(()=>tasks.id,{onDelete:'set null'}),
  resolvedAt:timestamp('resolved_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.session,t.createdAt)]);

export const academicProjects=pgTable('academic_projects',{
  project:uuid().primaryKey().references(()=>projects.id,{onDelete:'cascade'}),profile:jsonb().$type<Record<string,string>>().notNull(),
});
export const academicMembers=pgTable('academic_members',{
  project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),user:text().notNull().references(()=>users.id,{onDelete:'cascade'}),
  profile:jsonb().$type<Record<string,string>>().notNull(),shareId:boolean('share_id').default(false).notNull(),
},t=>[primaryKey({columns:[t.project,t.user]})]);
export const documentation=pgTable('documentation',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  file:uuid().notNull().references(()=>files.id,{onDelete:'cascade'}),category:text().notNull(),position:integer().default(0).notNull(),createdAt:created(),
},t=>[unique().on(t.file),index().on(t.project,t.position)]);
export const academicReports=pgTable('academic_reports',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),creator:text().notNull().references(()=>users.id),
  title:text().notNull(),kind:text().notNull(),configuration:jsonb().notNull(),data:jsonb(),fingerprint:text(),generatedAt:timestamp('generated_at',{withTimezone:true}),
  createdAt:created(),
},t=>[index().on(t.project,t.creator,t.createdAt)]);
export const submissions=pgTable('submissions',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),creator:text().notNull().references(()=>users.id),
  title:text().notNull(),configuration:jsonb().notNull(),status:text({enum:['draft','prepared','generated','archived']}).default('draft').notNull(),
  validation:jsonb(),manifest:jsonb(),fingerprint:text(),asset:uuid().references(()=>assets.id),
  createdAt:created(),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[index().on(t.project,t.creator,t.createdAt),index().on(t.asset)]);

export const facultyApplications=pgTable('faculty_applications',{
  user:text().primaryKey().references(()=>users.id,{onDelete:'cascade'}),
  profile:jsonb().$type<Record<string,string>>().notNull(),
  status:text({enum:['pending','approved','rejected','revoked']}).notNull().default('pending'),
  reason:text().notNull().default(''),updatedAt:created(),
},t=>[index().on(t.status,t.updatedAt)]);
export const classrooms=pgTable('classrooms',{
  id:uuid().primaryKey().defaultRandom(),owner:text().notNull().references(()=>users.id),
  name:text().notNull(),profile:jsonb().$type<Record<string,string>>().notNull(),
  timezone:text().notNull().default('UTC'),capacity:integer().notNull().default(40),
  quarantinedAt:timestamp('quarantined_at',{withTimezone:true}),
  archivedAt:timestamp('archived_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.owner)]);
export const classroomMembers=pgTable('classroom_members',{
  classroom:uuid().notNull().references(()=>classrooms.id,{onDelete:'cascade'}),user:text().notNull().references(()=>users.id),
  role:text({enum:['student','assistant']}).notNull().default('student'),
  permissions:jsonb().$type<string[]>().notNull().default([]),
  status:text({enum:['pending','active','removed','withdrawn']}).notNull().default('pending'),createdAt:created(),
},t=>[primaryKey({columns:[t.classroom,t.user]}),index().on(t.user,t.status),index().on(t.classroom,t.status)]);
export const classroomInvites=pgTable('classroom_invites',{
  id:uuid().primaryKey().defaultRandom(),classroom:uuid().notNull().references(()=>classrooms.id,{onDelete:'cascade'}),
  hash:text().notNull().unique(),recipient:text().references(()=>users.id),expires:timestamp({withTimezone:true}).notNull(),
  revokedAt:timestamp('revoked_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.classroom)]);
export const classroomAssignments=pgTable('classroom_assignments',{
  id:uuid().primaryKey().defaultRandom(),classroom:uuid().notNull().references(()=>classrooms.id,{onDelete:'restrict'}),
  title:text().notNull(),instructions:text().notNull(),mode:text({enum:['individual','team']}).notNull(),
  status:text({enum:['draft','published','closed','archived']}).notNull().default('draft'),
  version:integer().notNull().default(1),policy:jsonb().$type<Record<string,unknown>>().notNull(),createdAt:created(),
},t=>[index().on(t.classroom,t.status)]);
export const classroomRubrics=pgTable('classroom_rubrics',{
  id:uuid().primaryKey().defaultRandom(),classroom:uuid().notNull().references(()=>classrooms.id,{onDelete:'restrict'}),
  name:text().notNull(),version:integer().notNull().default(1),criteria:jsonb().$type<{name:string;guidance:string;max:number}[]>().notNull(),createdAt:created(),
},t=>[index().on(t.classroom)]);
export const assignmentTeams=pgTable('assignment_teams',{
  id:uuid().primaryKey().defaultRandom(),assignment:uuid().notNull().references(()=>classroomAssignments.id,{onDelete:'restrict'}),
  leader:text().notNull().references(()=>users.id),name:text().notNull(),createdAt:created(),
},t=>[index().on(t.assignment)]);
export const assignmentTeamMembers=pgTable('assignment_team_members',{
  assignment:uuid().notNull().references(()=>classroomAssignments.id,{onDelete:'restrict'}),
  team:uuid().notNull().references(()=>assignmentTeams.id,{onDelete:'cascade'}),user:text().notNull().references(()=>users.id),createdAt:created(),
},t=>[primaryKey({columns:[t.assignment,t.user]}),index().on(t.team)]);
export const assignmentLinks=pgTable('assignment_links',{
  assignment:uuid().notNull().references(()=>classroomAssignments.id,{onDelete:'restrict'}),subject:text().notNull(),
  project:uuid().references(()=>projects.id,{onDelete:'set null'}),createdAt:created(),
},t=>[primaryKey({columns:[t.assignment,t.subject]}),index().on(t.project)]);
export const assignmentExtensions=pgTable('assignment_extensions',{
  assignment:uuid().notNull().references(()=>classroomAssignments.id,{onDelete:'restrict'}),subject:text().notNull(),
  deadline:timestamp({withTimezone:true}).notNull(),reason:text().notNull(),
},t=>[primaryKey({columns:[t.assignment,t.subject]})]);
export const classroomAttempts=pgTable('classroom_attempts',{
  id:uuid().primaryKey().defaultRandom(),assignment:uuid().notNull().references(()=>classroomAssignments.id,{onDelete:'restrict'}),
  actor:text().notNull().references(()=>users.id),subject:text().notNull(),roster:jsonb().$type<string[]>().notNull(),
  label:text().notNull(),number:integer().notNull(),request:uuid().notNull(),title:text().notNull(),
  snapshot:uuid().notNull(),fingerprint:text().notNull(),manifest:jsonb().notNull(),validation:jsonb().notNull(),
  late:boolean().notNull(),policyVersion:integer('policy_version').notNull(),rubric:jsonb().$type<{name:string;guidance:string;max:number}[]>().notNull(),
  createdAt:created(),
},t=>[unique().on(t.assignment,t.subject,t.number),unique().on(t.assignment,t.actor,t.request),index().on(t.assignment,t.createdAt),index().on(t.snapshot),index().using('gin',t.roster)]);
export const classroomArtifacts=pgTable('classroom_artifacts',{
  attempt:uuid().primaryKey().references(()=>classroomAttempts.id,{onDelete:'restrict'}),bytes:bytea().notNull(),
});
export const classroomEvaluations=pgTable('classroom_evaluations',{
  attempt:uuid().primaryKey().references(()=>classroomAttempts.id,{onDelete:'restrict'}),
  actor:text().notNull().references(()=>users.id),marks:jsonb().$type<{score:number;feedback:string}[]>().notNull(),
  feedback:text().notNull(),total:integer().notNull(),status:text({enum:['draft','finalized','published','revised']}).notNull(),
  updatedAt:created(),
});
export const classroomGradeRevisions=pgTable('classroom_grade_revisions',{
  id:uuid().primaryKey().defaultRandom(),attempt:uuid().notNull().references(()=>classroomAttempts.id,{onDelete:'restrict'}),
  actor:text().notNull().references(()=>users.id),record:jsonb().notNull(),reason:text().notNull(),createdAt:created(),
},t=>[index().on(t.attempt,t.createdAt)]);
export const classroomAnnouncements=pgTable('classroom_announcements',{
  id:uuid().primaryKey().defaultRandom(),classroom:uuid().notNull().references(()=>classrooms.id,{onDelete:'restrict'}),
  title:text().notNull(),body:text().notNull(),publishAt:timestamp('publish_at',{withTimezone:true}).notNull(),
  expires:timestamp({withTimezone:true}),archivedAt:timestamp('archived_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.classroom,t.publishAt)]);

export const classroomIndividualGrades=pgTable('classroom_individual_grades',{
  id:uuid().primaryKey().defaultRandom(),attempt:uuid().notNull().references(()=>classroomAttempts.id,{onDelete:'restrict'}),
  student:text().notNull().references(()=>users.id),actor:text().notNull().references(()=>users.id),
  total:integer().notNull(),base:integer().notNull(),feedback:text().notNull(),reason:text().notNull(),createdAt:created(),
},t=>[index().on(t.attempt,t.student,t.createdAt)]);

export const assignmentTeamInvites=pgTable('assignment_team_invites',{
  id:uuid().primaryKey().defaultRandom(),assignment:uuid().notNull().references(()=>classroomAssignments.id,{onDelete:'restrict'}),
  team:uuid().notNull().references(()=>assignmentTeams.id,{onDelete:'cascade'}),recipient:text().notNull().references(()=>users.id),
  sender:text().notNull().references(()=>users.id),status:text({enum:['pending','accepted','declined','revoked']}).notNull().default('pending'),
  expires:timestamp({withTimezone:true}).notNull(),createdAt:created(),
},t=>[unique().on(t.team,t.recipient),index().on(t.assignment,t.recipient)]);

export const classroomFeedbackNotes=pgTable('classroom_feedback_notes',{
  id:uuid().primaryKey().defaultRandom(),attempt:uuid().notNull().references(()=>classroomAttempts.id,{onDelete:'restrict'}),
  actor:text().notNull().references(()=>users.id),recipient:text().references(()=>users.id),
  kind:text({enum:['source','clarification','acknowledgment']}).notNull(),path:text(),line:integer(),body:text().notNull(),createdAt:created(),
},t=>[index().on(t.attempt,t.createdAt),index().on(t.recipient)]);

export const assignmentPolicyVersions=pgTable('assignment_policy_versions',{
  assignment:uuid().notNull().references(()=>classroomAssignments.id,{onDelete:'restrict'}),
  version:integer().notNull(),content:jsonb().notNull(),createdAt:created(),
},t=>[primaryKey({columns:[t.assignment,t.version]})]);

export const githubAccounts=pgTable('github_accounts',{
  user:text().primaryKey().references(()=>users.id,{onDelete:'cascade'}),
  providerId:text('provider_id').notNull().unique(),login:text().notNull(),avatar:text(),
  access:text().notNull(),refresh:text().notNull(),expires:timestamp({withTimezone:true}).notNull(),createdAt:created(),
});
export const githubOAuthStates=pgTable('github_oauth_states',{
  hash:text().primaryKey(),user:text().notNull().references(()=>users.id,{onDelete:'cascade'}),verifier:text().notNull(),
  expires:timestamp({withTimezone:true}).notNull(),
},t=>[index().on(t.user),index().on(t.expires)]);
export const githubLinks=pgTable('github_links',{
  project:uuid().primaryKey().references(()=>projects.id,{onDelete:'cascade'}),owner:text().notNull().references(()=>users.id),
  repository:text().notNull(),installation:text().notNull(),slug:text().notNull(),branch:text().notNull(),private:boolean().notNull(),
  base:text().notNull(),tree:text().notNull(),
  entries:jsonb().$type<Record<string,{sha:string;mode:string}>>().notNull(),
  remote:text(),syncedAt:timestamp('synced_at',{withTimezone:true}),createdAt:created(),
},t=>[index().on(t.repository),index().on(t.installation)]);
export const githubStages=pgTable('github_stages',{
  project:uuid().notNull().references(()=>githubLinks.project,{onDelete:'cascade'}),path:text().notNull(),
  sha:text(),mode:text().notNull(),content:bytea(),createdAt:created(),
},t=>[primaryKey({columns:[t.project,t.path]})]);
export const githubOperations=pgTable('github_operations',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  actor:text().notNull().references(()=>users.id),kind:text().notNull(),status:text().notNull(),base:text().notNull(),commit:text(),
  summary:text().notNull(),createdAt:created(),
},t=>[index().on(t.project,t.createdAt)]);
export const githubWebhookDeliveries=pgTable('github_webhook_deliveries',{
  id:text().primaryKey(),event:text().notNull(),createdAt:created(),
});

export const githubReferences=pgTable('github_references',{
  id:uuid().defaultRandom().primaryKey(),project:uuid().notNull().references(()=>githubLinks.project,{onDelete:'cascade'}),
  author:text().notNull().references(()=>users.id),kind:text({enum:['pull','issue']}).notNull(),number:integer().notNull(),
  task:uuid().references(()=>tasks.id,{onDelete:'cascade'}),review:uuid().references(()=>codeReviews.id,{onDelete:'cascade'}),
  createdAt:created(),
},t=>[unique().on(t.project,t.kind,t.number,t.task),unique().on(t.project,t.kind,t.number,t.review),index().on(t.project),
  check('github_reference_target',sql`(${t.task} is not null) <> (${t.review} is not null)`)]);

export const githubPolicy=pgTable('github_policy',{id:integer().primaryKey(),enabled:boolean().default(true).notNull()},t=>[check('github_policy_singleton',sql`${t.id}=1`)]);

export const academicReportGrants=pgTable('academic_report_grants',{
  report:uuid().notNull().references(()=>academicReports.id,{onDelete:'cascade'}),project:uuid().notNull(),recipient:text().notNull(),
  expires:timestamp({withTimezone:true}).notNull(),createdAt:created(),
},t=>[primaryKey({columns:[t.report,t.recipient]}),index().on(t.project,t.recipient,t.expires),
  foreignKey({columns:[t.project,t.recipient],foreignColumns:[members.project,members.user]}).onDelete('cascade')]);

export const workspaceRunSettings=pgTable('workspace_run_settings',{
  project:uuid().notNull().references(()=>projects.id,{onDelete:'cascade'}),
  scope:text().notNull(),
  revision:integer().notNull().default(1),
  configuration:jsonb().notNull(),
  updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[primaryKey({columns:[t.project,t.scope]}),index().on(t.scope)]);

export const rateLimitWindows=pgTable('rate_limit_windows',{
  actor:text().notNull().references(()=>users.id,{onDelete:'cascade'}),operation:text().notNull(),
  bucket:timestamp({withTimezone:true}).notNull(),used:integer().notNull(),
},t=>[primaryKey({columns:[t.actor,t.operation]})]);

import {z} from 'zod';
import {filePath,id,userKey} from '@codesync/shared';

export const statuses=['draft','open','in-review','changes-requested','approved','closed'] as const;
const title=z.string().trim().min(1).max(100);
const body=z.string().trim().min(1).max(4000);
const line=z.number().int().min(1).max(1000000);
const selected=z.object({file:id,start:line.optional(),end:line.optional(),expected:z.string().max(8000).optional()});
export const reviewCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('create'),title,description:z.string().trim().max(4000),reviewers:z.array(userKey).max(10).default([]),
    files:z.array(selected).max(12).default([]),base:id.optional(),target:id.optional()}),
  z.object({type:z.literal('assign'),review:id,reviewers:z.array(userKey).max(10)}),
  z.object({type:z.literal('status'),review:id,status:z.enum(statuses)}),
  z.object({type:z.literal('archive'),review:id}),
  z.object({type:z.literal('thread'),review:id,file:id.optional(),start:line.optional(),end:line.optional(),body,replacement:z.string().max(8000).optional()}),
  z.object({type:z.literal('reply'),review:id,thread:id,body}),
  z.object({type:z.literal('comment'),review:id,comment:id,body:body.optional(),remove:z.boolean().optional()}),
  z.object({type:z.literal('resolve'),review:id,thread:id,resolved:z.boolean()}),
  z.object({type:z.literal('task'),review:id,thread:id.optional(),task:id.optional(),title:title.optional()}),
  z.object({type:z.literal('prepare-suggestion'),review:id,thread:id}),
  z.object({type:z.literal('suggestion'),review:id,thread:id,status:z.enum(['rejected','outdated','applied']),offset:z.number().int().min(0).max(1048576).optional(),expected:z.string().regex(/^[a-f0-9]{64}$/).optional()}),
]);
export type ReviewCommand=z.infer<typeof reviewCommand>;
export const debugCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('create'),title,problem:body,participants:z.array(userKey).max(19)}),
  z.object({type:z.literal('invite'),session:id,participants:z.array(userKey).max(19)}),
  z.object({type:z.literal('join'),session:id,joined:z.boolean()}),
  z.object({type:z.literal('entry'),session:id,kind:z.enum(['note','discussion','diagnostic','execution','bookmark','fix','source']),
    body,file:id.optional(),line:line.optional(),task:id.optional(),
    observedRevision:z.string().regex(/^[a-f0-9]{64}$/).optional(),executionSource:z.enum(['JavaScript','TypeScript','Python','SQLite','Website preview']).optional(),confirmed:z.literal(true)}),
  z.object({type:z.literal('annotation'),session:id,entry:id,resolved:z.boolean()}),
  z.object({type:z.literal('resolve'),session:id,cause:body,solution:body,remaining:z.string().trim().max(4000),summary:z.string().trim().max(500).optional(),evidence:z.array(id).max(12).default([])}),
  z.object({type:z.literal('reopen'),session:id}),
]);
export type DebugCommand=z.infer<typeof debugCommand>;
export const reviewFilter=z.object({status:z.enum(statuses).optional(),search:z.string().trim().max(100).optional(),reviewer:userKey.optional(),mine:z.boolean().optional(),
  from:z.iso.date().optional(),to:z.iso.date().optional(),archived:z.boolean().optional(),page:z.number().int().min(1).max(100).default(1)});
export const replayFilter=z.object({lineage:id.optional(),folder:filePath.optional(),snapshot:id.optional(),kind:z.enum(['recorded','snapshot']).optional(),
  from:z.iso.date().optional(),to:z.iso.date().optional(),page:z.number().int().min(1).max(100).default(1)});

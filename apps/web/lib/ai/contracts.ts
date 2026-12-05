import {z} from 'zod';

export const actions=['Ask about project','Explain selection','Explain file','Explain concept','Explain architecture','Explain functions and classes','Explain compiler error','Explain runtime error','Suggest bug fixes','Suggest improvements','Suggest refactoring','Suggest tests','Draft documentation','Generate comments','Time complexity','Space complexity','Explain algorithm','Explain dependencies','Draft README'] as const;
export const categories=['Programming','Project understanding','Architecture','Implementation','Algorithms','Database','Security','Testing','Debugging','Performance','Deployment','Design decisions'] as const;
export const difficulty=['Beginner','Intermediate','Advanced'] as const;
export const scope=z.object({project:z.uuid().optional(),files:z.array(z.uuid()).max(8).default([]),folders:z.array(z.string().max(240)).max(3).default([]),
  structure:z.boolean().default(false),description:z.boolean().default(false),
  selection:z.object({file:z.uuid(),text:z.string().max(12000),clipped:z.boolean().optional()}).optional(),
  buffer:z.object({file:z.uuid(),text:z.string().max(12000),clipped:z.boolean().optional()}).optional(),
  diagnostics:z.string().max(4000).optional()});
const base=z.object({scope,nonce:z.uuid(),consent:z.literal(true),preview:z.string().regex(/^[0-9a-f]{64}$/)});
export const generation=z.discriminatedUnion('feature',[
  base.extend({feature:z.literal('coding'),conversation:z.uuid().optional(),action:z.enum(actions),prompt:z.string().trim().min(1).max(4000)}),
  base.extend({feature:z.literal('questions'),title:z.string().trim().min(1).max(100),difficulty:z.enum([...difficulty,'Mixed']),categories:z.array(z.enum(categories)).min(1).max(12),count:z.number().int().min(1).max(8),set:z.uuid().optional(),replace:z.uuid().optional()}),
  base.extend({feature:z.literal('feedback'),session:z.uuid(),position:z.number().int().min(0).max(79),answer:z.string().trim().min(1).max(6000)}),
]);
export type Generation=z.infer<typeof generation>;
export type Scope=z.infer<typeof scope>;
export const question=z.object({
  question:z.string().min(1).max(500),category:z.enum(categories),difficulty:z.enum(difficulty),answer:z.string().min(1).max(2000),
  explanation:z.string().max(1200),references:z.array(z.string().max(240)).max(5),followUps:z.array(z.string().max(400)).max(3),
});
export const questionOutput=z.object({questions:z.array(question).min(1).max(8)});
export type Question=z.infer<typeof question>;
export const feedbackOutput=z.object({
  strengths:z.array(z.string().max(400)).max(6),incorrect:z.array(z.string().max(400)).max(6),missing:z.array(z.string().max(400)).max(6),
  improvements:z.array(z.string().max(400)).max(6),example:z.string().max(2000),followUp:z.string().max(400),
});
export type Feedback=z.infer<typeof feedbackOutput>;

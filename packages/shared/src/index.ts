import { z } from 'zod';

export const roles = ['owner', 'editor', 'viewer'] as const;
export const columns = ['todo', 'doing', 'review', 'done'] as const;
export const canWrite = (role: typeof roles[number]) => role === 'owner' || role === 'editor';
export const id = z.uuid();
export const title = z.string().trim().min(1).max(100);
export const projectInput = z.object({ name: title, description: z.string().trim().max(600) });
export const filePath = z.string().min(1).max(240).refine(path =>
  path.split('/').every(segment => /^[\w.-][\w .-]*$/.test(segment) &&
    segment !== '.' && segment !== '..' && !segment.endsWith('.') && !segment.endsWith(' ')));
export const textLimit = 131072;
export const documentKey = z.tuple([id, id]);
export const messageInput = z.object({ project: id, nonce: id, body: z.string().trim().min(1).max(4000) });


export const within = (path:string, root:string) => path === root || path.startsWith(root + '/');

export function parentPaths(path:string) {
  const parts = path.split('/');
  return parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('/'));
}

export function validTreePath(path:string) {
  return filePath.safeParse(path).success && path.split('/').length <= 24;
}

export type PathEntry = {path:string; kind:'folder'|'file'};

export function pathConflict(existing:PathEntry[], entry:PathEntry) {
  return existing.some(row =>
    row.path === entry.path ||
    (row.kind === 'file' && within(entry.path,row.path)) ||
    (entry.kind === 'file' && within(row.path,entry.path)));
}

export function relocatePath(path:string, source:string, target:string) {
  return target + path.slice(source.length);
}

export const messageLanguages = ['plain','javascript','typescript','python','html','css','sql','json'] as const;
export const messageEmojis = ['👍','❤️','🎉','👀','✅','🚀'] as const;
export const userKey = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
export const usernameInput = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{2,23}$/)
  .refine(value=>!['admin','administrator','support','codesync','moderator','system','root','staff','security'].includes(value));
export const sendChatInput = z.object({
  conversation:id,nonce:id,
  body:z.string().trim().max(4000).default(''),
  reply:id.optional(),
  snippet:z.string().min(1).max(6000).optional(),
  language:z.enum(messageLanguages).optional(),
  reference:id.optional(),
  referenceLine:z.number().int().min(1).max(1000000).optional(),
  attachments:z.array(id).max(4).default([]),
}).refine(value=>Boolean(value.body||value.snippet||value.reference||value.attachments.length),'A message needs content');
export const chatCommand = z.discriminatedUnion('type',[
  z.object({type:z.literal('send'),data:sendChatInput}),
  z.object({type:z.literal('edit'),conversation:id,message:id,body:z.string().trim().min(1).max(4000)}),
  z.object({type:z.literal('delete'),conversation:id,message:id}),
  z.object({type:z.literal('react'),conversation:id,message:id,emoji:z.enum(messageEmojis),enabled:z.boolean()}),
  z.object({type:z.literal('pin'),conversation:id,message:id,enabled:z.boolean()}),
  z.object({type:z.literal('read'),conversation:id,sequence:z.number().int().min(0).max(2147483647)}),
  z.object({type:z.literal('settings'),conversation:id,muted:z.boolean().optional(),archived:z.boolean().optional()}),
  z.object({type:z.literal('report'),conversation:id,message:id,reason:z.string().trim().min(3).max(500)}),
  z.object({type:z.literal('request'),target:userKey}),
  z.object({type:z.literal('respond'),conversation:id,decision:z.enum(['accepted','declined','cancelled'])}),
  z.object({type:z.literal('block'),target:userKey,enabled:z.boolean()}),
  z.object({type:z.literal('profile'),username:usernameInput,allowRequests:z.boolean(),showPresence:z.boolean()}),
]);
export const messagingFrame = z.discriminatedUnion('type',[
  z.object({type:z.literal('auth'),token:z.string().min(1).max(4096)}),
  z.object({type:z.literal('subscribe'),conversation:id}),
  z.object({type:z.literal('unsubscribe'),conversation:id}),
  z.object({type:z.literal('sync'),conversation:id,after:z.number().int().min(0).max(2147483647).optional()}),
  z.object({type:z.literal('typing'),conversation:id,active:z.boolean()}),
  z.object({type:z.literal('send'),data:sendChatInput}),
]);

export const projectLanguages=['Mixed','HTML','JavaScript','TypeScript','Python','C','C++','Java','PHP','Rust','Go','Other'] as const;
export const projectStatuses=['Planning','In progress','On hold','Completed'] as const;
export const templateNames=['Blank','Website','JavaScript','TypeScript','Python','C','C++','Java','PHP'] as const;
const deadlineInput=z.union([z.literal(''),z.iso.date()]).default('');
export const projectDetails=projectInput.extend({
  language:z.enum(projectLanguages).default('Mixed'),
  status:z.enum(projectStatuses).default('Planning'),
  deadline:deadlineInput,
  tags:z.string().max(210).default('').transform(value=>[...new Set(value.split(',').map(tag=>tag.trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(25)).max(8)),
});
export const newProjectInput=projectDetails.extend({template:z.enum(templateNames).default('Blank')});
export const defaultEditorPreferences={
  theme:'dark',font:'monospace',fontSize:14,lineHeight:22,tabSize:2,indent:'spaces',wrap:'off',
  minimap:false,numbers:'on',whitespace:'none',brackets:'languageDefined',cursor:'line',
} as const;
export const editorPreferences=z.object({
  theme:z.enum(['dark','light','system','hc-black','hc-light']).default('dark'),
  font:z.enum(['monospace','Consolas','Cascadia Code','JetBrains Mono']).default('monospace'),
  fontSize:z.number().int().min(10).max(30).default(14),
  lineHeight:z.number().int().min(15).max(46).default(22),
  tabSize:z.number().int().min(1).max(8).default(2),
  indent:z.enum(['spaces','tabs']).default('spaces'),
  wrap:z.enum(['on','off']).default('off'),minimap:z.boolean().default(false),
  numbers:z.enum(['on','off','relative']).default('on'),
  whitespace:z.enum(['none','boundary','selection','all']).default('none'),
  brackets:z.enum(['always','languageDefined','beforeWhitespace','never']).default('languageDefined'),
  cursor:z.enum(['line','block','underline']).default('line'),
});
export type EditorPreferences=z.infer<typeof editorPreferences>;

export const taskPriorities=['Low','Medium','High','Urgent'] as const;
export const taskViews=['Kanban','List','Calendar','My Tasks','Archive'] as const;
export const contributionCategories=['Research','System design','UI/UX','Testing','Debugging','Documentation','Planning','Presentation','Coordination','Other'] as const;
export const taskFields=z.object({
  title,description:z.string().trim().max(5000).default(''),priority:z.enum(taskPriorities).default('Medium'),
  deadline:z.iso.date().nullable().default(null),category:z.string().trim().max(40).default(''),
  labels:z.array(z.string().trim().min(1).max(25)).max(8).default([]),
  assignees:z.array(userKey).max(20).default([]),
});
export const taskCommand=z.discriminatedUnion('type',[
  z.object({type:z.literal('create'),fields:taskFields,reference:id.optional(),startLine:z.number().int().min(1).max(1000000).optional(),endLine:z.number().int().min(1).max(1000000).optional()}),
  z.object({type:z.literal('edit'),task:id,fields:taskFields}),
  z.object({type:z.literal('move'),task:id,status:z.enum(columns),before:id.optional()}),
  z.object({type:z.literal('duplicate'),task:id}),
  z.object({type:z.literal('archive'),task:id,enabled:z.boolean()}),
  z.object({type:z.literal('delete'),task:id}),
  z.object({type:z.literal('restore'),task:id}),
  z.object({type:z.literal('comment'),task:id,body:z.string().trim().min(1).max(2000)}),
  z.object({type:z.literal('add-item'),task:id,kind:z.enum(['checklist','subtask']),title}),
  z.object({type:z.literal('item'),task:id,item:id,checked:z.boolean().optional(),remove:z.boolean().optional()}),
  z.object({type:z.literal('dependency'),task:id,prerequisite:id,enabled:z.boolean()}),
  z.object({type:z.literal('link-file'),task:id,file:id,startLine:z.number().int().min(1).max(1000000).optional(),endLine:z.number().int().min(1).max(1000000).optional()}),
  z.object({type:z.literal('unlink-file'),task:id,link:id}),
]);
export const contributionFields=z.object({
  title,description:z.string().trim().max(2500),category:z.enum(contributionCategories),day:z.iso.date(),
  minutes:z.number().int().min(1).max(1440).nullable(),task:id.nullable(),file:id.nullable(),
});

export function isSensitiveProjectPath(path:string){
  return path.toLowerCase().split('/').some(segment=>/^(?:\.env(?:\.|$)|\.npmrc$|\.pypirc$|\.netrc$|id_(?:rsa|dsa|ecdsa|ed25519)|.*\.(?:pem|p12|pfx|key|jks)$|.*(?:credential|secret|storage[-_]?state|auth[-_]?state|service[-_]?account).*)/.test(segment));
}

export * from './document-save.ts';

export * from './deployment.ts';

import {z} from 'zod';

export const identifier=z.uuid();
export const short=z.string().trim().min(1).max(120);
export const reason=z.string().trim().min(4).max(1200);
export const permissions=['members','enrollment','assignments','submissions','evaluate','announcements'] as const;
export const classroomInput=z.object({name:short,timezone:z.string().min(1).max(80).refine(value=>{
  try{new Intl.DateTimeFormat('en',{timeZone:value});return true;}catch{return false;}
},'Use an IANA timezone such as Asia/Dhaka.'),capacity:z.coerce.number().int().min(1).max(150),institution:z.string().max(120),
department:z.string().max(120),courseCode:z.string().max(60),courseTitle:z.string().max(120),semester:z.string().max(60),year:z.string().max(20),section:z.string().max(60),description:z.string().max(2000)});
export const facultyInput=z.object({institution:z.string().max(160),department:z.string().max(120),designation:z.string().max(120),
email:z.union([z.email().max(180),z.literal('')]),reference:z.string().max(100),reason:z.string().max(1200)});
const instant=z.iso.datetime({offset:true}).transform(value=>new Date(value).toISOString());
export const policyInput=z.object({opens:instant,deadline:instant,publishAt:instant.optional(),grace:z.number().int().min(0).max(10080),
attempts:z.number().int().min(1).max(10),minTeam:z.number().int().min(1).max(12),maxTeam:z.number().int().min(1).max(12),
maxMarks:z.number().int().min(1).max(1000),requireReadme:z.boolean(),requireAcademic:z.boolean(),requireSnapshot:z.boolean(),
requireReport:z.boolean(),requireDocs:z.boolean(),latestOnly:z.boolean(),allowIndividualAdjustments:z.boolean().default(false),
  maxEntryKiB:z.number().int().min(1).max(3072).default(3072),allowedExtensions:z.array(z.string().regex(/^[a-z0-9]{1,12}$/i)).max(40).default([]),rubric:identifier.optional(),template:z.enum(['blank','web','research']).default('blank'),
objectives:z.string().max(2000).default(''),recommendedRuntime:z.enum(['javascript','typescript','python','sqlite','preview']).optional()}).refine(value=>value.opens<=value.deadline&&value.minTeam<=value.maxTeam,'Check the opening date, deadline and team size.');
export const assignmentInput=z.object({title:short,instructions:z.string().trim().min(1).max(12000),mode:z.enum(['individual','team']),policy:policyInput});
export const criterionInput=z.object({name:short,guidance:z.string().max(1500),max:z.number().int().min(1).max(1000)});
export const marksInput=z.array(z.object({score:z.number().int().min(0).max(1000),feedback:z.string().max(2500)})).max(24);
export type Policy=z.infer<typeof policyInput>;
export function effectiveWindow(policy:Policy,extension:Date|undefined,now:Date){
  const deadline=Math.max(Date.parse(policy.deadline),extension?.getTime()??0);
  return {open:now.getTime()>=Date.parse(policy.opens)&&now.getTime()<=deadline+policy.grace*60000,late:now.getTime()>deadline};
}
export const csvCell=(value:unknown)=>{
  const text=String(value??'');
  return '"'+(/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/u.test(text)?"'":'')+text.replaceAll('"','""')+'"';
};

import {and,count,eq,gt,or,sql} from 'drizzle-orm';
import {academicReportGrants,academicReports,audit,membership,PlatformError,projectScope,type Transaction} from '@codesync/db';
import {reportInput} from './contracts';

export function activeGrant(project:string,user:string,now=new Date()){
  return sql`exists(select 1 from academic_report_grants g join members m on m.project=g.project
      join users u on u.id=m."user"
      where g.report=${academicReports.id} and g.project=${project} and g.recipient=${user} and g.expires>${now}
        and m."user"=${academicReports.creator} and m.role='owner' and u.disabled_at is null)`;
}
export async function downloadableReport(tx:Transaction,project:string,user:string,id:string){
  await projectScope(tx,project,user,'read');
  const [report]=await tx.select({data:academicReports.data}).from(academicReports).where(and(
    eq(academicReports.project,project),eq(academicReports.id,id),or(eq(academicReports.creator,user),activeGrant(project,user))));
  return report;
}
export async function changeReportGrant(tx:Transaction,project:string,user:string,id:string,recipient:string,revoke:boolean,now=new Date()){
  const scope=await projectScope(tx,project,user,revoke?'read':'owner');
  if(scope.role!=='owner')throw new PlatformError('Project owner access required.',403);
  const [report]=await tx.select().from(academicReports).where(and(eq(academicReports.project,project),eq(academicReports.id,id),eq(academicReports.creator,user)));
  if(!report?.data)throw new PlatformError('Choose a generated report you own.',404);
  const match=and(eq(academicReportGrants.report,id),eq(academicReportGrants.project,project),eq(academicReportGrants.recipient,recipient));
  if(revoke)await tx.delete(academicReportGrants).where(match);
  else{
    const parsed=reportInput.safeParse(report.configuration);
    if(!parsed.success||parsed.data.identifiers||parsed.data.kind==='debugging'||parsed.data.sections.includes('Debugging')||
      parsed.data.sections.includes('Documentation')||parsed.data.docs.length||parsed.data.technical.length||parsed.data.notes)
      throw new PlatformError('Generate a report without identifiers, invite-only debugging, documents or freeform notes before sharing.',409);
    if(recipient===user||!await membership(project,recipient,tx))throw new PlatformError('Choose a current project member.',404);
    const [quota]=await tx.select({total:count()}).from(academicReportGrants).where(and(eq(academicReportGrants.report,id),gt(academicReportGrants.expires,now)));
    const [existing]=await tx.select().from(academicReportGrants).where(match);
    if(quota.total>=10&&(!existing||existing.expires<=now))throw new PlatformError('Revoke an existing grant before sharing this report again.',413);
    const expires=new Date(now.getTime()+7*86400000);
    await tx.insert(academicReportGrants).values({report:id,project,recipient,expires}).onConflictDoUpdate({target:[academicReportGrants.report,academicReportGrants.recipient],set:{expires}});
  }
  await audit(tx,user,revoke?'academic.report.revoke':'academic.report.share','report',id,'Recipient-scoped project report access updated');
}

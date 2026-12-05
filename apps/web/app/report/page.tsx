import Link from 'next/link';
import {ReportForm} from './report-form';
export default async function Report({searchParams}:{searchParams:Promise<{kind?:string;target?:string}>}){
  const query=await searchParams;
  return <main className="dashboard overview"><Link href="/dashboard">Projects</Link><h1>Report abuse</h1>
    <p>Only the moderation team can review your report. Describe the relevant incident without including credentials or unrelated private information.</p>
    <ReportForm kind={query.kind} target={query.target}/></main>;
}

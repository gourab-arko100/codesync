import { notFound, permanentRedirect } from 'next/navigation';
import { Header, Footer } from '../site';

const pages: Record<string, {title: string; paragraphs: string[]}> = {
  about: {title:'About CodeSync', paragraphs:['CodeSync is a collaborative development workspace for software teams and academic group projects.']},
  privacy: {title:'Privacy', paragraphs:['CodeSync stores Clerk identity details, project membership, source documents, messages, and project activity. Project access depends on membership.', 'If you explicitly send an AI request, CodeSync sends the reviewed content to Google Gemini. The provider may process or retain it under the terms for the configured API service and account tier. Conversations and viva records are private and deletable in CodeSync. Deleting local records does not remove data held by the provider.', 'Classrooms retain enrollment records, submitted artifacts and grade history. Instructors and authorized assistants have scoped access. Other students cannot see your private academic results. Removing classroom access can preserve records already submitted. CodeSync administrators can manage faculty access and quarantine classrooms without general access to student work.', 'Connecting GitHub is optional. CodeSync encrypts the GitHub App tokens it uses to perform requested repository operations. Only selected project source or explicitly entered GitHub text is sent when you use the integration. Disconnecting removes CodeSync credentials while preserving projects.', 'Layout and runtime preferences are cleaned up when the workspace sees an account switch. Project owners can grant a current member temporary access to eligible generated reports. Revocation prevents future downloads. Copies already downloaded remain with the recipient.', 'For privacy inquiries or deletion requests, contact the operator of the CodeSync instance you use. This page describes the software’s data handling. Operators set their own service policies.']},
  terms: {title:'Terms', paragraphs:['Use CodeSync only for projects and materials you are authorized to share. Use project invitations with teammates you intend to grant access.', 'Operators of individual deployments set their own hosting and use terms.']},
  setup: {title:'Connect this CodeSync instance', paragraphs:['Set the Clerk publishable and secret keys, then configure PostgreSQL and start the collaboration service. The project README includes the commands and environment file locations.']},
};
const aliases:Record<string,string>={features:'/guide#features','how-it-works':'/guide#how-it-works',docs:'/guide#docs'};
export function generateStaticParams() {
  return [...Object.keys(pages),...Object.keys(aliases)].map(info=>({info}));
}
export async function generateMetadata({params}:{params:Promise<{info:string}>}){
  const {info}=await params;
  if(!Object.hasOwn(pages,info))return {};
  const page=pages[info];
  return {title:page.title,description:page.paragraphs[0],alternates:{canonical:'/'+info}};
}
export default async function Info({params}: {params: Promise<{info: string}>}) {
  const {info} = await params;
  if(Object.hasOwn(aliases,info))permanentRedirect(aliases[info]);
  const page = Object.hasOwn(pages, info) ? pages[info] : undefined;
  if (!page) notFound();
  return <><Header/><main id="main-content" tabIndex={-1} className="readable"><h1>{page.title}</h1>{page.paragraphs.map(p => <p key={p}>{p}</p>)}</main><Footer/></>;
}

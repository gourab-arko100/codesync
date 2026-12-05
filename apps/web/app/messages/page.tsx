import { notFound } from 'next/navigation';
import { listChats } from '@codesync/db';
import { id } from '@codesync/shared';
import { session } from '../../lib/session';
import { Inbox } from './inbox';

export const metadata={title:'Messages'};
export default async function Messages({searchParams}:{searchParams:Promise<{conversation?:string}>}) {
  const user=await session();
  if(!user)notFound();
  const requested=id.safeParse((await searchParams).conversation);
  return <Inbox user={user.id} selected={requested.success?requested.data:undefined} initial={await listChats(user.id)}/>;
}

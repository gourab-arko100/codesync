import { auth, currentUser } from '@clerk/nextjs/server';
import {stagingAllows} from '@codesync/shared';
import { database, users } from '@codesync/db';

export async function session() {
  if(!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)return null;
  const { userId } = await auth.protect();
  if(!stagingAllows(userId,process.env))return null;
  const db = database();
  let row = await db.query.users.findFirst({where: (u, {eq}) => eq(u.id, userId)});
  if (!row) {
    const profile = await currentUser();
    if (!profile) return null;
    await db.insert(users).values({
      id: userId, registeredAt:new Date(), name: profile.fullName || profile.username || 'CodeSync member', image: profile.imageUrl,
    }).onConflictDoNothing();
    row = await db.query.users.findFirst({where: (u, {eq}) => eq(u.id, userId)});
  }
  return row && !row.disabledAt ? row : null;
}

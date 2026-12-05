import type { NextRequest } from 'next/server';
import { verifyWebhook } from '@clerk/nextjs/webhooks';
import { database, finalizeAccountDeletion } from '@codesync/db';

export async function POST(request: NextRequest) {
  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try { event = await verifyWebhook(request); }
  catch { return new Response('Invalid signature', {status: 400}); }
  const db = database();
  if (event.type === 'user.deleted' && event.data.id) {
    const user=event.data.id;
    await db.transaction(tx=>finalizeAccountDeletion(tx,user,new Date(event.timestamp)));
  }
  return new Response(null, {status: 204});
}


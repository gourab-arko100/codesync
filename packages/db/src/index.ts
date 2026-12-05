import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';
import {databaseConnectionUrl} from './connection-url.ts';
export * from './schema.ts';

function connect() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new pg.Pool({connectionString: databaseConnectionUrl(process.env.DATABASE_URL), max: 5, connectionTimeoutMillis: 5000});
  pool.on('error', error => console.error('Idle database connection failed', error.name));
  return drizzle(pool, {schema});
}
let connection: ReturnType<typeof connect> | undefined;
export const database = () => connection ??= connect();
export type Transaction = Parameters<Parameters<ReturnType<typeof database>['transaction']>[0]>[0];

export async function membership(project: string, user: string, db: ReturnType<typeof database> | Transaction = database()) {
  const [row] = await db.select({role: schema.members.role}).from(schema.members)
    .innerJoin(schema.projects,eq(schema.projects.id,schema.members.project))
    .innerJoin(schema.users, eq(schema.users.id, schema.members.user))
    .where(and(eq(schema.members.project, project), eq(schema.members.user, user), isNull(schema.users.disabledAt),isNull(schema.projects.quarantinedAt)));
  return row?.role;
}


export * from './chat-access.ts';
export * from './chat-mutations.ts';
export * from './chat-reads.ts';
export * from './project-features.ts';
export * from './tasks-service.ts';
export * from './snapshots.ts';

export * from './platform.ts';
export * from './platform-maintenance.ts';
export * from './account-lifecycle.ts';
export * from './storage-maintenance.ts';

export * from './replay.ts';

export * from './rate-limits.ts';

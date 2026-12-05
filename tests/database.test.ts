import {drizzle} from 'drizzle-orm/pglite';
import {databaseConnectionUrl} from '../packages/db/src/connection-url';
import {assertDocumentAccess} from '../apps/realtime/src/document-access';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, test } from 'vitest';

const db = new PGlite();
const project = crypto.randomUUID();
const nonce = crypto.randomUUID();
beforeAll(async () => {
  const folder = new URL('../packages/db/drizzle/', import.meta.url);
  for (const file of (await readdir(folder)).filter(path => path.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, folder), 'utf8'));
  }
  await db.exec("INSERT INTO users (id, name) VALUES ('owner','Owner'), ('viewer','Viewer')");
  await db.query("INSERT INTO projects (id, name, description) VALUES ($1,'Team project','')", [project]);
  await db.query("INSERT INTO members VALUES ($1,'owner','owner'), ($1,'viewer','viewer')", [project]);
}, 20000);
afterAll(async () => { await db.close(); });

test('migration enforces uniqueness of paths inside a project', async () => {
  await db.query("INSERT INTO files (project, path) VALUES ($1,'src/main.ts')", [project]);
  await expect(db.query("INSERT INTO files (project, path) VALUES ($1,'src/main.ts')", [project])).rejects.toMatchObject({code:'23505'});
});
test('tombstones preserve saved state and allow a new collaboration identity at the same path', async () => {
  const path = 'recover.txt';
  const old = await db.query<{id:string}>("INSERT INTO files (project,path,state,deleted_at) VALUES ($1,$2,decode('0102','hex'),now()) RETURNING id",[project,path]);
  const restored = await db.query<{id:string}>("INSERT INTO files (project,path,state) SELECT project,path,state FROM files WHERE id=$1 AND deleted_at IS NOT NULL RETURNING id",[old.rows[0].id]);
  expect(restored.rows[0].id).not.toBe(old.rows[0].id);
  const active = await db.query<{state:string}>("SELECT encode(state,'hex') AS state FROM files WHERE project=$1 AND path=$2 AND deleted_at IS NULL",[project,path]);
  expect(active.rows).toEqual([{state:'0102'}]);
  const stale = await db.query("UPDATE files SET state=NULL WHERE id=$1 AND deleted_at IS NULL RETURNING id",[old.rows[0].id]);
  expect(stale.rows).toEqual([]);
});
test('message retries are idempotent and project deletion cascades', async () => {
  const insert = "INSERT INTO messages (project, author, nonce, body) VALUES ($1,'viewer',$2,'Hello') ON CONFLICT DO NOTHING";
  await db.query(insert,[project,nonce]);
  await db.query(insert,[project,nonce]);
  expect((await db.query('SELECT id FROM messages WHERE project=$1',[project])).rows).toHaveLength(1);
  await db.query('DELETE FROM projects WHERE id=$1',[project]);
  expect((await db.query('SELECT id FROM messages WHERE project=$1',[project])).rows).toHaveLength(0);
  expect((await db.query('SELECT project FROM members WHERE project=$1',[project])).rows).toHaveLength(0);
});

test('active editor sessions fail the document gate after downgrade, retirement, suspension or expiry', async () => {
  const room = crypto.randomUUID(), file = crypto.randomUUID();
  await db.query("INSERT INTO users (id,name) VALUES ('sync-editor','Editor')");
  await db.query("INSERT INTO projects (id,name,description) VALUES ($1,'Sync','')", [room]);
  await db.query("INSERT INTO members VALUES ($1,'sync-editor','editor')", [room]);
  await db.query("INSERT INTO files (id,project,path) VALUES ($1,$2,'sync.ts')", [file,room]);
  // PGlite executes the same Drizzle PostgreSQL select used by the realtime process.
  const fixture = drizzle(db) as unknown as Parameters<typeof assertDocumentAccess>[0];
  const session = {user:'sync-editor', project:room, file, exp:Date.now()/1000+60, role:'editor', archived:false} as const;
  await expect(assertDocumentAccess(fixture,session)).resolves.toBeUndefined();
  await expect(assertDocumentAccess(fixture,{...session,project})).rejects.toThrow('Session or access changed');
  await expect(assertDocumentAccess(fixture,{...session,exp:0})).rejects.toThrow('Session or access changed');
  await db.query("UPDATE members SET role='viewer' WHERE project=$1 AND \"user\"='sync-editor'",[room]);
  await expect(assertDocumentAccess(fixture,session)).rejects.toThrow('Session or access changed');
  await expect(assertDocumentAccess(fixture,{...session,role:'viewer'})).resolves.toBeUndefined();
  await db.query("UPDATE users SET disabled_at=now() WHERE id='sync-editor'");
  await expect(assertDocumentAccess(fixture,{...session,role:'viewer'})).rejects.toThrow('Session or access changed');
  await db.query("UPDATE users SET disabled_at=NULL WHERE id='sync-editor'");
  await db.query("UPDATE files SET deleted_at=now() WHERE id=$1",[file]);
  await expect(assertDocumentAccess(fixture,{...session,role:'viewer'})).rejects.toThrow('Session or access changed');
});

test('implicit pg require mode retains full TLS verification and explicit modes are preserved', () => {
  const raw = 'postgresql://fixture:encoded%40pass@db.example/fixture?sslmode=require&channel_binding=require';
  const normalized = new URL(databaseConnectionUrl(raw));
  expect(normalized.searchParams.get('sslmode')).toBe('verify-full');
  expect(normalized.searchParams.get('channel_binding')).toBe('require');
  expect(normalized.password).toBe('encoded%40pass');
  for (const suffix of ['', '&uselibpqcompat=true', '&sslmode=disable']) {
    const configured = suffix ? raw + suffix : raw.replace('require&channel', 'verify-ca&channel');
    expect(databaseConnectionUrl(configured)).toBe(configured);
  }
  expect(databaseConnectionUrl('')).toBe('');
});

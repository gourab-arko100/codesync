import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {afterAll, expect, test} from 'vitest';
import {createRequire} from 'node:module';

const {loadLocalEnvironment} = createRequire(import.meta.url)('../scripts/local-env.cjs') as typeof import('../scripts/local-env.cjs');

const folder = mkdtempSync(join(tmpdir(), 'codesync-env-'));
const file = join(folder, '.env.local');
const source = pathToFileURL(file);
writeFileSync(file, [
  'DATABASE_URL="postgres://fixture/with#fragment"',
  'CLERK_SECRET_KEY=fixture-clerk',
  'GEMINI_API_KEY=fixture-gemini',
  'NEXT_PUBLIC_WS_URL=ws://localhost:1234/documents',
  'NEXT_PUBLIC_UNRECOGNIZED=fixture-private',
  'PORT=1234',
  'OWNER_STORAGE_STATE=fixture-state.json',
].join('\n'));
afterAll(() => rmSync(folder, {recursive: true}));

test('root settings respect process overrides and service boundaries', () => {
  const web = {DATABASE_URL: 'injected-database'};
  const realtime = {PORT: '4321'};
  const database = {};
  const browserTests = {};
  loadLocalEnvironment('web', source, web);
  loadLocalEnvironment('realtime', source, realtime);
  loadLocalEnvironment('database', source, database);
  loadLocalEnvironment('browserTests', source, browserTests);
  expect(web).toEqual({
    DATABASE_URL: 'injected-database', CLERK_SECRET_KEY: 'fixture-clerk',
    GEMINI_API_KEY: 'fixture-gemini', NEXT_PUBLIC_WS_URL: 'ws://localhost:1234/documents',
  });
  expect(realtime).toEqual({
    DATABASE_URL: 'postgres://fixture/with#fragment', CLERK_SECRET_KEY: 'fixture-clerk', PORT: '4321',
  });
  expect(database).toEqual({DATABASE_URL: 'postgres://fixture/with#fragment'});
  expect(browserTests).toEqual({OWNER_STORAGE_STATE: 'fixture-state.json'});
});

test('a deployment can start with injected settings and no local file', () => {
  const injected = {DATABASE_URL: 'injected-database', CLERK_SECRET_KEY: 'injected-clerk'};
  loadLocalEnvironment('realtime', pathToFileURL(join(folder, 'absent.env')), injected);
  expect(injected).toEqual({DATABASE_URL: 'injected-database', CLERK_SECRET_KEY: 'injected-clerk'});
});

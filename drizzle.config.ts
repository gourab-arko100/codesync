import {loadLocalEnvironment} from './scripts/local-env.cjs';
import { defineConfig } from 'drizzle-kit';
import {databaseConnectionUrl} from './packages/db/src/connection-url.ts';
loadLocalEnvironment('database');
export default defineConfig({
  schema: './packages/db/src/schema.ts', out: './packages/db/drizzle',
  dialect: 'postgresql', dbCredentials: { url: databaseConnectionUrl(process.env.DATABASE_URL ?? '') },
});

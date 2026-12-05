import { defineConfig } from '@playwright/test';
import {loadLocalEnvironment} from './scripts/local-env.cjs';

loadLocalEnvironment('browserTests');
const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PLAYWRIGHT_PORT');
const external = process.env.PLAYWRIGHT_BASE_URL;
const url = external || 'http://localhost:' + port;
export default defineConfig({
  testDir:'./tests/e2e',
  use: {baseURL:url, channel:process.env.PLAYWRIGHT_CHANNEL || undefined},
  webServer: external ? undefined : {command:'npm run start -w @codesync/web -- --port ' + port, url, timeout:60000},
});

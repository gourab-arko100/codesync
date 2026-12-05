import { defineConfig } from 'vitest/config';
import {createRequire} from 'node:module';

const {loadLocalEnvironment} = createRequire(import.meta.url)('./scripts/local-env.cjs') as typeof import('./scripts/local-env.cjs');

loadLocalEnvironment('unitTests');

export default defineConfig({test:{include:['tests/**/*.test.ts']}});

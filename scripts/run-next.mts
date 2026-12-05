import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {loadLocalEnvironment} from './local-env.cjs';

loadLocalEnvironment('web');

const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const next = require.resolve('next/dist/bin/next');
process.argv[1] = next;
await import(pathToFileURL(next).href);

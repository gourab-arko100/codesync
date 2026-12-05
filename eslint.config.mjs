import next from 'eslint-config-next/core-web-vitals';
import typescript from 'eslint-config-next/typescript';
const ignored = { ignores: ['**/.next/**', '**/next-env.d.ts', 'apps/web/public/monaco/**', 'apps/web/public/execution-runtime/**'] };
export default [ignored, ...next, ...typescript, {settings:{next:{rootDir:'apps/web'}}}];

import {expect,test} from 'vitest';
import {languageFor,resolveRelative} from '../apps/web/lib/execution/source';
import {sandboxMessage} from '../apps/web/lib/execution/frame';

test('preview resolves relative assets without escaping the project root',()=>{
  expect(resolveRelative('pages/index.html','../assets/app.js')).toBe('assets/app.js');
  for(const value of ['../../outside.js','https://example.org/file.js','//example.org/file.js','/admin','%2e%2e/index.js','foo.js?x=1']) {
    expect(resolveRelative('pages/index.html',value)).toBeUndefined();
  }
});

test('runtime dispatch leaves unsupported languages editing-only',()=>{
  expect(languageFor('src/app.ts')).toBe('typescript');
  expect(languageFor('src/app.py')).toBe('python');
  expect(languageFor('style.css')).toBe('preview');
  expect(languageFor('main.rs')).toBeUndefined();
});

test('sandbox messages reject unknown types, invalid levels and oversized output',()=>{
  expect(sandboxMessage({type:'output',level:'log',text:'ok'})).toBe(true);
  expect(sandboxMessage({type:'fetch',url:'/api/private'})).toBe(false);
  expect(sandboxMessage({type:'output',level:'exec',text:'x'})).toBe(false);
  expect(sandboxMessage({type:'output',level:'log',text:'x'.repeat(4097)})).toBe(false);
});

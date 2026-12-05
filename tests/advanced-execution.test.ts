import {expect,test} from 'vitest';
import {editingLanguage,runtimeFor} from '../apps/web/lib/execution/registry';
import {projectInputs,compareOutput,sqlCsv} from '../apps/web/lib/execution/run-policy';
import {resolveModule} from '../apps/web/lib/execution/source';
import {runPresets,testCases} from '../apps/web/lib/execution/preferences';
import {sandboxMessage} from '../apps/web/lib/execution/frame';

test('runtime registry distinguishes executable, preview and editing-only files',()=>{
  expect(runtimeFor('queries.SQL')).toMatchObject({id:'sqlite',stdin:false});
  expect(runtimeFor('client/app.ts')).toMatchObject({id:'typescript',multi:true});
  for(const path of ['main.c','main.cpp','Main.java','index.php','main.rs','main.go']){
    expect(runtimeFor(path)).toBeUndefined();expect(editingLanguage(path)).toBeDefined();
  }
  expect(runtimeFor('style.css')?.id).toBe('preview');
});
test('project modules are bounded and relative-only',()=>{
  const files=projectInputs('src/main.js','entry',new Map([['src/helper.ts','helper'],['.env.local','private'],['../outside.js','outside'],['src/extra.js','extra']]),['src/helper.ts']);
  expect(Object.keys(files).sort()).toEqual(['src/helper.ts','src/main.js']);
  expect(resolveModule(files,'src/main.js','./helper')).toBe('src/helper.ts');
  expect(resolveModule(files,'src/main.js','node:fs')).toBeUndefined();
  expect(resolveModule(files,'src/main.js','../../outside')).toBeUndefined();
  expect(()=>projectInputs('src/main.js','x'.repeat(131073),new Map())).toThrow('128 KiB');
});
test('private test contracts, output comparison and CSV are deterministic',()=>{
  expect(testCases.safeParse([{name:'Invalid',input:'',expected:'1',mode:'approximate'}]).success).toBe(false);
  expect(runPresets.safeParse([{name:'Invalid',entry:'main.py',input:'',multi:false,files:'',timeout:3600}]).success).toBe(false);
  expect(compareOutput('A\r\nB','A\nB','exact')).toBe(false);
  expect(compareOutput('A\r\nB','A\nB','lines')).toBe(true);
  expect(compareOutput('A  \r\nB\n','A\nB','whitespace')).toBe(true);
  expect(sqlCsv(['name'],[['=2+2'],['"text"']])).toBe('"name"\r\n"\'=2+2"\r\n"""text"""');
});
test('SQL result messages enforce row shape and cell lengths',()=>{
  expect(sandboxMessage({type:'sql',statements:2,truncated:false,tables:[{columns:['total'],rows:[['12']],count:1}]})).toBe(true);
  expect(sandboxMessage({type:'sql',statements:2,truncated:false,tables:[{columns:['total'],rows:[['12','extra']],count:1}]})).toBe(false);
  expect(sandboxMessage({type:'sql',statements:2,truncated:false,tables:[{columns:['total'],rows:[['X'.repeat(161)]],count:1}]})).toBe(false);
});

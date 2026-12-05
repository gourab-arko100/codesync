import {expect,test,vi} from 'vitest';
import {activeMillis,updateClock} from '../apps/web/lib/ai/viva-clock';
import {reconcileBrowserStorage} from '../apps/web/app/editor-cache';
import {testCases} from '../apps/web/lib/execution/preferences';

test('viva pauses are excluded and repeated transitions do not reset the clock',()=>{
  const clock={createdAt:new Date(0),activeSince:null,activeMillis:0,status:'active'};
  const paused={...clock,...updateClock(clock,'paused',new Date(5000))};
  expect(activeMillis(paused,new Date(80000))).toBe(5000);
  const resumed={...paused,...updateClock(paused,'active',new Date(80000))};
  expect(updateClock(resumed,'active',new Date(85000)).activeSince).toEqual(new Date(80000));
  expect(updateClock(resumed,'complete',new Date(85000)).activeMillis).toBe(10000);
});
test('device-local cleanup removes the previous account layout and test data only',()=>{
  const local=new Map([['codesync:execution:old:one:tests','private'],['codesync:layout:old:one','private'],
    ['codesync:execution:new:one:tests','active'],['other-app','untouched']]);
  vi.stubGlobal('localStorage',{get length(){return local.size;},key:(index:number)=>[...local.keys()][index]??null,
    getItem:(name:string)=>local.get(name)??null,removeItem:(name:string)=>local.delete(name)});
  try{
    reconcileBrowserStorage('new');
    expect([...local.keys()]).toEqual(['codesync:execution:new:one:tests','other-app']);
    reconcileBrowserStorage(null);
    expect([...local.keys()]).toEqual(['other-app']);
  }finally{vi.unstubAllGlobals();}
});
test('a saved test case accepts only supported deadline options',()=>{
  const testCase={name:'Smoke',input:'',expected:'ok',mode:'exact'};
  expect(testCases.safeParse([{...testCase,timeout:15}]).success).toBe(true);
  expect(testCases.safeParse([{...testCase,timeout:60}]).success).toBe(false);
});

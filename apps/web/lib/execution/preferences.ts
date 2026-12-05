import {z} from 'zod';

export const testCase=z.object({name:z.string().trim().min(1).max(80),input:z.string().max(8000),expected:z.string().max(8000),mode:z.enum(['exact','lines','whitespace']),timeout:z.union([z.literal(2),z.literal(5),z.literal(15)]).optional()});
export const testCases=z.array(testCase).max(8);
export const runPreset=z.object({name:z.string().trim().min(1).max(80),entry:z.string().max(240),input:z.string().max(8000),files:z.string().max(3000),
  multi:z.boolean(),timeout:z.union([z.literal(2),z.literal(5),z.literal(15)])});
export const runPresets=z.array(runPreset).max(8);
export function loadPrivate<T>(key:string,contract:z.ZodType<T>,fallback:T):T{
  try{const parsed=contract.safeParse(JSON.parse(localStorage.getItem(key)??'null'));return parsed.success?parsed.data:fallback;}
  catch{return fallback;}
}
export function storePrivate(key:string,entries:unknown){
  try{localStorage.setItem(key,JSON.stringify(entries));return true;}catch{return false;}
}

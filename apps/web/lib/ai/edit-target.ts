import type {editor,IRange} from 'monaco-editor';

export function guardedEdit(input:{permission:()=>boolean;original:string;version:number;range:IRange;code:string;
  model:Pick<editor.ITextModel,'getVersionId'|'getValueInRange'|'isDisposed'>;apply:()=>boolean}){
  if(!input.permission())return 'Project editing access is unavailable.';
  if(input.model.isDisposed()||input.model.getVersionId()!==input.version||input.model.getValueInRange(input.range)!==input.original)
    return 'The document changed. Capture a fresh editor target and review the suggestion again.';
  if(!input.code.trim()||input.code.length>48000)return 'This code block cannot be applied.';
  if(!input.apply())return 'Monaco could not apply the suggested edit.';
}

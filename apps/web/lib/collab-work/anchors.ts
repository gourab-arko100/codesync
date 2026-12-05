import * as Y from 'yjs';

export type RangeAnchor={start:string;end:string;quote:string};
export function decoded(state:Buffer|null){
  const doc=new Y.Doc();
  if(state)Y.applyUpdate(doc,new Uint8Array(state));
  return doc;
}
export const stateText=(state:Buffer|null)=>{
  const doc=decoded(state);
  try{return doc.getText('content').toString();}finally{doc.destroy();}
};
const hex=(bytes:Uint8Array)=>[...bytes].map(n=>n.toString(16).padStart(2,'0')).join('');
function bytes(value:string){
  if(!/^(?:[0-9a-f]{2}){1,128}$/i.test(value))throw new Error('Invalid relative anchor');
  return Uint8Array.from(value.match(/../g)!,part=>Number.parseInt(part,16));
}
export function makeAnchor(text:Y.Text,start:number,end:number):RangeAnchor{
  if(start<0||end<=start||end>text.length)throw new Error('Invalid code range');
  return {
    start:hex(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(text,start,0))),
    end:hex(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(text,end,-1))),
    quote:text.toString().slice(start,end),
  };
}
export function resolvedAnchor(text:Y.Text,anchor:RangeAnchor){
  if(!text.doc)return null;
  try{
    const left=Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(bytes(anchor.start)),text.doc);
    const right=Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(bytes(anchor.end)),text.doc);
    if(!left||!right||left.type!==text||right.type!==text||right.index<=left.index||text.toString().slice(left.index,right.index)!==anchor.quote)return null;
    return {start:left.index,end:right.index};
  }catch{return null;}
}
export function lineRange(value:string,start:number,end:number){
  if(start<1||end<start)return null;
  const lines=value.split('\n');
  if(end>lines.length)return null;
  const left=lines.slice(0,start-1).reduce((offset,line)=>offset+line.length+1,0);
  const right=left+lines.slice(start-1,end).join('\n').length;
  return right>left?{start:left,end:right}:null;
}

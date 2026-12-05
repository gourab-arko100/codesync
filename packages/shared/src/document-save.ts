const protocol = 'codesync.save.v1';
const revisionPattern = /^[0-9a-f]{64}$/;
export type SaveMessage = {type:'verify'|'saved'; revision:string};

export function encodeSaveMessage(message:SaveMessage):string {
  return JSON.stringify([protocol,message.type,message.revision]);
}

export function decodeSaveMessage(payload:string):SaveMessage|null {
  if(payload.length>120)return null;
  try {
    const value:unknown=JSON.parse(payload);
    if(!Array.isArray(value)||value.length!==3||value[0]!==protocol)return null;
    const [,type,revision]=value;
    if((type!=='verify'&&type!=='saved')||typeof revision!=='string'||!revisionPattern.test(revision))return null;
    return {type,revision};
  }catch{return null;}
}


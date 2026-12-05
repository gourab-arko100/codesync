export type SearchSource={id:string;path:string;text:string};
export type SearchRequest={files:SearchSource[];query:string;content:boolean;caseSensitive:boolean;wholeWord:boolean;regex:boolean;include:string;exclude:string};
export type SearchHit={id:string;path:string;line:number;column:number;preview:string;start:number;length:number};
export function searchSnapshot(input:SearchRequest):{hits:SearchHit[];truncated:boolean} {
  const {query,files}=input;
  if(!query||query.length>140)throw new Error('Enter a search term of up to 140 characters.');
  const word=(char:string|undefined)=>Boolean(char&&/[\p{L}\p{N}_]/u.test(char));
  const needle=input.caseSensitive?query:query.toLowerCase();
  const expression=input.regex?new RegExp(query,input.caseSensitive?'gu':'giu'):null;
  const includes=input.include.toLowerCase().split(',').map(value=>value.trim()).filter(Boolean);
  const excludes=input.exclude.toLowerCase().split(',').map(value=>value.trim()).filter(Boolean);
  const hits:SearchHit[]=[];
  let matches=0;
  for(const file of files){
    const path=file.path.toLowerCase();
    if(includes.length&&!includes.some(value=>path.includes(value)))continue;
    if(excludes.some(value=>path.includes(value)))continue;
    const lines=input.content?file.text.split(/\r?\n/):[file.path];
    for(let index=0;index<lines.length;index++){
      const line=lines[index];
      // Large minified lines get a bounded search window; the worker is externally terminated on budget expiry.
      const slice=line.slice(0,16000);
      const haystack=input.caseSensitive?slice:slice.toLowerCase();
      let offset=0;
      while(offset<=haystack.length){
        let at:number,length:number;
        if(expression){
          expression.lastIndex=offset;
          const match=expression.exec(slice);
          if(!match)break;
          at=match.index;length=match[0].length;
        }else{
          at=haystack.indexOf(needle,offset);
          if(at<0)break;
          length=needle.length;
        }
        offset=at+Math.max(1,length);
        if(input.wholeWord&&(word(slice[at-1])||word(slice[at+length])))continue;
        matches++;
        if(matches>300)return {hits,truncated:true};
        const start=Math.max(0,at-70);
        hits.push({id:file.id,path:file.path,line:input.content?index+1:1,column:input.content?at+1:1,
          preview:slice.slice(start,start+180),start:at-start,length:Math.max(0,Math.min(length,180-(at-start)))});
        break;
      }
    }
  }
  return {hits,truncated:false};
}

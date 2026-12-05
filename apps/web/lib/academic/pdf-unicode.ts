const glyph=(index:number)=>index.toString(16).padStart(4,'0');
export function unicodeCMap(entries:readonly number[][],codeWidth=4){
  const blocks:string[]=[];
  for(let offset=0;offset<entries.length;offset+=100){
    const mappings=entries.slice(offset,offset+100).flatMap((points,index)=>{
      if(!points.length||!points.every(point=>Number.isInteger(point)&&point>=0&&point<=0x10ffff))return [];
      const destination=Array.from(String.fromCodePoint(...points).split(''),point=>glyph(point.charCodeAt(0))).join('');
      return ['<'+(offset+index).toString(16).padStart(codeWidth,'0')+'> <'+destination+'>'];
    });
    if(mappings.length)blocks.push(mappings.length+' beginbfchar\n'+mappings.join('\n')+'\nendbfchar');
  }
  return ['/CIDInit /ProcSet findresource begin','12 dict begin','begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def','/CMapType 2 def','1 begincodespacerange','<'+ '0'.repeat(codeWidth)+'> <'+'f'.repeat(codeWidth)+'>',
    'endcodespacerange',...blocks,'endcmap','CMapName currentdict /CMap defineresource pop','end','end',''].join('\n');
}


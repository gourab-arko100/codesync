import {createRequire} from 'node:module';
import {join} from 'node:path';
import type PDFDocument from 'pdfkit';
import {unicodeCMap} from './pdf-unicode';

type Command={command:'moveTo'|'lineTo'|'quadraticCurveTo'|'bezierCurveTo'|'closePath';args:number[]};
type Font={unitsPerEm:number;ascent:number;descent:number;layout:(text:string)=>{glyphs:{path:{commands:Command[]}}[];positions:{xAdvance:number;xOffset:number;yOffset:number}[]}};
type Ref={end:(value?:string)=>void};
type RawPdf={ref:(value?:Record<string,unknown>)=>Ref;addContent:(content:string)=>void;page:{height:number;fonts:Record<string,Ref>}};

const req=createRequire(join(process.cwd(),'package.json'));
const fontkit=req('fontkit') as {create:(bytes:Buffer)=>Font};
export const hasBengali=(text:string)=>/[\u0980-\u09ff]/u.test(text);
const graphemes=new Intl.Segmenter('bn',{granularity:'grapheme'});
const words=new Intl.Segmenter('bn',{granularity:'word'});
const number=(n:number)=>Number(n.toFixed(4));

export function createBengaliText(document:InstanceType<typeof PDFDocument>,latin:Buffer,bengali:Buffer) {
  const pdf=document as unknown as RawPdf;
  const latinFont=fontkit.create(latin),bengaliFont=fontkit.create(bengali);
  let counter=0;

  function shape(text:string){
    const runs:{font:Font;value:string}[]=[];
    for(const {segment} of graphemes.segment(text)){
      const font=hasBengali(segment)?bengaliFont:latinFont;
      const previous=runs.at(-1);
      if(previous?.font===font)previous.value+=segment;
      else runs.push({font,value:segment});
    }
    let width=0;
    const outlines:{commands:Command[];x:number;y:number;scale:number}[]=[];
    for(const {font,value} of runs){
      const shaped=font.layout(value);
      const scale=1000/font.unitsPerEm;
      shaped.glyphs.forEach(({path},index)=>{
        const position=shaped.positions[index];
        outlines.push({commands:path.commands,x:width+position.xOffset*scale,y:position.yOffset*scale,scale});
        width+=position.xAdvance*scale;
      });
    }
    return {width,outlines};
  }

  function wrap(text:string,max:number,size:number){
    const fits=(value:string)=>shape(value).width*size/1000<=max;
    const lines:string[]=[];
    for(const paragraph of text.split('\n')){
      let line='';
      for(const {segment} of words.segment(paragraph)){
        if(fits(line+segment)){line+=segment;continue;}
        if(line.trim())lines.push(line.trimEnd());
        line=segment.trimStart();
        if(fits(line))continue;
        const units=[...graphemes.segment(line)];
        line='';
        for(const {segment:unit} of units){
          if(line&&!fits(line+unit)){lines.push(line);line='';}
          line+=unit;
        }
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }

  const ascent=Math.max(latinFont.ascent/latinFont.unitsPerEm,bengaliFont.ascent/bengaliFont.unitsPerEm);
  const descent=Math.min(latinFont.descent/latinFont.unitsPerEm,bengaliFont.descent/bengaliFont.unitsPerEm);
  const spacing=(size:number)=>(ascent-descent)*size+2;

  function draw(text:string,x:number,top:number,size:number){
    if(!text)return;
    const {width,outlines}=shape(text);
    const paths:string[]=[number(width)+' 0 d0'];
    for(const {commands,x:offsetX,y:offsetY,scale} of outlines){
      let x0=0,y0=0;
      for(const {command,args} of commands){
        const point=(x:number,y:number)=>[number(offsetX+x*scale),number(offsetY+y*scale)].join(' ');
        if(command==='closePath'){paths.push('h');continue;}
        if(command==='moveTo'||command==='lineTo'){
          const [x,y]=args;
          paths.push(point(x,y)+(command==='moveTo'?' m':' l'));
          x0=x;y0=y;
        }else if(command==='quadraticCurveTo'){
          const [x1,y1,x,y]=args;
          paths.push([point(x0+2*(x1-x0)/3,y0+2*(y1-y0)/3),point(x+2*(x1-x)/3,y+2*(y1-y)/3),point(x,y),'c'].join(' '));
          x0=x;y0=y;
        }else{
          const [x1,y1,x2,y2,x,y]=args;
          paths.push([point(x1,y1),point(x2,y2),point(x,y),'c'].join(' '));
          x0=x;y0=y;
        }
      }
      if(commands.length)paths.push('f');
    }
    // The embedded glyph paints the shaped vector line. Its Unicode mapping
    // describes the source order independently of the glyphs' visual order.
    const glyph=pdf.ref();
    glyph.end(paths.join('\n'));
    const unicode=pdf.ref();
    unicode.end(unicodeCMap([[],[...text].map(character=>character.codePointAt(0)!)],2));
    const name='BengaliLine'+(++counter);
    const font=pdf.ref({Type:'Font',Subtype:'Type3',Name:name,FontBBox:[-1000,-1500,Math.ceil(width)+1000,2400],
      FontMatrix:[0.001,0,0,0.001,0,0],CharProcs:{Line:glyph},Encoding:{Type:'Encoding',Differences:[1,'Line']},
      FirstChar:1,LastChar:1,Widths:[number(width)],Resources:{},ToUnicode:unicode});
    font.end();
    pdf.page.fonts[name]=font;
    pdf.addContent('q\n1 0 0 -1 0 '+number(pdf.page.height)+' cm\nBT\n/'+name+' '+size+' Tf\n1 0 0 1 '+number(x)+' '+number(pdf.page.height-top-ascent*size)+' Tm\n<01> Tj\nET\nQ');
  }

  return {
    height:(value:string,width:number,size:number)=>wrap(value,width,size).length*spacing(size),
    write(value:string,x:number,y:number,width:number,size:number){
      for(const line of wrap(value,width,size)){
        draw(line,x,y,size);
        y+=spacing(size);
      }
      return y;
    },
  };
}

import PDFDocument from 'pdfkit';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createBengaliText,hasBengali} from './pdf-bengali';
import type {ReportData} from './contracts';

const requireFont=createRequire(join(process.cwd(),'package.json'));
let fonts:Promise<Buffer[]>|undefined;
function fontFiles(){
  return fonts??=Promise.all([
    '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff',
    '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff',
    '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff',
  ].map(file=>readFile(requireFont.resolve(file))));
}
export async function pdfReport(report:ReportData):Promise<Buffer>{
  const [regular,bold,bengali]=await fontFiles();
  const pdf=new PDFDocument({size:report.size,margin:48,bufferPages:true,info:{Title:report.title,CreationDate:new Date(report.generated)}});
  pdf.registerFont('body',regular).registerFont('bold',bold);
  pdf.font('body');
  const logicalText=createBengaliText(pdf,regular,bengali);
  const chunks:Buffer[]=[];
  const finished=new Promise<Buffer>((resolve,reject)=>{
    pdf.on('data',chunk=>chunks.push(chunk));
    pdf.on('end',()=>resolve(Buffer.concat(chunks)));
    pdf.on('error',reject);
  });
  const accent=report.theme==='ink'?'#344054':'#15496a';
  const bottom=()=>pdf.page.height-62;
  const width=()=>pdf.page.width-96;
  let y=64;
  const measure=(value:string,w:number,size:number,weight='body')=>hasBengali(value)
    ?logicalText.height(value,w,size):pdf.font(weight).fontSize(size).heightOfString(value,{width:w,lineGap:2});
  function lines(value:string,x:number,top:number,w:number,size=9,weight='body',color='#253246'){
    pdf.fillColor(color);
    if(hasBengali(value))return logicalText.write(value,x,top,w,size);
    pdf.font(weight).fontSize(size).text(value,x,top,{width:w,lineGap:2});
    return pdf.y;
  }
  function page(){pdf.addPage();y=64;}
  function text(value:string,size=10,weight='body'){
    const pieces=value.split(/\n/u).flatMap(line=>line.match(/.{1,320}/gu)??['']);
    for(const part of pieces){
      const h=measure(part||' ',width(),size,weight);
      if(y+h>bottom())page();
      y=lines(part||' ',48,y,width(),size,weight)+4;
    }
  }
  if(report.cover){
    pdf.rect(48,100,width(),8).fill(accent);
    y=129;text('CODESYNC / PROJECT REPORT',12,'bold');y+=28;
    text(report.title,28,'bold');y+=14;text(report.project,16);
    y+=28;text(report.period);text('Generated '+report.generated.slice(0,10)+' UTC');
    page();
  }else{text(report.title,22,'bold');text(report.period);}
  if(report.contents){
    text('Contents',18,'bold');
    report.groups.forEach((group,i)=>text((i+1)+'. '+group.title));
    y+=12;
  }
  for(const group of report.groups){
    if(y>bottom()-110)page();
    text(group.title,16,'bold');
    if(group.note)text(group.note,9);
    if(group.bars?.length){
      const max=Math.max(1,...group.bars.map(bar=>bar.value));
      y+=4;
      for(const bar of group.bars){
        if(y+21>bottom())page();
        lines(bar.label,48,y,153,8);
        pdf.rect(207,y+2,(width()-202)*bar.value/max,8).fill(accent);
        lines(String(bar.value),48+width()-35,y,35,8);
        y+=22;
      }
      y+=6;
    }
    if(group.columns){
      const columns=group.columns;
      const cw=width()/columns.length;
      function heading(){
        pdf.rect(48,y,width(),25).fill(accent);
        columns.forEach((column,i)=>lines(column,52+i*cw,y+6,cw-8,8,'bold','#ffffff'));
        y+=25;
      }
      if(y+45>bottom())page();
      heading();
      for(const [index,row] of (group.rows??[]).entries()){
        const parts=row.map(cell=>cell.match(/[^]{1,160}/gu)??['']);
        const pieces=Math.max(1,...parts.map(cell=>cell.length));
        for(let offset=0;offset<pieces;offset++){
          const content=parts.map(cell=>cell[offset]??'');
          const height=Math.max(18,...content.map(cell=>measure(cell,cw-8,8)+8));
          if(y+height>bottom()){page();heading();}
          if(index%2===0)pdf.rect(48,y,width(),height).fill('#f1f5f9');
          content.forEach((cell,i)=>lines(cell,52+i*cw,y+4,cw-8,8));
          y+=height;
        }
      }
      if(!group.rows?.length)text('No matching records.',9);
    }
    for(const paragraph of group.paragraphs??[])text(paragraph);
    y+=13;
  }
  const range=pdf.bufferedPageRange();
  for(let index=0;index<range.count;index++){
    pdf.switchToPage(range.start+index);
    const prior=pdf.page.margins.bottom;
    pdf.page.margins.bottom=0;
    pdf.moveTo(48,42).lineTo(pdf.page.width-48,42).strokeColor('#a9bed0').stroke();
    lines('CodeSync / Academic reports',48,28,width(),8,'bold',accent);
    lines('Page '+(index+1)+' of '+range.count,48,pdf.page.height-40,width(),8);
    pdf.page.margins.bottom=prior;
  }
  pdf.end();
  return finished;
}

export const templateNames=['Software project report','Course project report','Capstone project report','Research documentation','Technical README','Requirements specification','System design','API documentation','Testing report','User manual'] as const;
const headings=[
  ['Abstract','Objectives','Implementation','Evaluation','Limitations','References'],
  ['Course context','Learning objectives','Approach','Evidence','Team contributions'],
  ['Problem','Stakeholders','Design alternatives','Implementation','Evaluation','Limitations'],
  ['Research question','Method','Evidence','Limitations','References'],
  ['Overview','Requirements','Installation','Usage','Testing','License'],
  ['Scope','Stakeholders','Functional requirements','Quality requirements','Acceptance criteria'],
  ['Context','Architecture','Components','Data model','Security','Tradeoffs'],
  ['Overview','Authentication','Endpoints','Request and response examples','Errors'],
  ['Scope','Environment','Test cases','Recorded results','Known gaps'],
  ['Getting started','Main workflows','Troubleshooting','Support'],
];
export const templates=Object.fromEntries(templateNames.map((name,index)=>[name,(title:string)=>
  '# '+title+'\n\n'+headings[index].map(heading=>'## '+heading+'\n\n[Replace with your verified '+heading.toLowerCase()+' details.]\n').join('\n')])) as Record<typeof templateNames[number],(title:string)=>string>;

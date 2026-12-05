import {expect,test} from '@playwright/test';

test('classroom pages, gradebook and artifacts require authentication',async({page})=>{
  const room='00000000-0000-4000-8000-000000000001';
  const attempt='00000000-0000-4000-8000-000000000002';
  for(const route of ['/classrooms','/classrooms/'+room,'/classrooms/'+room+'/gradebook','/classrooms/'+room+'/submissions','/classrooms/'+room+'/attempt/'+attempt,'/admin/faculty']){
    await page.goto(route);
    await expect(page.getByRole('heading',{name:/Faculty dashboard|My classrooms|Submission receipt|Faculty approval|gradebook/i})).toHaveCount(0);
  }
  for(const format of ['grades','roster','zip']){
    const response=await page.request.get('/api/classrooms/'+room+'?format='+format+'&id='+attempt,{maxRedirects:0});
    expect([302,303,307,308,401,403,404]).toContain(response.status());
    expect(response.headers()['content-disposition']).toBeUndefined();
  }
});

test('signed-in classroom instructor can inspect classroom and gradebook',async({browser,baseURL})=>{
  const state=process.env.FACULTY_STORAGE_STATE;
  const room=process.env.TEST_CLASSROOM_ID;
  test.skip(!state||!room,'Requires an approved faculty Clerk session and seeded classroom.');
  const context=await browser.newContext({storageState:state,baseURL});
  try{
    const page=await context.newPage();
    await page.goto('/classrooms/'+room);
    await expect(page.getByRole('heading',{name:'Classroom activity'})).toBeVisible();
    await page.getByRole('link',{name:'Gradebook',exact:true}).click();
    await expect(page.getByRole('heading',{name:/gradebook/i})).toBeVisible();
    await expect(page.getByRole('link',{name:'Download gradebook CSV'})).toBeVisible();
  }finally{await context.close();}
});

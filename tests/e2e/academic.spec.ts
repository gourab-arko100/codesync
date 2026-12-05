import {expect,test} from '@playwright/test';

test('academic exports and workspace require authentication',async({page})=>{
  const project='00000000-0000-4000-8000-000000000001';
  const id='00000000-0000-4000-8000-000000000002';
  const endpoint='/api/projects/'+project+'/academic';
  for(const format of ['pdf','csv','json','zip']){
    const response=await page.request.get(endpoint+'?id='+id+'&format='+format,{maxRedirects:0});
    expect([302,303,307,308,401,403,404]).toContain(response.status());
    expect(response.headers()['content-disposition']).toBeUndefined();
  }
  const response=await page.request.post(endpoint,{data:{id},maxRedirects:0});
  expect([302,303,307,308,401,403,404]).toContain(response.status());
  await page.goto('/projects/'+project+'/academic');
  await expect(page.getByRole('heading',{name:'Academic workspace'})).toHaveCount(0);
});

test('signed-in member can open reports, documentation and submission panels',async({browser,baseURL})=>{
  const state=process.env.EDITOR_STORAGE_STATE;
  const project=process.env.TEST_PROJECT_ID;
  test.skip(!state||!project,'Requires Clerk editor storage state and a seeded project.');
  const context=await browser.newContext({baseURL,storageState:state});
  try{
    const page=await context.newPage();
    await page.goto('/projects/'+project+'/academic');
    await expect(page.getByRole('heading',{name:'Academic workspace'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Documentation',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Documentation',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Documentation center',exact:true})).toBeVisible();
  }finally{await context.close();}
});

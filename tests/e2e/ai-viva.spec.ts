import {expect,test} from '@playwright/test';

test('private AI and viva pages require login while the public privacy policy explains external processing',async({page})=>{
  for(const route of ['/ai','/ai/settings','/viva','/admin/ai']){
    await page.goto(route);
    await expect(page.getByRole('heading',{name:/AI coding assistant|AI privacy and history|Viva preparation|AI usage/})).toHaveCount(0);
  }
  await page.goto('/privacy');
  await expect(page.getByText(/reviewed content to Google Gemini/)).toBeVisible();
});

test('signed-in AI provider opens a reviewed request and streams a response',async({browser,baseURL})=>{
  test.skip(!(process.env.OWNER_STORAGE_STATE&&process.env.CODESYNC_LIVE_AI_TEST==='1'),'Needs a disposable Clerk session, migrated database and explicitly enabled Gemini integration.');
  test.setTimeout(85000);
  const context=await browser.newContext({baseURL,storageState:process.env.OWNER_STORAGE_STATE});
  try{
    const page=await context.newPage();
    await page.goto('/ai');
    await page.getByLabel('Request').fill('Explain what a pure function is in one sentence.');
    await page.getByRole('button',{name:'Review outgoing request'}).click();
    await expect(page.getByRole('region',{name:'Outgoing Gemini request'})).toBeVisible();
    await page.getByRole('button',{name:'Send reviewed request to Gemini'}).click();
    await expect(page.getByRole('region',{name:'Conversation messages'}).getByText('Gemini',{exact:true})).toBeVisible();
  }finally{await context.close();}
});

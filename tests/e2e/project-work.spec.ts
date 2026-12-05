import {expect,test} from '@playwright/test';

test('project task, contribution, and history routes hide project data from signed-out visitors',async({page})=>{
  const project='002f2be7-4ec5-4efc-9b8c-e01986599999';
  for(const feature of ['tasks','contributions','history']){
    await page.goto('/projects/'+project+'/'+feature);
    await expect(page.getByRole('heading',{name:/Project tasks|Project contributions|Version history/})).toHaveCount(0);
  }
  const response=await page.request.get('/api/projects/'+project+'/history-download?snapshot='+project);
  expect([401,403,404]).toContain(response.status());
});

test('signed-in owner adds a task and contribution, then compares and downloads a saved snapshot',async({browser,baseURL})=>{
  test.setTimeout(90000);
  test.skip(!process.env.OWNER_STORAGE_STATE,'Provide a Clerk owner browser state and migrated PostgreSQL.');
  const context=await browser.newContext({baseURL,storageState:process.env.OWNER_STORAGE_STATE});
  try{
    const page=await context.newPage();
    await page.goto('/dashboard');
    await page.getByRole('button',{name:'New project'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Name',{exact:true}).fill('Phase 1F browser fixture '+Date.now());
    await dialog.getByLabel('Template').selectOption('Website');
    await dialog.getByRole('button',{name:'Create project'}).click();
    await expect(page).toHaveURL(/\/workspace\//);
    const project=page.url().split('/workspace/')[1];
    const base='/projects/'+project;
    await page.goto(base+'/tasks');
    await page.getByRole('button',{name:'New task',exact:true}).click();
    await page.getByLabel('Title',{exact:true}).fill('Test phase work');
    await page.getByLabel('Priority').last().selectOption('High');
    await page.getByRole('button',{name:'Create task',exact:true}).click();
    const detail=page.getByRole('region',{name:'Task details'});
    await expect(detail.getByRole('heading',{name:'Test phase work'})).toBeVisible();
    await detail.getByLabel('Status').selectOption('done');
    await expect(detail.getByText(/First completed/)).toBeVisible();
    await page.goto(base+'/contributions');
    await page.getByRole('button',{name:'Log a contribution'}).click();
    await page.getByLabel('Title',{exact:true}).fill('Verified browser workflow');
    await page.getByRole('button',{name:'Save contribution'}).click();
    await expect(page.getByText('Verified browser workflow',{exact:true})).toBeVisible();
    await page.goto(base+'/history');
    await page.getByRole('button',{name:'Create snapshot'}).click();
    await page.getByLabel('Name',{exact:true}).fill('Browser checkpoint');
    await page.getByRole('button',{name:'Save snapshot'}).click();
    await expect(page.getByRole('heading',{name:'Browser checkpoint'})).toBeVisible();
    await page.getByRole('button',{name:'script.js',exact:true}).click();
    await page.getByLabel('Compare with').selectOption({label:'script.js'});
    await page.getByRole('button',{name:'Compare',exact:true}).click();
    await expect(page.locator('.monaco-diff-editor')).toBeVisible();
    const download=page.waitForEvent('download');
    await page.getByRole('link',{name:'Download snapshot ZIP'}).click();
    expect((await download).suggestedFilename()).toMatch(/\.zip$/);
  }finally{await context.close();}
});

import {expect,test} from '@playwright/test';

const placeholder='002f2be7-4ec5-4efc-9b8c-e01986599999';

test('review, replay, and debugging routes are private',async({page})=>{
  for(const feature of ['reviews','replay','debugging']){
    await page.goto('/projects/'+placeholder+'/'+feature);
    await expect(page.getByRole('heading',{name:/Code reviews|Code replay|Collaborative debugging/})).toHaveCount(0);
  }
});

test('signed-in owner opens a review draft and a private debugging workspace',async({browser,baseURL})=>{
  test.skip(!process.env.OWNER_STORAGE_STATE,'Needs a Clerk owner test session and migrated test database.');
  test.setTimeout(85000);
  const context=await browser.newContext({baseURL,storageState:process.env.OWNER_STORAGE_STATE});
  try{
    const page=await context.newPage();
    await page.goto('/dashboard');
    await page.getByRole('button',{name:'New project'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Name',{exact:true}).fill('Phase 2B fixture '+Date.now());
    await dialog.getByLabel('Template').selectOption('Website');
    await dialog.getByRole('button',{name:'Create project'}).click();
    await expect(page).toHaveURL(/\/workspace\//);
    const project=page.url().split('/workspace/')[1];
    const base='/projects/'+project;
    await page.goto(base+'/reviews');
    await page.getByRole('button',{name:'New review'}).click();
    await page.getByLabel('Title',{exact:true}).fill('Review the first version');
    await page.getByLabel('Current files').selectOption({label:'script.js'});
    await page.getByRole('button',{name:'Create review draft'}).click();
    await expect(page.getByRole('region',{name:'Review details'}).getByRole('heading',{name:'Review the first version'})).toBeVisible();
    await page.goto(base+'/debugging');
    await page.getByText('New debugging session',{exact:true}).click();
    await page.getByLabel('Session title').fill('Review sandbox diagnostic');
    await page.getByLabel('Problem description').fill('Investigate a local fixture issue.');
    await page.getByRole('button',{name:'Create session'}).click();
    await expect(page.getByRole('region',{name:'Debugging workspace'}).getByRole('heading',{name:'Review sandbox diagnostic'})).toBeVisible();
  }finally{await context.close();}
});

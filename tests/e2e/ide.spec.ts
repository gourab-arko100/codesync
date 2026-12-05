import {expect,test} from '@playwright/test';

test('signed-in workspace opens tabs, splits one model, searches saved text and archives the project',async({browser,baseURL})=>{
  test.setTimeout(90000);
  test.skip(!process.env.OWNER_STORAGE_STATE,'Provide a Clerk owner browser state, database, and local realtime service.');
  const context=await browser.newContext({baseURL,storageState:process.env.OWNER_STORAGE_STATE});
  try{
    const page=await context.newPage();
    await page.goto('/dashboard');
    await page.getByRole('button',{name:'New project'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Name',{exact:true}).fill('IDE test '+Date.now());
    await dialog.getByLabel('Template').selectOption('Website');
    await dialog.getByRole('button',{name:'Create project'}).click();
    await expect(page).toHaveURL(/\/workspace\//);
    await page.getByRole('button',{name:'script.js',exact:true}).click();
    await page.getByRole('button',{name:'style.css',exact:true}).click();
    await expect(page.getByRole('tab',{name:'script.js'})).toBeVisible();
    await expect(page.getByRole('tab',{name:'style.css'})).toHaveAttribute('aria-selected','true');
    await page.getByRole('button',{name:'Split columns',exact:true}).click();
    await expect(page.locator('.monaco-editor:visible')).toHaveCount(2);
    await page.getByRole('combobox',{name:'Second editor file'}).selectOption({label:'script.js'});
    await expect(page.locator('.monaco-editor:visible')).toHaveCount(2);
    await page.getByRole('button',{name:'Close split'}).click();
    await page.getByRole('button',{name:'Close style.css',exact:true}).click();
    await page.getByRole('button',{name:'Reopen closed tab'}).click();
    await expect(page.getByRole('tab',{name:'style.css'})).toBeVisible();
    await page.getByRole('navigation',{name:'Workspace panels'}).getByRole('button',{name:'Search',exact:true}).click();
    await page.getByRole('textbox',{name:'Search terms'}).fill('Welcome!');
    await page.getByRole('button',{name:'Search',exact:true}).last().click();
    await expect(page.getByText('script.js',{exact:true})).toBeVisible();
    const project=page.url().split('/workspace/')[1];
    await page.goto('/projects/'+project+'?settings=1');
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Archive project',exact:true}).click();
    await expect(page.getByText(/Archived · Read-only/)).toBeVisible();
    await page.getByRole('link',{name:'Open workspace'}).click();
    await expect(page.getByRole('button',{name:'Create file',exact:true})).toHaveCount(0);
    await expect(page.locator('.ide-status')).toContainText('Read only');
  }finally{await context.close();}
});

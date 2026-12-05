import {expect,test} from '@playwright/test';

test('public health is minimal and platform routes require a session',async({page})=>{
  const response=await page.request.get('/api/health');
  expect([200,503]).toContain(response.status());
  expect(Object.keys(await response.json())).toEqual(['status']);
  for(const route of ['/admin','/notifications','/settings/delete','/report']){
    await page.goto(route);
    await expect(page.getByRole('heading',{name:/Platform administration|Notifications|Delete your account|Report abuse/})).toHaveCount(0);
  }
});

test('authenticated operator reaches administration and notification settings',async({browser,baseURL})=>{
  test.skip(!process.env.ADMIN_STORAGE_STATE,'Provide a configured Clerk admin browser state and migrated test database.');
  const context=await browser.newContext({baseURL,storageState:process.env.ADMIN_STORAGE_STATE});
  try{
    const page=await context.newPage();
    await page.goto('/admin?area=overview');
    await expect(page.getByRole('heading',{name:'Platform administration'})).toBeVisible();
    await expect(page.getByText('Registered accounts',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:/Notifications, .* unread/}).click();
    await page.getByRole('link',{name:'Preferences',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Notification preferences'})).toBeVisible();
  }finally{await context.close();}
});

import {expect,test} from '@playwright/test';

test('GitHub connection and source control require an authenticated CodeSync account',async({page})=>{
  await page.goto('/settings/github');
  await expect(page.getByRole('heading',{name:'GitHub integration',exact:true})).toHaveCount(0);
  await page.goto('/projects/00000000-0000-4000-8000-000000000001/source-control');
  await expect(page.getByRole('heading',{name:'Source Control',exact:true})).toHaveCount(0);
  const result=await page.request.post('/api/github/connect',{maxRedirects:0});
  expect([302,303,307,308,401,403,404]).toContain(result.status());
});

test('configured GitHub account settings expose the GitHub App flow',async({browser,baseURL})=>{
  const state=process.env.GITHUB_E2E_STORAGE_STATE;
  test.skip(!state||process.env.GITHUB_ENABLED!=='true','Requires a configured GitHub App and an authenticated Clerk state.');
  const context=await browser.newContext({baseURL,storageState:state});
  try{
    const page=await context.newPage();
    await page.goto('/settings/github');
    await expect(page.getByRole('heading',{name:'GitHub integration',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:/Connect GitHub|Reauthorize GitHub/})).toBeVisible();
  }finally{await context.close();}
});

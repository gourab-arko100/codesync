import { expect, test } from '@playwright/test';

test('landing, help, and the custom 404 work', async ({page}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', {name:/Build together/})).toBeVisible();
  await expect(page.getByRole('region', {name:'Illustrative workspace preview'})).toBeVisible();
  await page.getByRole('link', {name:'Docs', exact:true}).click();
  await expect(page.getByRole('heading', {name:'Documentation',exact:true})).toBeVisible();
  const response = await page.goto('/missing-code-sync-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', {name:'Page missing'})).toBeVisible();
});

test('anonymous visitors cannot access the workspace', async ({page}) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/setup|\/sign-in|accounts\./);
});

test('landing fits a narrow viewport', async ({page}) => {
  await page.setViewportSize({width:375, height:800});
  await page.goto('/');
  await expect(page.getByRole('heading', {name:/Build together/})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});


test('the messaging inbox is protected from anonymous access',async({page})=>{
  await page.goto('/messages');
  await expect(page).toHaveURL(/\/setup|\/sign-in/);
});


test('project overview and account settings require authentication', async({page})=>{
  await page.goto('/projects/00000000-0000-4000-8000-000000000001');
  await expect(page).toHaveURL(/\/setup|\/sign-in/);
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/setup|\/sign-in/);
});

test('public navigation fits small screens and can be skipped by keyboard', async ({page}) => {
  for(const width of [360,390,768,1024,1280,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    await expect(page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Features'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('private responses discourage indexing and cross-origin embedding', async ({request}) => {
  const health=await request.get('/api/health');
  expect(health.headers()['cross-origin-resource-policy']).toBe('same-origin');
  expect(health.headers()['x-robots-tag']).toBe('noindex, nofollow');
  expect(health.headers()['x-content-type-options']).toBe('nosniff');
  const protectedPage=await request.get('/dashboard',{maxRedirects:0});
  expect(protectedPage.headers()['x-robots-tag']).toBe('noindex, nofollow');
  expect(protectedPage.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
});

test('Monaco loads the pinned sanitizer and initializes a real editor',async({page})=>{
  await page.goto('/');
  await page.addScriptTag({url:'/monaco/vs/loader.js'});
  const observed=await page.evaluate(async()=>{
    type Loader={
      config:(config:{paths:{vs:string}})=>void;
      (names:string[],resolve:(...modules:unknown[])=>void,reject:(error:Error)=>void):void;
    };
    const amd=(window as unknown as {require:Loader}).require;
    amd.config({paths:{vs:'/monaco/vs'}});
    const [,purify]=await new Promise<unknown[]>((resolve,reject)=>amd(
      ['vs/editor/editor.main','vs/codesync-dompurify'],(...values)=>resolve(values),reject,
    ));
    const sanitizer=purify as {version:string;sanitize:(input:string)=>string};
    const monaco=(window as unknown as {monaco:{editor:{create:(node:HTMLElement,options:{value:string;language:string})=>{getValue:()=>string;dispose:()=>void}}}}).monaco;
    const host=document.createElement('section');
    host.style.cssText='width:480px;height:200px';
    document.body.append(host);
    const editor=monaco.editor.create(host,{value:'const fixture = true;',language:'typescript'});
    try{
      return {version:sanitizer.version,clean:sanitizer.sanitize('<strong title="fixture">Example</strong>'),value:editor.getValue()};
    }finally{editor.dispose();host.remove();}
  });
  expect(observed).toEqual({version:'3.5.1',clean:'<strong title="fixture">Example</strong>',value:'const fixture = true;'});
});

test('CodeSync metadata and every branded browser icon are served by the production application',async({page,request})=>{
  await page.goto('/');
  await expect(page).toHaveTitle('CodeSync — Collaborative Coding & Academic Workspace');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content','CodeSync brings collaborative coding, project management, AI-assisted learning and academic submissions together in one professional workspace.');
  await expect(page.locator('link[rel="icon"][href="/brand/codesync.svg"]')).toHaveCount(1);
  const icon=(await request.get('/favicon.ico'));
  expect(icon.ok()).toBe(true);
  expect((await icon.body()).readUInt16LE(2)).toBe(1);
  expect((await icon.body()).readUInt16LE(4)).toBeGreaterThanOrEqual(2);
  for(const [path,size] of [['/brand/codesync-16.png',16],['/brand/codesync-32.png',32],['/brand/codesync-192.png',192],['/brand/codesync-512.png',512],['/apple-icon.png',180]] as const){
    const image=await request.get(path);
    expect(image.ok()).toBe(true);
    const bytes=await image.body();
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  }
  expect((await request.get('/brand/codesync.svg')).headers()['content-type']).toContain('image/svg+xml');
  const og=await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(og).toContain('/opengraph-image.png');
  expect((await request.get(new URL(og!).pathname)).ok()).toBe(true);
  await page.goto('/features');
  await expect(page).toHaveURL(/\/guide#features$/);
  await expect(page).toHaveTitle('Features, Documentation & FAQ | CodeSync');
  await expect(page.locator('link[rel="icon"][href="/brand/codesync.svg"]')).toHaveCount(1);
});

import {expect,test} from '@playwright/test';

const sections=[
  ['Features','features'],
  ['How it works','how-it-works'],
  ['Docs','docs'],
] as const;

test('public navigation opens the unified guide, preserves deep links and marks the active section',async({page})=>{
  for(const [label,id] of sections){
    await page.goto('/');
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:label,exact:true}).click();
    await expect(page).toHaveURL(new RegExp('/guide#'+id+'$'));
    await expect(page.getByRole('navigation',{name:'Guide sections'}).getByRole('link',{name:label,exact:true})).toHaveAttribute('aria-current','location');
    await page.reload();
    await expect.poll(()=>page.locator('#'+id).evaluate(section=>{
      const header=document.querySelector('.site-header')!;
      const top=section.getBoundingClientRect().top;
      return top>=header.getBoundingClientRect().bottom&&top<=header.getBoundingClientRect().bottom+55;
    })).toBe(true);
  }
  await page.goto('/guide#features');
  const heading=page.locator('#features');
  await expect(heading.getByRole('heading',{name:'Features',exact:true})).toBeVisible();
  const docs=page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Docs',exact:true});
  await docs.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#docs')).toBeFocused();
  await page.getByRole('link',{name:'Back to top',exact:true}).click();
  await expect(page).toHaveURL(/#top$/);
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(0);
});

test('guide works at mobile, tablet, desktop and with reduced motion',async({page,request})=>{
  for(const width of [360,768,1440]){
    await page.setViewportSize({width,height:900});
    const response=await page.goto('/guide');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading',{level:1})).toHaveText('Everything your team needs to build together.');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({width:390,height:850});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/guide');
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
  const mobile=page.locator('.guide-mobile-nav');
  const trigger=mobile.locator('summary');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(mobile).toHaveAttribute('open','');
  await mobile.getByRole('link',{name:'FAQ',exact:true}).click();
  await expect(page).toHaveURL(/\/guide#faq$/);
  await expect(page.locator('#faq')).toBeFocused();
  await expect(mobile).not.toHaveAttribute('open');
  const question=page.getByText('Can multiple people edit the same file?',{exact:true});
  await question.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Authorized collaborators can edit a shared file/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Authorized collaborators can edit a shared file/)).toBeHidden();
  await expect(page.locator('#faq details')).toHaveCount(30);
  await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Sign in',exact:true})).toHaveAttribute('href','/sign-in');
  await expect(page.locator('.guide-hero').getByRole('link',{name:'Open workspace'})).toHaveAttribute('href','/dashboard');
  const sitemap=await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/guide</loc>');
  expect(sitemap).not.toContain('/dashboard</loc>');
});

test('legacy product URLs redirect to the matching guide sections',async({request})=>{
  for(const [,id] of sections){
    const response=await request.get('/'+id,{maxRedirects:0});
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe('/guide#'+id);
  }
});

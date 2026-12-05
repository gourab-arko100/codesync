import {expect,test} from '@playwright/test';

test('two signed-in accounts exchange a direct message and consent can be revoked',async ({browser,baseURL})=>{
  test.setTimeout(90000);
  test.skip(!process.env.OWNER_STORAGE_STATE||!process.env.EDITOR_STORAGE_STATE,'Provide Clerk browser states and a configured test database.');
  const sender=await browser.newContext({storageState:process.env.OWNER_STORAGE_STATE,baseURL});
  const recipient=await browser.newContext({storageState:process.env.EDITOR_STORAGE_STATE,baseURL});
  try {
    const first=await sender.newPage(),second=await recipient.newPage();
    await Promise.all([first.goto('/messages'),second.goto('/messages')]);
    const [firstProfile,secondProfile]=await Promise.all(
      [sender,recipient].map(async context=>{const r=await context.request.get('/api/messaging?profile=1');expect(r.ok()).toBe(true);return r.json();}));
    const request=await sender.request.post('/api/messaging',{headers:{origin:baseURL!},data:{type:'request',target:secondProfile.id}});
    expect(request.ok()).toBe(true);
    const {conversation}=await request.json();
    await Promise.all([first.goto('/messages?conversation='+conversation),second.goto('/messages?conversation='+conversation)]);
    const accept=second.getByRole('button',{name:'Accept request'});
    if(await accept.waitFor({state:'visible',timeout:5000}).then(()=>true,()=>false))await accept.click();
    await expect(first.getByRole('textbox',{name:'Message',exact:true})).toBeVisible({timeout:25000});
    const literal='<img onerror="alert(1)"> example '+Date.now();
    await first.getByRole('textbox',{name:'Message',exact:true}).fill(literal);
    await first.getByRole('button',{name:'Send',exact:true}).click();
    await expect(second.getByText(literal,{exact:true})).toBeVisible({timeout:20000});
    await expect(second.locator('.chat-log img[onerror]')).toHaveCount(0);
    const block=await recipient.request.post('/api/messaging',{headers:{origin:baseURL!},data:{type:'block',target:firstProfile.id,enabled:true}});
    expect(block.ok()).toBe(true);
    expect((await sender.request.get('/api/messaging?conversation='+conversation)).status()).toBe(404);
    await recipient.request.post('/api/messaging',{headers:{origin:baseURL!},data:{type:'block',target:firstProfile.id,enabled:false}});
  }finally{await sender.close();await recipient.close();}
});

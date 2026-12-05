import { expect, test } from '@playwright/test';

test('independent accounts sync a moved file, chat, and enforce a downgrade', async ({browser, baseURL}) => {
  test.setTimeout(90000);
  test.skip(!process.env.OWNER_STORAGE_STATE || !process.env.EDITOR_STORAGE_STATE, 'Provide two Clerk storage states and a configured app.');
  const owner = await browser.newContext({storageState:process.env.OWNER_STORAGE_STATE, baseURL});
  const editor = await browser.newContext({storageState:process.env.EDITOR_STORAGE_STATE, baseURL});
  try {
    const lead = await owner.newPage();
    await lead.goto('/dashboard');
    await lead.getByRole('button', {name:'New project'}).click();
    await lead.getByLabel('Name', {exact:true}).fill('Collaboration test ' + Date.now());
    await lead.getByRole('button', {name:'Create project'}).click();
    await expect(lead).toHaveURL(/\/workspace\//);
    await lead.getByRole('button', {name:'Members'}).click();
    await lead.getByRole('button', {name:'Create invitation'}).click();
    const link = lead.getByLabel(/Invitation link/);
    await expect(link).toHaveValue(/\/invite\//);
    const peer = await editor.newPage();
    await peer.goto(await link.inputValue());
    await peer.getByRole('button', {name:'Join project'}).click();
    await expect(peer).toHaveURL(lead.url());
    await lead.getByRole('button', {name:'Files', exact:true}).click();
    await expect(lead.getByText('connected', {exact:true})).toBeVisible();
    await expect(peer.getByText('connected', {exact:true})).toBeVisible();
    await lead.locator('.monaco-editor').click();
    await lead.keyboard.type('Synced from owner');
    await expect(peer.locator('.view-lines')).toContainText('Synced from owner', {timeout:15000});
    await peer.getByRole('button', {name:'Chat', exact:true}).click();
    await peer.getByRole('textbox', {name:'Project message'}).fill('From the second account');
    await peer.getByRole('button', {name:'Send', exact:true}).click();
    await lead.getByRole('button', {name:'Chat', exact:true}).click();
    await expect(lead.getByText('From the second account', {exact:true})).toBeVisible({timeout:15000});
    lead.once('dialog',dialog=>dialog.accept('shared/README.md'));
    await lead.getByRole('button',{name:'Rename',exact:true}).click();
    await expect(peer.locator('.editor-tab strong')).toHaveText('shared/README.md',{timeout:15000});
    await lead.getByRole('button',{name:'Actions for shared'}).click();
    lead.once('dialog',dialog=>dialog.accept('moved'));
    await lead.getByRole('button',{name:'Rename / move',exact:true}).click();
    await expect(peer.locator('.editor-tab strong')).toHaveText('moved/README.md',{timeout:15000});
    await expect(peer.locator('.view-lines')).toContainText('Synced from owner');
    await lead.getByRole('button',{name:'Members',exact:true}).click();
    await lead.getByLabel(/^Role for /).selectOption('viewer');
    await expect(peer.getByText('Read only',{exact:true})).toBeVisible({timeout:15000});
    await expect(peer.getByRole('button',{name:'Rename',exact:true})).toHaveCount(0);
  } finally { await owner.close(); await editor.close(); }
});

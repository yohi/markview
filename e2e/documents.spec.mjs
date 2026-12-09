import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const button = (p, name) => p.getByRole('button', {name, exact:true});
const editor = p => p.locator('.editor-shell .cm-content');
const status = p => p.locator('.document-status');
async function edit(p, text) {
  await editor(p).focus();
  await p.keyboard.press('Control+a');
  await p.keyboard.insertText(text);
}
async function save(p, title) {
  await button(p,'Save').click();
  await p.getByRole('dialog', {name:'Save document'}).getByRole('textbox').fill(title);
  await p.getByRole('dialog', {name:'Save document'}).getByRole('button',{name:'Save',exact:true}).click();
  await expect(status(p)).toContainText('Saved locally');
}
async function documents(p) { await button(p,'Documents').click(); }
async function open(p,title) { await documents(p); await button(p,title).click(); await expect(status(p)).toContainText(title); }
test('manual persistence, reload, raw download and unsaved guard', async ({page}) => {
  await page.goto('/');
  await edit(page,'# 日本語\n- [ ] item');
  await save(page,'設計');
  await page.reload();
  await expect(status(page)).toContainText('Temporary');
  await open(page,'設計');
  await expect(editor(page)).toContainText('日本語');
  await button(page,'Close documents').click();
  const dl = page.waitForEvent('download');
  await button(page,'Download .md').click();
  const download = await dl;
  expect(download.suggestedFilename()).toBe('設計.md');
  expect((await readFile(await download.path())).toString('utf8')).toBe('# 日本語\n- [ ] item');
  await edit(page,'changed');
  await button(page,'New').click();
  await page.getByRole('dialog',{name:'Unsaved changes'}).getByRole('button',{name:'Cancel'}).click();
  await expect(editor(page)).toContainText('changed');
  await button(page,'New').click();
  await page.getByRole('dialog',{name:'Unsaved changes'}).getByRole('button',{name:'Discard'}).click();
  await expect(status(page)).toContainText('Temporary');
  await open(page,'設計');
  await expect(editor(page)).toContainText('日本語');
});
test('autosave only applies to saved documents and conflicts preserve text', async ({page,context}) => {
  await page.goto('/');
  await button(page,'Auto Save Off').click();
  await edit(page,'temporary');
  await documents(page);
  await expect(page.getByLabel('Saved documents')).toContainText('No matching documents');
  await button(page,'Close documents').click();
  await save(page,'Shared');
  const other = await context.newPage();
  await other.goto('/');
  await open(other,'Shared');
  await button(other,'Close documents').click();
  await button(other,'Auto Save On').click();
  await edit(page,'winner');
  await expect(status(page)).toContainText('Saved locally',{timeout:10000});
  await edit(other,'loser');
  await expect(status(other)).toContainText('Conflict',{timeout:10000});
  await button(other,'Save').click();
  await expect(editor(other)).toContainText('loser');
  await expect(status(other)).toContainText('Conflict');
  await other.close({runBeforeUnload:false});
});
test('Vim write and quit operate on saved documents', async ({page}) => {
  await page.goto('/');
  await button(page,'Vim mode').click();
  await editor(page).focus();
  await page.keyboard.press('i'); await page.keyboard.insertText('vim content'); await page.keyboard.press('Escape');
  const ex = async text => { await editor(page).focus(); await page.keyboard.press(':'); await page.keyboard.type(text); await page.keyboard.press('Enter'); };
  await ex('w VimDoc');
  await expect(status(page)).toContainText('Saved locally');
  await ex('q');
  await expect(status(page)).toContainText('Temporary');
  await ex('e VimDoc');
  await expect(editor(page)).toContainText('vim content');
  await ex('q!');
  await expect(status(page)).toContainText('Temporary');
});
test('storage unavailable does not prevent temporary editing', async ({page}) => {
  await page.addInitScript(() => { Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Denied','SecurityError')}}); });
  await page.goto('/');
  await edit(page,'temporary editor');
  await expect(editor(page)).toContainText('temporary editor');
  await expect(status(page)).toContainText('Temporary editing remains available');
});

test('rename, search, save as, delete and import preserve saved records', async ({page}) => {
  await page.goto('/');
  await edit(page,'original');
  await save(page,'Alpha');
  await button(page,'Save As').click();
  let dialog = page.getByRole('dialog',{name:'Save document'});
  await dialog.getByRole('textbox').fill('Beta');
  await dialog.getByRole('button',{name:'Save'}).click();
  await expect(status(page)).toContainText('Beta');
  await expect(status(page)).toContainText('Saved locally');
  await documents(page);
  await page.getByRole('textbox',{name:'Search documents'}).fill('Alp');
  await expect(button(page,'Alpha')).toBeVisible();
  await expect(button(page,'Beta')).toHaveCount(0);
  await button(page,'Rename').click();
  dialog = page.getByRole('dialog',{name:'Rename document'});
  await dialog.getByRole('textbox').fill('Gamma');
  await dialog.getByRole('button',{name:'Save'}).click();
  await page.getByRole('textbox',{name:'Search documents'}).fill('');
  await expect(button(page,'Gamma')).toBeVisible();
  await expect(button(page,'Alpha')).toHaveCount(0);
  await button(page,'Gamma').click();
  await expect(status(page)).toContainText('Gamma');
  await button(page,'Close documents').click();
  await button(page,'Auto Save Off').click();
  await page.locator('input[type=file]').setInputFiles({name:'import.md',mimeType:'text/markdown',buffer:Buffer.from('imported')});
  await expect(status(page)).toContainText('Temporary');
  await expect(editor(page)).toContainText('imported');
  await button(page,'New').click();
  await page.getByRole('dialog',{name:'Unsaved changes'}).getByRole('button',{name:'Discard'}).click();
  await open(page,'Gamma');
  await expect(editor(page)).toContainText('original');
  const beta = page.locator('.document-list-item').filter({has:button(page,'Beta')});
  await beta.getByRole('button',{name:'Delete'}).click();
  await page.getByRole('dialog',{name:'Delete document?'}).getByRole('button',{name:'Delete'}).click();
  await expect(button(page,'Beta')).toHaveCount(0);
  await expect(button(page,'Gamma')).toBeVisible();
});

test('save failure preserves editor and Vim write-and-quit does not close', async ({page}) => {
  await page.goto('/');
  await edit(page,'original');
  await save(page,'Quota');
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = function() { throw new DOMException('Full','QuotaExceededError'); };
  });
  await button(page,'Vim mode').click();
  await editor(page).focus(); await page.keyboard.press('A'); await page.keyboard.insertText(' changed'); await page.keyboard.press('Escape');
  await page.keyboard.press(':'); await page.keyboard.type('wq'); await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Browser storage quota exceeded.');
  await expect(editor(page)).toContainText('original changed');
  await expect(status(page)).toContainText('Quota');
});

test('Ctrl+S, preview checkbox, and document switching isolate undo history', async ({page}) => {
  await page.goto('/');
  await edit(page,'# First\n- [ ] item');
  await page.keyboard.press('Control+s');
  const dialog = page.getByRole('dialog',{name:'Save document'});
  await dialog.getByRole('textbox').fill('First');
  await dialog.getByRole('button',{name:'Save'}).click();
  await expect(status(page)).toContainText('Saved locally');
  await page.locator('.workspace-frame .preview-body').getByRole('checkbox').check();
  await expect(status(page)).toContainText('Unsaved changes');
  await button(page,'Save').click();
  await expect(status(page)).toContainText('Saved locally');
  await button(page,'New').click();
  await expect(status(page)).toContainText('Temporary');
  await edit(page,'second');
  await save(page,'Second');
  await open(page,'First');
  await button(page,'Close documents').click();
  await editor(page).focus(); await page.keyboard.press('Control+z');
  await expect(editor(page)).toContainText('# First');
  await expect(editor(page)).toContainText('[x] item');
  await expect(editor(page)).not.toContainText('second');
});

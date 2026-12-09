import { test, expect } from '@playwright/test';

const toggle = (page) => page.getByRole('button', { name: 'Vim mode', exact: true });
const editor = (page) => page.locator('.editor-shell .cm-content');
const status = (page) => page.locator('.editor-shell .cm-vim-panel');
const preview = (page) => page.locator('.workspace-frame .preview-body');

test('Vim opt-in, modal editing, preview synchronization and undo across toggle', async ({ page }) => {
  await page.goto('/');
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(status(page)).toHaveCount(0);
  await toggle(page).click();
  await expect(status(page)).toContainText(/NORMAL/i);
  await editor(page).focus();
  await page.keyboard.press('i');
  await expect(status(page)).toContainText(/INSERT/i);
  await page.keyboard.insertText('日本語');
  await expect(preview(page)).toContainText('日本語');
  await page.keyboard.press('Escape');
  await expect(status(page)).toContainText(/NORMAL/i);
  await page.keyboard.press('v');
  await expect(status(page)).toContainText(/VISUAL/i);
  await page.keyboard.press('Escape');
  await page.keyboard.press('0');
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await expect(preview(page)).not.toContainText('日本語');
  await page.keyboard.press('u');
  await expect(preview(page)).toContainText('日本語');

  // Reconfiguring Vim must not recreate the editor or discard its history.
  const original = await editor(page).elementHandle();
  await toggle(page).click();
  await expect(status(page)).toHaveCount(0);
  expect(await original.evaluate(node => node === document.querySelector('.editor-shell .cm-content'))).toBe(true);
  await editor(page).focus();
  await page.keyboard.press('Control+z');
  await expect(preview(page)).not.toContainText('日本語');
  await page.keyboard.press('Control+Shift+z');
  await expect(preview(page)).toContainText('日本語');
  await toggle(page).click();
  await expect(status(page)).toContainText(/NORMAL/i);
  await expect(preview(page)).toContainText('日本語');
});

test('Vim preference survives view changes and reload but Markdown does not', async ({ page }) => {
  await page.goto('/');
  await toggle(page).click();
  await editor(page).focus();
  await page.keyboard.press('i');
  await page.keyboard.insertText('temporary document');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '▤ Preview' }).click();
  await expect(preview(page)).toContainText('temporary document');
  await page.getByRole('button', { name: '✎ Editor' }).click();
  await expect(status(page)).toContainText(/NORMAL/i);
  await expect(editor(page)).toContainText('temporary document');
  expect(await page.evaluate(() => Object.entries(localStorage))).toEqual([['markview.vim-mode', 'true']]);
  page.once('dialog', dialog => dialog.accept());
  await page.reload();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(status(page)).toContainText(/NORMAL/i);
  await expect(preview(page)).not.toContainText('temporary document');
  await toggle(page).click();
  await page.reload();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(status(page)).toHaveCount(0);
});

test('Vim remains usable with storage blocked and in maximized workspace', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Denied', 'SecurityError'); },
    });
  });
  await page.goto('/');
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await toggle(page).click();
  await page.getByRole('button', { name: 'Maximize workspace in browser window' }).click();
  await editor(page).focus();
  await page.keyboard.press('i');
  await page.keyboard.insertText('maximized');
  await page.keyboard.press('Escape');
  await expect(status(page)).toContainText(/NORMAL/i);
  await expect(preview(page)).toContainText('maximized');
  await expect(page.getByRole('button', { name: 'Restore workspace size' })).toBeVisible();
});

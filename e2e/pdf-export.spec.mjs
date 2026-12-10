import { test, expect } from '@playwright/test';

async function load(page, source) {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'pdf.md', mimeType: 'text/markdown', buffer: Buffer.from(source),
  });
  await page.locator('.export-menu summary').click();
  await page.getByRole('button', { name: 'Export PDF…' }).click();
  return page.getByRole('dialog', { name: 'Export PDF' });
}

test('full PDF snapshot, native print, multi-page output and cleanup', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => { window.printCalls = 0; window.print = () => { window.printCalls++; }; });
  const source = ['# 日本語の設計書', 'Selectable text and [link](https://example.com).',
    '~~~mermaid', 'flowchart TD', 'A[利用者] --> B[認証]', '~~~',
    '| A | B |', '| --- | --- |', '| data | value |',
    ...Array.from({ length: 90 }, (_, i) => 'Paragraph ' + i + ' with text and details.\n'),
    'Final paragraph marker.'].join('\n\n').replace('~~~mermaid\n\nflowchart TD\n\nA[利用者] --> B[認証]\n\n~~~', '~~~mermaid\nflowchart TD\nA[利用者] --> B[認証]\n~~~')
    .replace('| A | B |\n\n| --- | --- |\n\n| data | value |', '| A | B |\n| --- | --- |\n| data | value |');
  const dialog = await load(page, source);
  await expect(dialog.getByLabel('Paper size')).toHaveValue('A4');
  await dialog.getByLabel('Theme').selectOption('mono');
  await dialog.getByRole('button', { name: 'Prepare PDF' }).click();
  const host = page.locator('.pdf-print-host[data-ready=true]');
  await expect(host).toHaveCount(1, { timeout: 35000 });
  await expect(host).toContainText('Final paragraph marker.');
  await expect(host.locator('.mermaid-svg svg')).toHaveCount(1);
  await expect(host.locator('.mermaid-toolbar')).toHaveCount(0);
  await expect(host.locator('table')).toHaveCount(1);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#root')).toBeHidden();
  await expect(host).toBeVisible();
  const pdf = await page.pdf({ path: info.outputPath('markview.pdf'), preferCSSPageSize: true, printBackground: true });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length).toBeGreaterThan(1);
  await page.emulateMedia({ media: 'screen' });
  await dialog.getByRole('button', { name: 'Print / Save as PDF' }).click();
  expect(await page.evaluate(() => window.printCalls)).toBe(1);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.pdf-print-host')).toHaveCount(0);
  await page.getByRole('button', { name: 'Copy Raw' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(source);
});

test('invalid Mermaid blocks print and cancel restores workspace', async ({ page }) => {
  await page.addInitScript(() => { window.printCalls = 0; window.print = () => { window.printCalls++; }; });
  const dialog = await load(page, '# Invalid\n\n~~~mermaid\nnot a diagram\n~~~');
  await dialog.getByRole('button', { name: 'Prepare PDF' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Mermaid', { timeout: 35000 });
  await expect(dialog.getByRole('button', { name: 'Print / Save as PDF' })).toHaveCount(0);
  expect(await page.evaluate(() => window.printCalls)).toBe(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.pdf-print-host')).toHaveCount(0);
});

import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';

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
  const pdfPath = info.outputPath('markview.pdf');
  const pdf = await page.pdf({ path: pdfPath, preferCSSPageSize: true, printBackground: true });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length).toBeGreaterThan(1);
  // CI installs Poppler and Japanese fonts explicitly. Local browser tests
  // can still run without Poppler, but do not claim text extraction then.
  const extracted = spawnSync('pdftotext', ['-enc', 'UTF-8', pdfPath, '-'], { encoding: 'utf8' });
  if (extracted.error?.code === 'ENOENT' && !process.env.CI) {
    test.info().annotations.push({ type: 'limitation', description: 'pdftotext missing; PDF text extraction not checked' });
  } else {
    expect(extracted.error).toBeUndefined();
    expect(extracted.status).toBe(0);
    expect(extracted.stdout).toContain('日本語の設計書');
    expect(extracted.stdout).toContain('Selectable text');
    expect(extracted.stdout).toContain('Final paragraph marker.');
    expect(extracted.stdout).not.toContain('MARKDOWN WORKSPACE');
  }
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

test('paper settings, cancellation, and failed image recovery', async ({ page }) => {
  await page.route('https://example.invalid/missing.png', route => route.abort());
  const dialog = await load(page, '# Image failure\n\n![missing](https://example.invalid/missing.png)');
  await dialog.getByLabel('Paper size').selectOption('A3');
  await dialog.getByLabel('Orientation').selectOption('landscape');
  await dialog.getByLabel('Margin').selectOption('25');
  await dialog.getByLabel('Theme').selectOption('dark');
  await dialog.getByRole('button', { name: 'Prepare PDF' }).click();
  await expect(dialog.getByRole('alert')).toContainText('image', { timeout: 35000 });
  await expect(page.locator('.pdf-print-host')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Settings' }).click();
  await expect(dialog.getByLabel('Paper size')).toHaveValue('A3');
  await expect(dialog.getByLabel('Orientation')).toHaveValue('landscape');
  await expect(dialog.getByLabel('Margin')).toHaveValue('25');
  await expect(dialog.getByLabel('Theme')).toHaveValue('dark');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.export-menu summary')).toContainText('Export');
  await expect(page.locator('.export-menu summary')).not.toContainText('Exporting');
});

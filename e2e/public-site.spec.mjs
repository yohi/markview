import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const canonical = 'https://markview.y-ohi.com';
const expectedHeaders = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};
const assertHeaders = response => {
  const headers = response.headers();
  for (const [name, value] of Object.entries(expectedHeaders)) {
    expect(headers[name], name).toBe(value);
  }
};

test('built static files, canonical pages, robots and sitemap served by local Workers', async ({ request, baseURL }) => {
  expect(await readFile('dist/_headers', 'utf8')).toContain('X-Content-Type-Options: nosniff');
  for (const [path, heading] of [['/', 'MarkView — Markdown Editor'], ['/about/', 'About MarkView'], ['/privacy/', 'Privacy']]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toMatch(/^text\/html\b/i);
    assertHeaders(response);
    const html = await response.text();
    expect(html).toContain('<h1>' + heading);
    expect(html).toContain('href="' + canonical + path + '"');
    if (path !== '/') expect(html).not.toContain('id="root"');
    else expect(html).toContain('GitHub Flavored Markdown');
  }
  for (const path of ['/about', '/privacy', '/about/index.html', '/privacy/index.html']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect([301, 302, 307, 308]).toContain(response.status());
    const location = new URL(response.headers().location, baseURL);
    expect(location.origin).toBe(new URL(baseURL).origin);
    expect(location.pathname).toBe(path.startsWith('/about') ? '/about/' : '/privacy/');
    expect((await request.get(location.href, { maxRedirects: 0 })).status()).toBe(200);
  }
  const robots = await request.get('/robots.txt', { maxRedirects: 0 });
  expect(robots.status()).toBe(200);
  expect(robots.headers()['content-type']).toMatch(/^text\/plain\b/i);
  assertHeaders(robots);
  expect(await robots.text()).toBe('User-agent: *\nAllow: /\n\nSitemap: ' + canonical + '/sitemap.xml\n');
  const sitemap = await request.get('/sitemap.xml', { maxRedirects: 0 });
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()['content-type']).toMatch(/^(application|text)\/xml\b/i);
  assertHeaders(sitemap);
  const xml = await sitemap.text();
  expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
  expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])).toEqual([
    canonical + '/', canonical + '/about/', canonical + '/privacy/',
  ]);
});

test('no JavaScript required for public information; mobile light and dark', async ({ browser, baseURL }) => {
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ javaScriptEnabled: false, colorScheme, viewport: { width: 375, height: 812 } });
    try {
      const page = await context.newPage();
      await page.goto(baseURL);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Markdown Editor');
      await expect(page.getByText(/Documents you choose to save/)).toBeVisible();
      await page.getByRole('link', { name: 'About', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'About MarkView' })).toBeVisible();
      await page.getByRole('navigation').getByRole('link', { name: 'Privacy' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
      await expect(page.getByText(/not shared with markview/)).toBeVisible();
      await expect(page.locator('.site-info')).toHaveCSS('color', colorScheme === 'light' ? 'rgb(28, 39, 52)' : 'rgb(231, 237, 245)');
      const bounds = await page.locator('.site-info').boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(375);
    } finally { await context.close(); }
  }
});

test('editor launches and information tabs preserve unsaved Markdown', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.locator('.editor-shell .cm-content')).toBeVisible();
  await expect(page.locator('#root > .site-info')).toHaveCount(0);
  const text = '# Unsaved draft\n\nKeep this text';
  await page.locator('.editor-shell .cm-content').focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
  const nav = page.getByRole('navigation', { name: 'Site information' });
  for (const [name, path] of [['About', '/about/'], ['Privacy', '/privacy/']]) {
    const link = nav.getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const [opened] = await Promise.all([context.waitForEvent('page'), link.click()]);
    await opened.waitForLoadState('domcontentloaded');
    expect(new URL(opened.url()).pathname).toBe(path);
    expect(await opened.evaluate(() => window.opener === null)).toBe(true);
    await opened.close();
    await expect(page.locator('.editor-shell .cm-content')).toContainText('Keep this text');
  }
  await expect(nav.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/yohi/markview');
  await page.getByRole('button', { name: 'Copy Raw' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  await page.getByRole('button', { name: 'Maximize workspace in browser window' }).click();
  await expect(nav).toBeVisible();
  await page.getByRole('button', { name: 'Restore workspace size' }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(nav).toBeVisible();
});

test('SPA fallback and external image display remain functional', async ({ page }) => {
  await page.route('https://example.invalid/preview.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="blue"/></svg>',
  }));
  await page.goto('/existing-spa-fallback');
  await expect(page.locator('.editor-shell .cm-content')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({
    name: 'external.md', mimeType: 'text/markdown', buffer: Buffer.from('![Remote image](https://example.invalid/preview.svg)'),
  });
  const image = page.locator('.workspace-frame .preview-body img');
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(20);
});

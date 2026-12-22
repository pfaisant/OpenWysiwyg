import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { pages, ORIGIN } from '../site/pages.js';

const paths = Object.keys(pages);
const converters = ['/markdown-to-html/', '/html-to-markdown/'];
const errors = new WeakMap();
const output = page => page.locator('#output');

test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', error => errors.get(page).push(error.message));
});
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]));

async function openEditor(page) {
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
}
const editorText = page => page.frameLocator('iframe[title="Rendered document"]').locator('body');

for (const path of paths) {
  test(`${path} has complete, unique metadata and working links`, async ({ page, request }) => {
    const html = await (await request.get(path)).text();
    expect(html).not.toContain('<!-- site:');
    await page.goto(path);
    await expect(page.locator('h1')).toHaveCount(1);
    const title = await page.title();
    const description = await page.locator('meta[name=description]').getAttribute('content');
    expect(title.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeGreaterThan(70);
    expect(description.length).toBeLessThanOrEqual(160);
    for (const other of paths.filter(other => other !== path)) {
      expect(pages[other].title).not.toBe(title);
      expect(pages[other].description).not.toBe(description);
    }
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', ORIGIN + path);
    const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(data['@graph'].length).toBeGreaterThan(0);
    const image = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
    const png = await (await request.get(image.pathname)).body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    const links = await page.locator('a[href^="/"], link[href^="/"]').evaluateAll(all => [...new Set(all.map(link => link.getAttribute('href').split('#')[0]))]);
    for (const other of paths) expect(links.concat(path)).toContain(other);
    for (const link of links) expect((await request.head(link)).status(), link).toBe(200);
  });
}

test('the sitemap lists every public page and nothing else', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1])).toEqual(paths.map(path => ORIGIN + path));
  expect(await (await request.get('/robots.txt')).text()).toContain(`${ORIGIN}/sitemap.xml`);
});

for (const width of [320, 390, 768, 1280, 2440]) {
  test(`the tool pages fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of paths.slice(1)) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
      const cut = await page.locator('.pane-head').evaluateAll(heads => heads.filter(head => head.scrollWidth > head.clientWidth + 1).length);
      expect(cut, `${path} controls`).toBe(0);
    }
  });
}

for (const viewport of [{ width: 2440, height: 1200 }, { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`the placeholder starts where typed text starts at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openEditor(page);
    const frame = page.frameLocator('iframe[title="Rendered document"]');
    const placeholder = await editorText(page).evaluate(body => {
      const style = getComputedStyle(body, '::before');
      return { text: style.content, left: body.getBoundingClientRect().left + parseFloat(style.left), top: body.getBoundingClientRect().top + parseFloat(style.top) };
    });
    expect(placeholder.text).toContain('Write here');
    // The margins beside the text belong to the page too.
    await page.mouse.click(8, viewport.height / 2);
    await page.keyboard.type('Typed');
    await expect(frame.locator('p')).toHaveText('Typed');
    const typed = await frame.locator('p').boundingBox();
    const host = await page.locator('iframe[title="Rendered document"]').boundingBox();
    expect(Math.abs(typed.x - host.x - placeholder.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(typed.y - host.y - placeholder.top)).toBeLessThanOrEqual(1);
    // Source and rendered text share a left edge.
    await page.locator('[data-view=html]').click();
    const source = await page.locator('.cm-line').first().evaluate(line => line.getBoundingClientRect().left + parseFloat(getComputedStyle(line).paddingLeft));
    expect(Math.abs(source - typed.x)).toBeLessThanOrEqual(viewport.width < 640 ? 1 : 9);
  });
}

for (const path of converters) {
  test(`${path} documents exactly what the converter returns`, async ({ page }) => {
    await page.goto(path);
    const rows = await page.locator('.examples tbody tr').evaluateAll(all => all.map(row => [...row.querySelectorAll('code')].map(code => code.textContent)));
    expect(rows.length).toBeGreaterThan(5);
    for (const [source, result] of rows) {
      await page.locator('#input').fill(source);
      await expect.poll(async () => (await output(page).textContent()).trim()).toBe(result);
    }
  });
}

test('lists convert with one space and keep nesting, numbers and paragraphs', async ({ page }) => {
  await page.goto('/html-to-markdown/');
  await page.locator('#input').fill('<ul><li>One<ul><li>Inner</li><li>Second</li></ul></li><li>Two</li></ul><ol start="9"><li>Nine</li><li><p>Ten</p><p>More</p></li><li>Eleven</li></ol>');
  await expect(output(page)).toHaveText('- One\n  - Inner\n  - Second\n- Two\n\n9. Nine\n10. Ten\n    \n    More\n    \n11. Eleven'.replace(/\n +\n/g, '\n\n'), { useInnerText: false });
  const markdown = await output(page).textContent();
  await page.goto('/markdown-to-html/');
  await page.locator('#input').fill(markdown);
  const structure = await output(page).evaluate(pre => {
    const body = new DOMParser().parseFromString(pre.textContent, 'text/html').body;
    return { inner: body.querySelectorAll('ul ul > li').length, start: body.querySelector('ol').getAttribute('start'), items: body.querySelectorAll('ol > li').length, code: body.querySelectorAll('pre').length };
  });
  expect(structure).toEqual({ inner: 2, start: '9', items: 3, code: 0 });
});

test('the example gives way to pasted text, and the result can be copied and downloaded', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/markdown-to-html/');
  await expect(output(page)).toContainText('<h1>Weekend market</h1>');
  await page.locator('#input').click();
  await page.keyboard.insertText('# Mine');
  await expect(output(page)).toHaveText('<h1>Mine</h1>');
  await page.locator('#copy').click();
  await expect(page.locator('#status')).toHaveText('HTML copied.');
  expect((await page.evaluate(() => navigator.clipboard.readText())).trim()).toBe('<h1>Mine</h1>');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()]);
  expect(download.suggestedFilename()).toBe('document.html');
  expect((await readFile(await download.path(), 'utf8')).trim()).toBe('<h1>Mine</h1>');
  await page.locator('[data-show=preview]').click();
  await expect(page.frameLocator('#preview').locator('h1')).toHaveText('Mine');
  await page.locator('#clear').click();
  await expect(output(page)).toBeEmpty();
});

test('the viewer applies the chosen width and never runs scripts', async ({ page }) => {
  await page.goto('/html-viewer/');
  const frame = page.frameLocator('#preview');
  const columns = () => frame.locator('main').evaluate(main => getComputedStyle(main).gridTemplateColumns.split(' ').length);
  await expect.poll(columns).toBe(3);
  await page.locator('[data-width="390"]').click();
  await expect(page.locator('#size')).toContainText('Phone, 390 px wide');
  await expect.poll(columns).toBe(1);
  await page.locator('#input').fill('<h1>Safe</h1><script>top.ran = true; document.body.textContent = "ran"</script><img src="x" onerror="top.ran = true">');
  await expect(frame.locator('h1')).toHaveText('Safe');
  expect(await page.evaluate(() => window.ran)).toBeUndefined();
  await expect(page.locator('#preview')).toHaveAttribute('sandbox', '');
});

test('a converted document opens in the editor and never replaces a draft unasked', async ({ page }) => {
  await page.goto('/markdown-to-html/');
  await page.locator('#input').fill('# Handed over');
  await page.locator('#edit').click();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(editorText(page).locator('h1')).toHaveText('Handed over');
  await expect(page.locator('#format-label')).toHaveText('Detected: Markdown');

  await page.goto('/html-viewer/');
  await page.locator('#input').fill('<p>Another page</p>');
  await page.locator('#edit').click();
  await expect(page.locator('#replace-dialog')).toBeVisible();
  await page.locator('#replace-cancel').click();
  await expect(editorText(page).locator('h1')).toHaveText('Handed over');
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#replace-dialog')).toBeHidden();
});

test('the embedded editor does not link to pages that refuse to be framed', async ({ page }) => {
  await page.goto('/?embed=workbench');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('#settings-button').click();
  await expect(page.locator('.settings-footer nav')).toBeHidden();
  await expect(page.locator('.settings-footer a[href="/guide/"]')).toBeHidden();
});

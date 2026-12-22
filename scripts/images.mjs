// Draws the icons and the preview images from the built pages: npm run build, then
// npm run images, then build again to publish them.
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createStaticServer } from './serve.mjs';

const server = await createStaticServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const svg = await readFile('public/favicon.svg', 'utf8');

async function icon(size, square = false) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${square ? svg.replace('rx="11"', '') : svg}`);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
}

const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(size => icon(size)));
const directory = Buffer.alloc(6 + 16 * sizes.length);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
images.forEach((image, index) => {
  const at = 6 + 16 * index;
  directory[at] = directory[at + 1] = sizes[index];
  directory.writeUInt16LE(1, at + 4);
  directory.writeUInt16LE(32, at + 6);
  directory.writeUInt32LE(image.length, at + 8);
  directory.writeUInt32LE(offset, at + 12);
  offset += image.length;
});
await writeFile('public/favicon.ico', Buffer.concat([directory, ...images]));
await writeFile('public/apple-touch-icon.png', await icon(180, true));

const sample = `# Weekend market

Open **Saturday**, 9 to 1. See the [map](https://example.com/map) before you come.

- [x] Bread
- [ ] Goat cheese

| Stall | Pitch |
| ----- | ----: |
| Honey | 12    |
`;
await mkdir('public/og', { recursive: true });
const pages = { home: '/', 'markdown-to-html': '/markdown-to-html/', 'html-to-markdown': '/html-to-markdown/', 'html-viewer': '/html-viewer/' };
await Promise.all(Object.entries(pages).map(async ([name, path]) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 504 }, deviceScaleFactor: 1.25 });
  await page.goto(origin + path);
  if (path === '/') {
    await page.waitForSelector('body[data-ready=true]');
    await page.click('[data-view=html]');
    await page.locator('.cm-content').fill(sample);
    await page.click('[data-view=rendered]');
    await page.evaluate(() => document.activeElement.blur());
  } else {
    // A shared image needs the name and the tool, not the site menu.
    await page.addStyleTag({ content: '.site-header nav{display:none!important}.tool{padding-top:28px!important}.bench{height:420px!important}' });
  }
  await page.waitForTimeout(250);
  await page.screenshot({ path: `public/og/${name}.png` });
  await page.close();
}));
await browser.close();
server.close();

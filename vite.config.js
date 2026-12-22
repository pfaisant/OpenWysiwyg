import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { pages, head, header, footer, toolLinks, mark, sitemap } from './site/pages.js';

// Change this when the text of a public page changes; search engines read it.
const CONTENT_DATE = '2026-12-22';

const entry = path => resolve(import.meta.dirname, `.${path}index.html`);

export default defineConfig({
  appType: 'mpa',
  build: {
    rolldownOptions: { input: Object.keys(pages).map(entry) },
    chunkSizeWarningLimit: 2000,
  },
  plugins: [{
    name: 'openwysiwyg-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path }) {
        const page = path.replace(/index\.html$/, '');
        if (!pages[page]) return html;
        return html
          .replace('<!-- site:head -->', () => head(page))
          .replace('<!-- site:header -->', () => header(page))
          .replace('<!-- site:footer -->', () => footer())
          .replace('<!-- site:links -->', () => toolLinks())
          .replace('<!-- site:mark -->', () => mark);
      },
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(CONTENT_DATE) });
    },
  }],
});

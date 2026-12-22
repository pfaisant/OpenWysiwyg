// Titles, descriptions and the shared head, header and footer of the public pages.
// vite.config.js inserts them at build time, so every page is complete HTML.
export const ORIGIN = 'https://openwysiwyg.hackdict.com';
const REPOSITORY = 'https://github.com/pfaisant/OpenWysiwyg';

export const pages = {
  '/': {
    title: 'Free Online WYSIWYG HTML Editor – OpenWysiwyg',
    description: 'Write visually or edit the HTML in one browser tab. Paste Markdown and copy it as HTML. Free, open source, no sign-up, and your document stays in your browser.',
    image: 'home', type: 'app',
  },
  '/markdown-to-html/': {
    title: 'Markdown to HTML Converter – OpenWysiwyg',
    description: 'Paste Markdown and copy clean HTML. Tables, task lists and code blocks included. Free, no sign-up, and your text stays in your browser.',
    name: 'Markdown to HTML', image: 'markdown-to-html', type: 'app',
  },
  '/html-to-markdown/': {
    title: 'HTML to Markdown Converter – OpenWysiwyg',
    description: 'Paste HTML and copy GitHub Flavored Markdown. Keeps headings, links, lists, tables and code. Free, no sign-up, and nothing is uploaded.',
    name: 'HTML to Markdown', image: 'html-to-markdown', type: 'app',
  },
  '/html-viewer/': {
    title: 'HTML Viewer: See Your HTML as a Page – OpenWysiwyg',
    description: 'Paste HTML or open a file and see the page at phone, tablet or desktop width. Scripts stay off and nothing is uploaded. Free, no sign-up.',
    name: 'HTML viewer', image: 'html-viewer', type: 'app',
  },
  '/guide/': {
    title: 'OpenWysiwyg Guide: Formats, Shortcuts and Privacy',
    description: 'How OpenWysiwyg handles HTML, Markdown and plain text, which settings to turn on, what is stored in your browser, and how to host it yourself.',
    name: 'Guide', image: 'home', type: 'article',
  },
};

export const mark = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 7 2 12l4.5 5M17.5 7 22 12l-4.5 5"/><path class="mark-caret" d="M12 4.5v15M10 4.5h4M10 19.5h4"/></svg>';

const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

function structuredData(path, page) {
  const url = ORIGIN + path;
  const publisher = { '@type': 'Organization', name: 'hackdict', url: 'https://software.hackdict.com/' };
  const app = {
    '@type': 'WebApplication',
    name: page.name ? `OpenWysiwyg ${page.name}` : 'OpenWysiwyg',
    url,
    description: page.description,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    license: 'https://www.gnu.org/licenses/old-licenses/gpl-2.0.html',
    image: `${ORIGIN}/og/${page.image}.png`,
    publisher,
  };
  if (path === '/') return [{ ...app, sameAs: REPOSITORY }, { '@type': 'WebSite', name: 'OpenWysiwyg', url }];
  const trail = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'OpenWysiwyg', item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: page.name, item: url },
    ],
  };
  return page.type === 'app' ? [app, trail] : [trail];
}

export function head(path) {
  const page = pages[path];
  const url = ORIGIN + path;
  const image = `${ORIGIN}/og/${page.image}.png`;
  const data = JSON.stringify({ '@context': 'https://schema.org', '@graph': structuredData(path, page) }).replaceAll('<', '\\u003c');
  return `<meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escape(page.title)}</title>
    <meta name="description" content="${escape(page.description)}" />
    <link rel="canonical" href="${url}" />
    <meta name="theme-color" content="#ffffff" />
    <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="OpenWysiwyg" />
    <meta property="og:title" content="${escape(page.title)}" />
    <meta property="og:description" content="${escape(page.description)}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@hackdict" />
    <script type="application/ld+json">${data}</script>`;
}

function links(entries, current) {
  return entries
    .map(([path, name]) => `<a href="${path}"${path === current ? ' aria-current="page"' : ''}>${name}</a>`).join('');
}

const named = Object.entries(pages).filter(([, page]) => page.name).map(([path, page]) => [path, page.name]);

/** The converters and the viewer, linked from the editor's settings. */
export const toolLinks = () => links(named.filter(([path]) => pages[path].type === 'app'));

export function header(path) {
  return `<header class="site-header"><a class="brand" href="/">${mark}<span>OpenWysiwyg</span></a><nav aria-label="Tools">${links([['/', 'Editor'], ...named], path)}</nav></header>`;
}

export function footer() {
  return `<footer class="site-footer"><p>OpenWysiwyg is free software under the GPL.</p><nav aria-label="Project"><a href="${REPOSITORY}">Source on GitHub</a><a href="/licenses.html">Licenses</a><a href="/guide/#privacy">Privacy</a></nav></footer>`;
}

export function sitemap(modified) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(pages).map(path => `  <url><loc>${ORIGIN}${path}</loc><lastmod>${modified}</lastmod></url>`).join('\n')}
</urlset>
`;
}

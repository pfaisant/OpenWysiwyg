import { toHTML, fromHTML } from './formats.js';
import fragmentStyle from './document.css?inline';
import './site.css';

const $ = selector => document.querySelector(selector);
const tool = document.body.dataset.tool;
const input = $('#input');
const output = $('#output');
const preview = $('#preview');
const status = $('#status');
const example = input.value;
const idle = status.textContent;
const kinds = {
  'markdown-to-html': { convert: text => toHTML(text, 'markdown'), name: 'document.html', type: 'text/html', label: 'HTML', handoff: () => ({ text: input.value, name: 'document.md' }) },
  'html-to-markdown': { convert: text => fromHTML(text, 'markdown'), name: 'document.md', type: 'text/markdown', label: 'Markdown', handoff: () => ({ text: result, name: 'document.md' }) },
  'html-viewer': { convert: text => text, handoff: () => ({ text: input.value, name: 'document.html' }) },
};
const kind = kinds[tool];
let result = '';
let timer;
let statusTimer;

function say(message) {
  clearTimeout(statusTimer);
  status.textContent = message;
  statusTimer = setTimeout(() => { status.textContent = idle; }, 4000);
}

// The preview frame has an empty sandbox: no scripts, forms, pop-ups or access to this page.
function show(html) {
  const full = /<!doctype\b|<html\b|<head\b|<body\b/i.test(html);
  preview.srcdoc = full ? html : `<!doctype html><meta charset="utf-8"><style>${tool === 'html-viewer' ? 'body{font-family:system-ui,sans-serif}' : fragmentStyle}</style>${html}`;
}

function update() {
  try { result = kind.convert(input.value); }
  catch { say('This text could not be converted.'); return; }
  if (output) output.textContent = result;
  if (preview && !preview.closest('[hidden]')) show(result);
}

input.addEventListener('input', () => {
  clearTimeout(timer);
  // Long documents wait for a pause in typing.
  timer = setTimeout(update, input.value.length > 40_000 ? 250 : 0);
});
// The example gives way to the visitor's text: the first click selects all of it.
input.addEventListener('click', () => { if (input.value === example) input.select(); }, { once: true });

$('#clear').addEventListener('click', () => { input.value = ''; update(); input.focus(); });
$('#open').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { say('Choose a file smaller than 10 MB.'); return; }
  try { input.value = await file.text(); update(); } catch { say('This file could not be opened.'); }
});

$('#copy')?.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(result); say(`${kind.label} copied.`); }
  catch {
    getSelection().selectAllChildren(output);
    say('Selected. Press Ctrl or ⌘ + C to copy.');
  }
});
$('#download')?.addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([result], { type: `${kind.type};charset=utf-8` }));
  Object.assign(document.createElement('a'), { href: url, download: kind.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.querySelectorAll('[data-show]').forEach(button => button.addEventListener('click', () => {
  const visual = button.dataset.show === 'preview';
  output.hidden = visual;
  $('.stage').hidden = !visual;
  document.querySelectorAll('[data-show]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
  if (visual) show(result);
}));

const stage = $('.stage[data-framed]');
if (stage) {
  const names = { 390: 'Phone', 768: 'Tablet', 1280: 'Desktop' };
  let width = innerWidth < 640 ? 390 : 1280;
  // A page wider than the pane is scaled down, so its real layout stays visible.
  const fit = () => {
    const scale = Math.min(1, stage.clientWidth / width);
    Object.assign(preview.style, { width: `${width}px`, height: `${stage.clientHeight / scale}px`, transform: `scale(${scale}) translateX(-50%)` });
    $('#size').textContent = `${names[width]}, ${width} px wide${scale < 1 ? `, shown at ${Math.round(scale * 100)}%` : ''}`;
    document.querySelectorAll('[data-width]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.width) === width)));
  };
  document.querySelectorAll('[data-width]').forEach(button => button.addEventListener('click', () => { width = Number(button.dataset.width); fit(); }));
  new ResizeObserver(fit).observe(stage);
}

$('#edit').addEventListener('click', () => {
  try {
    sessionStorage.setItem('openwysiwyg.handoff', JSON.stringify(kind.handoff()));
    location.href = '/';
  } catch { say('This document is too large to pass on. Download it and open the file in the editor.'); }
});

update();

const $ = (s) => document.querySelector(s);
function el(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const div = (cls, ...kids) => el('div', cls, ...kids),
  row = (...kids) => div('row', ...kids),
  gap = () => div('gap');
const icons = {
  compare: 'M4 6h16l-4-4M20 18H4l4 4M4 6l4 4m12 8-4-4',
  library: 'M4 4v16M9 4v16M14 5l5 15M2 20h9',
  gear: 'M10 2h4l.6 2.5 2 1.2 2.5-.7 2 3.5-1.9 1.9v3.2l1.9 1.9-2 3.5-2.5-.7-2 1.2L14 22h-4l-.6-2.5-2-1.2-2.5.7-2-3.5 1.9-1.9v-3.2L2.9 8.5l2-3.5 2.5.7 2-1.2z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5z M9 12l2 2 4-5',
  doc: 'M14 2H5v20h14V7z M14 2v6h5M8 12h8m-8 4h6',
  plus: 'M5 12h14m-7-7v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  save: 'M6 3h12v18l-6-4-6 4z',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  export: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  split: 'M3 4h18v16H3zM12 4v16',
  inline: 'M3 4h18v16H3zM7 9h10M7 14h7',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
  check: 'M4 12l5 5L20 6',
  edit: 'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  sample: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
  merge: 'M6 21V3m-4 4 4-4 4 4M18 21v-4q0-5-6-5T6 7',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
};
function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', icons[key]);
  svg.append(path);
  return svg;
}
function brand() {
  const img = el('img');
  img.src = 'icons/48.png';
  img.alt = '';
  return div('brand row', img, 'AI Diff');
}
function btn(text, action, key, css = '', title = '') {
  const b = el('button', css, key ? icon(key) : null, text);
  b.type = 'button';
  b.onclick = action;
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  return b;
}
const ib = (key, title, action) => btn('', action, key, 'icon', title);
function input(placeholder = '', value = '', type = 'text') {
  const e = el('input');
  e.type = type;
  e.placeholder = placeholder;
  e.value = value;
  e.ariaLabel = placeholder;
  return e;
}
function select(label, options, value, change) {
  const e = el('select');
  e.ariaLabel = label;
  e.title = label;
  for (const o of options) e.add(Array.isArray(o) ? new Option(o[1], o[0]) : new Option(o, o));
  if (value !== undefined) e.value = value;
  if (change) e.onchange = () => change(e.value);
  return e;
}
function check(label, value, change) {
  const i = input(label, '', 'checkbox');
  i.checked = value;
  i.onchange = () => change(i.checked);
  return el('label', 'check', i, label);
}
const when = (t) => new Date(t).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
const sorted = (docs) => docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
const searchDocs = (docs, q) =>
  docs.filter((d) => d.title.toLowerCase().includes(q.trim().toLowerCase()));
let timer;
function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('show'), 3200);
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard');
  } catch {
    toast('Could not copy. Select the text and copy manually.');
  }
}
window.addEventListener('unhandledrejection', (e) => toast(e.reason?.message || 'Operation failed'));

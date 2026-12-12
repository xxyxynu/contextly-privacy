const app = $('#app'),
  dialog = $('dialog');
const units = [
  ['word', 'Word'],
  ['character', 'Character'],
  ['line', 'Line'],
];
const modes = [
  ['split', 'Side by side'],
  ['inline', 'Inline'],
];
const blank = (content) => ({ content, sourcePlatform: 'Manual', ranges: [] });
let scopeOwner = null,
  editRange = null;
let prefs,
  opts,
  doc,
  incoming,
  A = blank(''),
  B = blank(''),
  result,
  worker,
  route = '',
  filter = false,
  position = -1,
  epoch = 0;
const sample = [
  'Subject: Vehicle delivery quote\n\nHi Alex,\n\nHere is the quote you asked for. Let me know if this works for you.\n\nVehicle price: $18,500\nDeposit: 30%\nDelivery: 15 days\nThe quoted price includes insurance.\n\nBest,\nMaya',
  'Subject: Vehicle delivery quote\n\nHi Alex,\n\nPlease find the requested quote below. I’d be happy to answer any questions.\n\nVehicle price: $18,500\nDeposit: 50%\nDelivery: 20 days\n\nBest,\nMaya',
];
const heading = (title, desc) => div('grow', el('h1', 'cut', title), desc ? div('sub', desc) : null);
const field = (title, control) => el('label', 'field', title, control);
const primary = (label, fn, key) => btn(label, fn, key, 'primary');
const link = (label, fn, key) => btn(label, fn, key, 'ghost');
const close = () => dialog.close();
const actions = (...kids) => div('actions row', ...kids);
function modal(title, ...children) {
  dialog.replaceChildren(row(el('h2', '', title), gap(), ib('close', 'Close', close)), ...children);
  if (!dialog.open) dialog.showModal();
}
function confirmDelete(message, fn) {
  modal(
    'Confirm deletion',
    el('p', '', message),
    actions(
      btn('Cancel', close),
      btn(
        'Delete',
        async () => {
          await fn();
          close();
        },
        'trash',
        'danger',
      ),
    ),
  );
}
function renderNav(active) {
  const nav = (text, hash, key) =>
    btn(text, () => go(hash), key, active === hash ? 'nav active' : 'nav');
  $('#top').replaceChildren(
    brand(),
    nav('Quick Compare', 'quick', 'compare'),
    nav('Library', 'library', 'library'),
    gap(),
    div('row local', icon('shield'), 'Local only'),
    nav('Settings', 'settings', 'gear'),
  );
}
function go(hash) {
  if (location.hash === '#' + hash) load();
  else location.hash = hash;
}
function stop() {
  worker?.terminate();
  worker = null;
}
async function load() {
  const ticket = ++epoch;
  clearScope();
  stop();
  close();
  result = null;
  position = -1;
  filter = false;
  route = location.hash.slice(1) || 'quick';
  prefs = await settings();
  opts = { ...prefs };
  theme(prefs.theme);
  if (ticket !== epoch) return;
  doc = null;
  incoming = null;
  renderNav(
    route.startsWith('doc/') ? 'library' : route === 'settings' || route === 'library' ? route : 'quick',
  );
  app.replaceChildren();
  if (route === 'library') return library();
  if (route === 'settings') return preferences();
  if (route.startsWith('doc/')) {
    try {
      doc = await DB.get(route.slice(4));
    } catch {
      go('library');
      return;
    }
    if (ticket !== epoch) return;
    openDoc();
    return;
  }
  if (route === 'selection' || route.startsWith('inbox-')) {
    const key = route === 'selection' ? 'clip' : route;
    const payload = (await chrome.storage.session.get(key))[key];
    history.replaceState(null, '', '#quick');
    route = 'quick';
    if (payload) {
      await chrome.storage.session.remove(key);
      if (key === 'clip') await chrome.action.setBadgeText({ text: '' });
      if (payload.action === 'pair' || key === 'clip') {
        A = blank(payload.Original || '');
        B = blank(payload.Modified || '');
        return payload.action === 'pair' ? compare() : editor();
      }
      if (payload.action === 'previous') {
        const { original, ...metadata } = payload;
        A = { ...metadata, content: original, ranges: [] };
        B = { ...metadata, ranges: [] };
        return compare();
      }
      A = blank('');
      B = { ...payload, ranges: [] };
      editor();
      if (payload.action === 'save') return saveDialog([B]);
      return chooseBase();
    }
  }
  if (!A || !B || A.id || B.id) {
    A = blank('');
    B = blank('');
  }
  editor();
}
function openDoc() {
  const list = doc.versions;
  if (!list.length) {
    app.replaceChildren(
      row(
        heading(doc.title, 'No versions'),
        btn('Add version', () => addVersion(), 'plus'),
        btn('Library', () => go('library'), 'back'),
      ),
    );
    return;
  }
  B = list.at(-1);
  A = list.at(-2) || B;
  compare();
}
function editor() {
  stop();
  doc = null;
  result = null;
  filter = false;
  renderNav('quick');
  const sides = ['Original Text', 'Modified Text'].map((title, i) => {
    const text = el('textarea');
    text.spellcheck = false;
    text.ariaLabel = title;
    text.placeholder = i ? 'Paste the revised text here…' : 'Paste your original text here…';
    text.value = (i ? B : A).content;
    const count = div('sub');
    function update() {
      count.textContent = text.value.length.toLocaleString('en') + ' characters';
      if (i) B = blank(text.value);
      else {
        A = blank(text.value);
        clearScope();
      }
    }
    // Preserve original line endings when an entire pane is pasted.
    text.onpaste = (e) => {
      if (text.selectionStart !== 0 || text.selectionEnd !== text.value.length) return;
      const raw = e.clipboardData?.getData('text/plain');
      if (!raw || !raw.includes('\r')) return;
      e.preventDefault();
      text.value = raw;
      update();
      if (i) B = blank(raw);
      else A = blank(raw);
    };
    text.oninput = update;
    text.onkeydown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') compare();
    };
    count.textContent = text.value.length.toLocaleString('en') + ' characters';
    return div(
      'panel editor',
      div(
        'panelhead row',
        div('dot ' + (i ? 'green' : 'red')),
        title,
        gap(),
        ib('copy', 'Copy ' + title, () => copy((i ? B : A).content)),
        ib('close', 'Clear ' + title, () => {
          text.value = '';
          update();
          text.focus();
        }),
      ),
      text,
      div(
        'foot row',
        count,
        gap(),
        !i ? link('Protect text', protect, 'lock') : null,
        !i ? scopeButton() : null,
      ),
    );
  });
  const swap = btn(
    '',
    () => {
      clearScope();
      [A, B] = [B, A];
      editor();
    },
    'compare',
    'swap',
    'Swap texts',
  );
  const demo = () => {
    [A, B] = sample.map(blank);
    scopeOwner = A;
    editRange = [A.content.indexOf('Here is'), A.content.indexOf('\n\nVehicle price')];
    editor();
  };
  app.replaceChildren(
    div(
      'title row',
      heading('Quick Compare', 'Catch the changes you never asked for.'),
      link('Try example', demo, 'sample'),
      btn(
        'Clear both',
        () => {
          clearScope();
          A = blank('');
          B = blank('');
          editor();
        },
        'trash',
      ),
    ),
    div('pair', ...sides, swap),
    div(
      'row tools',
      ...options(false),
      gap(),
      btn('Save Version', () => saveDialog([A, B]), 'save'),
      primary(el('span', 'row', 'Compare', el('kbd', '', 'Ctrl ↵')), compare, 'compare'),
    ),
  );
}
function options(live) {
  const set = (key, val) => {
    opts[key] = val;
    if (live) compare();
  };
  return [
    select('Granularity', units, opts.unit, (v) => set('unit', v)),
    check('Ignore whitespace', opts.spaces, (v) => set('spaces', v)),
    check('Ignore line endings', opts.eol, (v) => set('eol', v)),
  ];
}
async function chooseBase() {
  const docs = sorted(await DB.list()).filter((d) => d.ids.length);
  if (!docs.length) {
    toast('Paste an original or save this answer first.');
    return;
  }
  const s = select(
    'Document',
    [
      ['', 'Select a document'],
      ...docs.map((d) => [d.id, d.title + ' · ' + d.ids.length + ' versions · ' + when(d.updatedAt)]),
    ],
    '',
  );
  modal(
    'Compare with previous',
    el(
      'p',
      '',
      'Choose a document to compare its latest version with this answer. You can switch versions afterward.',
    ),
    field('Document', s),
    actions(
      btn('Paste original', close),
      primary(
        'Compare',
        async () => {
          if (!s.value) {
            s.focus();
            return;
          }
          doc = await DB.get(s.value);
          incoming = B;
          A = doc.versions.at(-1);
          close();
          compare();
        },
        'compare',
      ),
    ),
  );
}
async function saveDialog(items, target = doc?.id) {
  const docs = sorted(await DB.list());
  const name = input(
    'Document name',
    items.at(-1).sourceTitle ||
      items.at(-1).content.trim().split(/\r?\n/)[0].slice(0, 64) ||
      'Untitled document',
  );
  const nameField = field('Document name', name);
  const dest = select(
    'Save to',
    [['', 'Create a new document'], ...docs.map((d) => [d.id, d.title + ' (' + d.ids.length + ')'])],
    target || '',
    refresh,
  );
  const choice = select(
    'What to save',
    [
      ['both', 'Both as separate versions'],
      ['a', 'Original only'],
      ['b', 'Modified only'],
    ],
    items[0].content === '' ? 'b' : items[1]?.content === '' ? 'a' : 'both',
  );
  const note = el('textarea', 'short');
  note.placeholder = 'Optional note';
  if (items.length === 1 && items[0].id) note.value = 'Restored from version ' + items[0].versionNumber;
  function refresh() {
    nameField.hidden = !!dest.value;
  }
  refresh();
  const save = primary(
    'Save Version',
    async () => {
      if (!dest.value && !name.value.trim()) {
        name.focus();
        return;
      }
      save.disabled = true;
      const snapshots =
        items.length === 1 || choice.value === 'both' ? items : [items[choice.value === 'a' ? 0 : 1]];
      try {
        const id = await DB.save(
          dest.value,
          name.value,
          snapshots.map((x) => ({ ...x, title: '', note: note.value })),
        );
        close();
        go('doc/' + id);
        toast('Saved to your library');
      } finally {
        save.disabled = false;
      }
    },
    'save',
  );
  modal(
    'Save Version',
    field('Save to', dest),
    nameField,
    items.length > 1
      ? field('What to save', choice)
      : div('preview', items[0].content.slice(0, 400) || 'Empty text'),
    field('Note', note),
    actions(btn('Cancel', close), save),
  );
}
function addVersion() {
  const t = el('textarea', 'large');
  t.spellcheck = false;
  t.placeholder = 'Paste a new version…';
  modal(
    'Add version',
    field('New text', t),
    actions(
      btn('Cancel', close),
      primary('Continue', () => saveDialog([blank(t.value)]), 'arrow'),
    ),
  );
}
function compare() {
  if (scopeOwner !== A && (!A.id || A.id !== scopeOwner?.id)) clearScope();
  stop();
  position = -1;
  result = null;
  const w = (worker = new Worker('worker.js'));
  app.replaceChildren(
    div('empty', 'Comparing locally…'),
    btn('Cancel', () => (doc ? go('library') : editor()), 'back'),
  );
  function fail(msg) {
    stop();
    app.replaceChildren(
      div('empty', msg),
      btn('Go back', () => (doc ? go('library') : editor()), 'back'),
    );
  }
  w.onerror = () => fail('Comparison failed. Try a smaller document.');
  w.onmessage = ({ data }) => {
    if (w !== worker) return;
    if (data.error) return fail(data.error);
    stop();
    result = data;
    workspace();
  };
  w.postMessage({ a: A.content, b: B.content, opts, ranges: A.ranges || [], allowed: editRange });
}
function versionName(v) {
  return v.title === 'Version ' + v.versionNumber ? v.title : 'V' + v.versionNumber + ' · ' + v.title;
}
function versionSelect(i) {
  const v = i ? B : A;
  const list = doc.versions.map((x) => [
    x.id,
    versionName(x) + (doc.finalVersionId === x.id ? ' · Final' : ''),
  ]);
  if (incoming && i) list.push(['', 'Unsaved answer']);
  return select(i ? 'Modified version' : 'Original version', list, v.id, (id) => {
    const item = id ? doc.versions.find((x) => x.id === id) : incoming;
    if (i) B = item;
    else A = item;
    compare();
  });
}
function workspace() {
  const split = opts.mode === 'split';
  const mode = div(
    'segments row',
    ...modes.map(([id, label]) =>
      btn(
        label,
        () => {
          opts.mode = id;
          workspace();
        },
        id,
        id === opts.mode ? 'chosen' : '',
      ),
    ),
  );
  const head = div(
    'row title',
    heading(
      doc?.title || 'Quick Compare',
      doc ? doc.ids.length + ' saved version' + (doc.ids.length === 1 ? '' : 's') : 'Unsaved comparison',
    ),
    !doc ? btn('Edit texts', editor, 'edit') : btn('History', historyDialog, 'history'),
    btn('Export', exportsDialog, 'export'),
    doc && B.id
      ? primary('Add version', addVersion, 'plus')
      : primary('Save Version', () => saveDialog(doc ? [B] : [A, B]), 'save'),
  );
  const stat = (n, name, cls) => div('stat ' + cls, el('b', '', String(n)), name);
  const summary = div(
    'summary row',
    stat(result.added, 'Added words', 'plus'),
    stat(result.removed, 'Removed words', 'minus'),
    stat(result.plus, 'Added lines', 'plus'),
    stat(result.minus, 'Removed lines', 'minus'),
    stat(result.sections, 'Changed sections', ''),
    gap(),
    mode,
  );
  const tools = div(
    'row tools controls',
    ...options(true),
    check('Changes only', filter, (v) => {
      filter = v;
      position = -1;
      workspace();
    }),
    gap(),
  );
  if (result.sections)
    tools.append(
      ib('up', 'Previous change', () => jump(-1)),
      div('sub', '– / ' + result.sections),
      ib('down', 'Next change', () => jump(1)),
    );
  else if (result.audit.rows.length || result.warnings.length)
    tools.append(div('sub', 'No visible changes with these filters'));
  else tools.append(div('row plus', icon('check'), 'No changes detected'));
  const panel = div('panel viewer');
  const side = (i) =>
    row(
      div('dot ' + (i ? 'green' : 'red')),
      i ? 'Modified' : 'Original',
      doc ? versionSelect(i) : null,
      gap(),
      ib('copy', i ? 'Copy Modified' : 'Copy Original', () => copy((i ? B : A).content)),
    );
  const scroll = div('scroll ' + (split ? 'split' : 'inline'));
  scroll.tabIndex = 0;
  panel.append(div('columns', side(false), side(true)), scroll);
  const bottom = div(
    'row tools',
    link('Protect text' + (A.ranges?.length ? ' (' + A.ranges.length + ')' : ''), protect, 'lock'),
    result.sections ? btn('Review & merge', review, 'merge') : null,
    gap(),
    doc && B.id
      ? btn(
          doc.finalVersionId === B.id ? 'Final version ✓' : 'Mark as Final',
          () => modify(B, 'final'),
          'check',
        )
      : null,
    btn('Copy Original', () => copy(A.content), 'copy'),
    primary('Copy Modified', () => copy(B.content), 'copy'),
  );
  app.replaceChildren(head, summary, tools, auditBar());
  if (result.warnings.length)
    app.append(
      div(
        'notice',
        'Protected text changed or may have moved — ' +
          result.warnings.map((x) => x.slice(0, 60)).join(' · '),
      ),
    );
  if (result.coarse || result.audit.coarse)
    app.append(
      div('notice', 'Large difference. Some edits and counts are grouped into a single replacement.'),
    );
  app.append(panel, bottom);
  renderDiff(scroll, split);
  if (position >= 0) focusChange();
}
function mark(value, tag, id) {
  const m = el(tag, 'edit', value);
  m.dataset.change = id;
  if (/^\s+$/u.test(value)) {
    m.classList.add('whitespace');
    m.dataset.symbol = /[\r\n]/.test(value) ? '↵' : value.includes('\t') ? '⇥' : '·';
  }
  return m;
}
function renderDiff(scroll, split) {
  const frag = document.createDocumentFragment();
  let numA = 1,
    numB = 1,
    parts = [];
  const lineCount = (t) => (t.match(/\r\n?|\n/g) || []).length;
  function flush() {
    if (!parts.length) return;
    const changed = parts.some((x) => x.change);
    const atA = numA,
      atB = numB;
    for (const p of parts) {
      numA += lineCount(p.a);
      numB += lineCount(p.b);
    }
    if (filter && !changed) {
      parts = [];
      return;
    }
    const line = div('diffrow' + (changed ? ' changed' : ''));
    for (const side of split ? ['a', 'b'] : ['both']) {
      const cell = div('text');
      let colored = false;
      for (const p of parts) {
        if (!p.change) {
          cell.append(side === 'a' ? p.a : p.b);
          continue;
        }
        if (side !== 'b' && p.a) {
          cell.append(mark(p.a, 'del', p.id));
          colored = true;
        }
        if (side !== 'a' && p.b) {
          cell.append(mark(p.b, 'ins', p.id));
          colored = true;
        }
      }
      const index = side === 'a' ? atA : atB;
      const label =
        side === 'both'
          ? changed
            ? '±'
            : index
          : colored
            ? side === 'a'
              ? '−'
              : '+'
            : cell.textContent
              ? index
              : '';
      line.append(div('cell ' + (colored ? side : ''), div('num', String(label)), cell));
    }
    frag.append(line);
    parts = [];
  }
  for (const s of result.spans) {
    if (s.change) {
      if (s.a || s.b) parts.push(s);
      if ((!s.a || /[\r\n]$/.test(s.a)) && (!s.b || /[\r\n]$/.test(s.b))) flush();
    } else {
      const lines = (t) => t.match(/[^\r\n]*(?:\r\n?|\n)|[^\r\n]+$/g) || [];
      const left = lines(s.a),
        right = lines(s.b);
      for (let k = 0; k < Math.max(left.length, right.length); k++) {
        const a = left[k] || '',
          b = right[k] || '';
        parts.push({ a, b });
        if (/[\r\n]$/.test(a) || /[\r\n]$/.test(b)) flush();
      }
    }
  }
  flush();
  if (!frag.childElementCount)
    frag.append(div('empty', result.sections ? 'Empty text' : 'No changes detected'));
  scroll.replaceChildren(frag);
}
function jump(dir) {
  position =
    position < 0
      ? dir === 1
        ? 0
        : result.sections - 1
      : (position + dir + result.sections) % result.sections;
  focusChange();
}
function focusChange() {
  document.querySelectorAll('.focus').forEach((x) => x.classList.remove('focus'));
  const targets = document.querySelectorAll('[data-change="' + position + '"]');
  for (const x of targets) x.classList.add('focus');
  targets[0]?.scrollIntoView({ block: 'center' });
  $('.controls .sub').textContent = position + 1 + ' / ' + result.sections;
}
function protect() {
  const text = el('textarea', 'large');
  text.readOnly = true;
  text.value = A.content;
  text.ariaLabel = 'Original text';
  const ranges = [...(A.ranges || [])],
    list = div('ranges');
  const render = () =>
    list.replaceChildren(
      ...ranges.map(([start, end], i) =>
        row(
          div('cut grow', A.content.slice(start, end)),
          ib('close', 'Remove protection', () => {
            ranges.splice(i, 1);
            render();
          }),
        ),
      ),
    );
  // Textareas expose LF-normalized offsets even for snapshots containing CRLF.
  function offset(n) {
    let raw = 0;
    for (let i = 0; i < n; i++, raw++) if (A.content.startsWith('\r\n', raw)) raw++;
    return raw;
  }
  const add = btn(
    'Protect selection',
    () => {
      const start = offset(text.selectionStart),
        end = offset(text.selectionEnd);
      if (start === end) {
        text.focus();
        return;
      }
      if (!ranges.some((x) => x[0] === start && x[1] === end)) ranges.push([start, end]);
      render();
    },
    'plus',
  );
  render();
  modal(
    'Protect text',
    el(
      'p',
      '',
      'Highlight text in the original, then protect the selection. Alerts check exact text and possible moves.',
    ),
    text,
    add,
    list,
    actions(
      btn('Cancel', close),
      primary(
        'Apply',
        async () => {
          if (A.id) await DB.change(doc.id, A.id, 'protect', ranges);
          A.ranges = ranges;
          close();
          if (result) compare();
          else toast('Protection updated');
        },
        'lock',
      ),
    ),
  );
}
function review(startId = 0, rejectIds = []) {
  const edits = result.spans.filter((x) => x.change),
    rejected = new Set(rejectIds);
  let i = typeof startId === 'number' ? startId : 0;
  const switcher = div('row'),
    preview = el('textarea', 'large');
  preview.readOnly = true;
  preview.ariaLabel = 'Merged text';
  const detail = div('review');
  const update = () => {
    const item = edits[i],
      isOld = rejected.has(item.id);
    const choose = (reject) => {
      if (reject) rejected.add(item.id);
      else rejected.delete(item.id);
      update();
    };
    switcher.replaceChildren(
      ib('up', 'Previous', () => {
        i = (i + edits.length - 1) % edits.length;
        update();
      }),
      'Change ' + (i + 1) + ' of ' + edits.length,
      ib('down', 'Next', () => {
        i = (i + 1) % edits.length;
        update();
      }),
      gap(),
      btn('Reject Change', () => choose(true), null, isOld ? 'selected' : ''),
      btn('Accept Change', () => choose(false), null, isOld ? '' : 'selected'),
    );
    detail.replaceChildren(el('del', '', item.a || '∅'), el('ins', '', item.b || '∅'));
    preview.value = Engine.merge(result.spans, rejected);
  };
  update();
  modal(
    'Review & merge',
    el(
      'p',
      '',
      rejectIds.length
        ? 'Flagged sections start rejected. Check each decision before saving.'
        : 'All changes start accepted. Ignored formatting follows the modified text.',
    ),
    switcher,
    detail,
    field('Merged text', preview),
    actions(
      btn('Copy', () => copy(Engine.merge(result.spans, rejected)), 'copy'),
      primary(
        'Save as new version',
        () => saveDialog([{ ...blank(Engine.merge(result.spans, rejected)), sourcePlatform: 'Merge' }]),
        'save',
      ),
    ),
  );
}
async function modify(v, op, values, reopen = false) {
  await DB.change(doc.id, v.id, op, values);
  doc = await DB.get(doc.id);
  const refresh = (x) => (x.id ? doc.versions.find((y) => y.id === x.id) : x);
  A = refresh(A) || doc.versions.at(-2) || doc.versions.at(-1);
  B = refresh(B) || doc.versions.at(-1);
  close();
  if (!doc.ids.length) {
    A = blank('');
    B = blank('');
    go('library');
    return;
  }
  if (op === 'delete') compare();
  else workspace();
  if (reopen) historyDialog();
}
function editVersion(v) {
  const t = input('Version name', v.title),
    note = el('textarea', 'short');
  note.value = v.note;
  modal(
    'Edit version',
    field('Version name', t),
    field('Note', note),
    actions(
      btn('Back', historyDialog),
      primary(
        'Save changes',
        () => {
          if (!t.value.trim()) {
            t.focus();
            return;
          }
          modify(v, 'edit', { title: t.value.trim(), note: note.value }, true);
        },
        'check',
      ),
    ),
  );
}
function historyDialog() {
  const list = div('history timeline');
  for (const v of [...doc.versions].reverse()) {
    const final = doc.finalVersionId === v.id;
    const view = () => {
      const t = el('textarea', 'large');
      t.readOnly = true;
      t.value = v.content;
      t.ariaLabel = 'Full snapshot';
      modal(
        versionName(v),
        div('sub', when(v.createdAt) + ' · ' + v.sourcePlatform),
        t,
        el('p', 'sub', 'Restore creates a new snapshot and keeps all previous versions.'),
        actions(
          btn('Back', historyDialog),
          btn('Copy', () => copy(v.content), 'copy'),
          primary('Restore as new version', () => saveDialog([v]), 'history'),
        ),
      );
    };
    list.append(
      div(
        'record' + (final ? ' is-final' : ''),
        row(
          el('strong', 'grow cut', versionName(v)),
          v.id === doc.ids.at(-1) ? div('latest', 'Latest') : null,
          final ? div('badge', 'Final') : null,
          ib('edit', 'Edit version', () => editVersion(v)),
          ib('trash', 'Delete version', () =>
            confirmDelete('Permanently delete ' + versionName(v) + '?', () => modify(v, 'delete')),
          ),
        ),
        div('sub', when(v.createdAt) + ' · ' + v.sourcePlatform),
        v.sourceUrl ? div('sub break', v.sourceTitle + ' · ' + v.sourceUrl) : null,
        v.note ? el('p', 'break', v.note) : null,
        deltaLabel(v),
        div('preview', v.content.slice(0, 180) || 'Empty text'),
        div(
          'row wrap',
          btn('View', view),
          btn('Original', () => {
            A = v;
            close();
            compare();
          }),
          btn('Modified', () => {
            B = v;
            close();
            compare();
          }),
          btn(final ? 'Unmark final' : 'Mark as Final', () => modify(v, 'final', null, true)),
          ib('copy', 'Copy version', () => copy(v.content)),
        ),
      ),
    );
  }
  modal(
    'Version history',
    div('sub', 'Newest first. Use the two version selectors to compare any pair.'),
    list,
    actions(btn('Done', close)),
  );
}
async function library() {
  const docs = await DB.list(),
    list = div('panel list library'),
    q = input('Search documents', '', 'search');
  const order = select(
    'Sort by',
    [
      ['recent', 'Last updated'],
      ['name', 'Document name'],
      ['count', 'Most versions'],
    ],
    'recent',
    render,
  );
  async function rename(d) {
    const t = input('Document name', d.title);
    modal(
      'Rename document',
      field('Document name', t),
      actions(
        btn('Cancel', close),
        primary('Save', async () => {
          if (!t.value.trim()) return;
          await DB.change(d.id, null, 'rename', t.value.trim());
          close();
          library();
        }),
      ),
    );
  }
  function render() {
    const filtered = searchDocs(docs, q.value);
    if (order.value === 'recent') sorted(filtered);
    else
      filtered.sort((a, b) =>
        order.value === 'count' ? b.ids.length - a.ids.length : a.title.localeCompare(b.title),
      );
    list.replaceChildren(
      ...filtered.map((d) =>
        div(
          'record row',
          btn(
            div(
              'grow',
              el('strong', 'cut', d.title),
              div(
                'sub',
                (d.latest?.sourcePlatform || 'Local') +
                  ' · ' +
                  d.ids.length +
                  ' versions · ' +
                  when(d.updatedAt),
              ),
            ),
            () => go('doc/' + d.id),
            'doc',
            'item grow',
          ),
          d.finalVersionId
            ? btn(
                'Copy final',
                async () =>
                  copy((await DB.get(d.id)).versions.find((x) => x.id === d.finalVersionId).content),
                'check',
                'badge',
              )
            : null,
          ib('edit', 'Rename document', () => rename(d)),
          ib('trash', 'Delete document', () =>
            confirmDelete('Delete “' + d.title + '” and all its versions?', async () => {
              await DB.remove(d.id);
              library();
            }),
          ),
        ),
      ),
    );
    if (!filtered.length)
      list.append(
        div(
          'empty',
          docs.length
            ? 'No matching documents'
            : 'Save a version from Quick Compare or an AI answer to get started.',
        ),
      );
  }
  q.oninput = render;
  render();
  app.replaceChildren(
    div(
      'title row',
      heading('Library', docs.length + ' documents on this device'),
      primary('Quick Compare', () => go('quick'), 'plus'),
    ),
    div('tools row', q, gap(), order),
    list,
  );
}
function download(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
  const a = el('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function report() {
  const out = document.implementation.createHTMLDocument('AI Diff report');
  const meta = el('meta');
  meta.setAttribute('charset', 'utf-8');
  out.head.prepend(meta);
  out.head.append(
    el(
      'style',
      '',
      'body{font:16px/1.65 system-ui;max-width:980px;margin:4em auto;padding:0 2em;overflow-wrap:anywhere}pre{white-space:pre-wrap}ins{background:#cdffe0}del{background:#ffdbdb}',
    ),
  );
  out.body.append(
    el('h1', '', doc?.title || 'Quick Compare'),
    el(
      'p',
      '',
      result.added +
        ' added words · ' +
        result.removed +
        ' removed words · ' +
        result.plus +
        ' added lines · ' +
        result.minus +
        ' removed lines · ' +
        result.sections +
        ' changed sections',
    ),
    el(
      'p',
      '',
      opts.unit +
        ' comparison' +
        (opts.spaces ? ' · Ignoring whitespace' : '') +
        (opts.eol ? ' · Ignoring line endings' : '') +
        (result.coarse ? ' · Large edits grouped' : ''),
    ),
  );
  const label = editRange
    ? 'Edit scope · original characters ' + (editRange[0] + 1) + '–' + editRange[1]
    : 'Entire original';
  out.body.append(
    el('h2', '', 'Review checks'),
    el('p', '', label + (opts.smart ? ' · Smart protection on' : ' · Smart protection off')),
  );
  if (result.audit.coarse) out.body.append(el('p', '', 'Large changes grouped. Review the original.'));
  for (const warning of result.warnings)
    out.body.append(el('p', '', 'Protected text changed or moved · ' + warning));
  for (const item of result.audit.rows)
    out.body.append(el('p', '', item.kind + ' · ' + (item.old || '∅') + ' → ' + (item.next || '∅')));
  const pre = el('pre');
  for (const x of result.spans) {
    if (x.change) {
      if (x.a) pre.append(el('del', '', x.a));
      if (x.b) pre.append(el('ins', '', x.b));
    } else pre.append(x.b);
  }
  out.body.append(pre);
  return '<!doctype html>' + out.documentElement.outerHTML;
}
function exportsDialog() {
  const side = select(
    'Text',
    [
      ['b', 'Modified'],
      ['a', 'Original'],
    ],
    'b',
  );
  const format = select(
    'File type',
    [
      ['txt', 'Plain text (.txt)'],
      ['md', 'Markdown (.md)'],
      ['html', 'Inline diff report (.html)'],
    ],
    'txt',
    (v) => (side.disabled = v === 'html'),
  );
  modal(
    'Export comparison',
    field('File type', format),
    field('Text', side),
    actions(
      btn('Cancel', close),
      primary(
        'Export',
        () => {
          const ext = format.value;
          download(
            'ai-diff-' +
              (ext === 'html' ? 'report' : side.value === 'a' ? 'original' : 'modified') +
              '.' +
              ext,
            ext === 'html' ? report() : (side.value === 'a' ? A : B).content,
            ext === 'html' ? 'text/html' : ext === 'md' ? 'text/markdown' : 'text/plain',
          );
          close();
        },
        'export',
      ),
    ),
  );
}
function preferences() {
  async function set(key, value) {
    prefs[key] = value;
    theme(prefs.theme);
    await chrome.storage.local.set({ settings: prefs });
  }
  const setting = (label, control) => row(label, gap(), control);
  const block = (title, ...kids) => div('panel block', el('h2', '', title), ...kids);
  const file = input('Choose backup', '', 'file');
  file.accept = '.json';
  file.hidden = true;
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      const data = JSON.parse(await file.files[0].text());
      modal(
        'Import backup',
        el(
          'p',
          '',
          'Documents will be added as separate copies. Existing documents will remain unchanged.',
        ),
        actions(
          btn('Cancel', close),
          primary('Import', async () => {
            close();
            try {
              await DB.restore(data);
              go('library');
              toast('Backup imported');
            } catch {
              toast('Import failed. Check your backup file.');
            }
          }),
        ),
      );
    } catch {
      toast('Invalid JSON file.');
    } finally {
      file.value = '';
    }
  };
  const clear = () =>
    confirmDelete(
      'Delete all documents, saved versions, pending selections and preferences on this device?',
      async () => {
        await DB.clear();
        await chrome.storage.local.clear();
        await chrome.storage.session.clear();
        await chrome.action.setBadgeText({ text: '' });
        A = blank('');
        B = blank('');
        channel.postMessage('clear');
        load();
        toast('Local data cleared');
      },
    );
  app.replaceChildren(
    div(
      'settings',
      heading('Settings', 'Preferences are saved on this device.'),
      block(
        'Appearance',
        setting(
          'Theme',
          select(
            'Theme',
            [
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ],
            prefs.theme,
            (v) => set('theme', v),
          ),
        ),
      ),
      block(
        'Comparison defaults',
        setting(
          'View',
          select('Default view', modes, prefs.mode, (v) => set('mode', v)),
        ),
        setting(
          'Granularity',
          select('Granularity', units, prefs.unit, (v) => set('unit', v)),
        ),
        check(
          'Smart protection · flag amounts, dates, numbers, durations, emails and links',
          prefs.smart,
          (v) => set('smart', v),
        ),
        check('Ignore whitespace', prefs.spaces, (v) => set('spaces', v)),
        check('Ignore line endings', prefs.eol, (v) => set('eol', v)),
      ),
      block(
        'AI platforms',
        div('sub', 'Show Save Version and Compare on assistant responses.'),
        ...defaults.platforms.map((name) =>
          check(name, prefs.platforms.includes(name), (v) =>
            set('platforms', v ? [...prefs.platforms, name] : prefs.platforms.filter((x) => x !== name)),
          ),
        ),
      ),
      block(
        'Local data',
        el(
          'p',
          'sub',
          'Backups contain your documents, text, notes, source links and protection ranges in unencrypted JSON.',
        ),
        div(
          'row wrap',
          btn(
            'Export JSON',
            async () =>
              download('ai-diff-backup.json', JSON.stringify(await DB.backup()), 'application/json'),
            'export',
          ),
          file,
          btn('Import JSON', () => file.click(), 'plus'),
          gap(),
          btn('Clear all local data', clear, 'trash', 'danger'),
        ),
      ),
    ),
  );
}
const channel = new BroadcastChannel('aidiff-clear');
channel.onmessage = () => location.reload();
window.addEventListener('hashchange', load);
window.addEventListener('keydown', (e) => {
  if (!dialog.open && result?.sections && e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    jump(e.key === 'ArrowUp' ? -1 : 1);
  }
});
load();

function deltaLabel(v) {
  const index = doc.ids.indexOf(v.id);
  if (index < 1) return div('sub', 'First available version');
  const prev = doc.versions[index - 1];
  const delta = v.content.length - prev.content.length;
  return div(
    'row sub',
    (delta > 0 ? '+' : '') + delta + ' characters',
    gap(),
    link(
      'Compare with V' + prev.versionNumber,
      () => {
        A = prev;
        B = v;
        close();
        compare();
      },
      'compare',
    ),
  );
}
function clearScope() {
  editRange = null;
  scopeOwner = null;
  for (const button of document.querySelectorAll('.scopeButton'))
    button.lastChild.textContent = 'Set edit scope';
}
function scopeButton() {
  return btn(editRange ? 'Edit scope set' : 'Set edit scope', scopeDialog, 'edit', 'ghost scopeButton');
}
function scopeDialog() {
  if (!A.content.length) {
    toast('Enter original text first.');
    return;
  }
  const t = el('textarea', 'large');
  t.value = A.content;
  t.readOnly = true;
  t.ariaLabel = 'Allowed section of original';
  const normalized = (n) => A.content.slice(0, n).replace(/\r\n/g, '\n').length;
  const raw = (n) => {
    let i = 0;
    for (let k = 0; k < n; k++, i++) if (A.content.startsWith('\r\n', i)) i++;
    return i;
  };
  const ui = div('sub');
  const apply = primary(
    'Set scope',
    () => {
      if (t.selectionStart === t.selectionEnd) {
        t.focus();
        return;
      }
      scopeOwner = A;
      editRange = [raw(t.selectionStart), raw(t.selectionEnd)];
      done();
    },
    'check',
  );
  function done() {
    close();
    if (result) compare();
    else editor();
  }
  function sync() {
    const size = t.selectionEnd - t.selectionStart;
    ui.textContent = size ? size + ' characters selected' : 'Select the part that may change.';
    apply.disabled = !size;
  }
  t.onselect = sync;
  t.onkeyup = sync;
  t.onmouseup = sync;
  t.onselectionchange = sync;
  modal(
    'Edit scope',
    el(
      'p',
      '',
      'Select the only part the AI may change. Edits elsewhere will be flagged, including formatting. The scope lasts for this comparison.',
    ),
    t,
    ui,
    actions(
      editRange
        ? btn('Clear scope', () => {
            clearScope();
            done();
          })
        : null,
      gap(),
      btn('Cancel', close),
      apply,
    ),
  );
  t.focus();
  let selected = editRange?.map(normalized);
  if (!selected) {
    const source = $('.editor textarea');
    if (source && source.selectionStart !== source.selectionEnd)
      selected = [source.selectionStart, source.selectionEnd];
  }
  t.setSelectionRange(...(selected || [0, 0]));
  sync();
}
function auditBar() {
  const rows = result.audit.rows;
  const bar = div('row auditBar', div('row auditLabel', icon('shield'), 'Review checks'));
  for (const [type, name] of [
    ['detail', 'Key details'],
    ['scope', 'Outside scope'],
    ['deleted', 'Deleted text'],
  ]) {
    if ((type === 'scope' && !editRange) || (type === 'detail' && !opts.smart)) continue;
    const count = rows.filter((x) => x.type === type).length;
    const b = btn(
      el('span', 'row', name, el('b', '', String(count))),
      () => showFindings(type),
      null,
      'finding ' + (count ? 'hasEdits' : 'clear'),
    );
    b.disabled = !count;
    bar.append(b);
  }
  if (!opts.smart) bar.append(div('sub', 'Smart protection off'));
  bar.append(gap(), scopeButton());
  if (rows.length) bar.append(btn('Review flags', () => showFindings('all'), 'arrow', 'inspect'));
  return bar;
}
function showFindings(type) {
  let rows = result.audit.rows.filter((x) => type === 'all' || type === x.type);
  if (type === 'all') {
    const unique = [],
      byId = new Map();
    for (const r of rows) {
      const previous = byId.get(r.id);
      if (r.type === 'scope' && previous && r.ids.every((i) => previous.ids.includes(i))) {
        previous.kind += ' · Outside scope';
        byId.delete(r.id);
      } else {
        const item = { ...r };
        unique.push(item);
        if (r.id !== null) byId.set(r.id, item);
      }
    }
    rows = unique;
  }
  const list = div('findings');
  const grouped = rows.filter((x) => x.id !== null);
  const ids = [...new Set(grouped.flatMap((x) => x.ids))].sort((a, b) => a - b);
  let page = 0;
  const footer = row();
  function paint() {
    list.replaceChildren();
    for (const r of rows.slice(page * 40, page * 40 + 40)) {
      const jump = btn(
        'Locate',
        () => {
          close();
          position = r.id;
          focusChange();
        },
        'arrow',
        'ghost',
      );
      jump.disabled = r.id === null;
      if (jump.disabled) jump.textContent = 'No visible match';
      const preview = (value, tag) =>
        value
          ? el(
              tag,
              '',
              (value.trim()
                ? value.slice(0, 300)
                : value
                    .replace(/\r\n?|\n/g, '↵')
                    .replace(/\t/g, '⇥')
                    .replace(/ /g, '·')
                    .slice(0, 300)) + (value.length > 300 ? '…' : ''),
            )
          : el('span', 'sub', '∅');
      const block = div(
        'findingRow',
        row(
          el('strong', '', r.kind),
          div('sub', r.id === null ? '' : 'Change ' + (r.id + 1)),
          gap(),
          jump,
        ),
        div('values', preview(r.old, 'del'), icon('arrow'), preview(r.next, 'ins')),
      );
      list.append(block);
    }
    list.scrollTop = 0;
    footer.replaceChildren();
    if (rows.length > 40)
      footer.append(
        page
          ? btn('Previous page', () => {
              page--;
              paint();
            })
          : null,
        page + 1 + ' / ' + Math.ceil(rows.length / 40),
        (page + 1) * 40 < rows.length
          ? btn('Next page', () => {
              page++;
              paint();
            })
          : null,
      );
  }
  paint();
  const reason =
    type === 'scope'
      ? 'Edits outside the selected original text, including formatting.'
      : type === 'deleted'
        ? 'Text removed without a direct replacement. It may have moved elsewhere.'
        : 'Pattern matches are local checks. A single edit may trigger multiple flags.';
  modal(
    { all: 'Review flags', detail: 'Key details', scope: 'Outside scope', deleted: 'Deleted text' }[
      type
    ],
    div('sub', reason + ' Rejection applies to the entire highlighted change.'),
    list,
    footer,
    actions(
      btn('Done', close),
      ids.length ? btn('Review changes', () => review(ids[0]), 'merge') : null,
      ids.length
        ? primary('Reject flagged (' + ids.length + ')', () => review(ids[0], ids), 'shield')
        : null,
    ),
  );
}

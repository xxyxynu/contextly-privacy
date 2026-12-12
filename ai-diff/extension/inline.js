// Runs in the isolated world of the content script. Only explicit clicks call this renderer.
globalThis.aiInline = function (host, original, modified, smart, transfer) {
  const result = Engine.compare(original, modified, { unit: 'word' });
  const flags = Audit.audit(original, modified, result, { smart }).rows;
  const rejected = new Set();
  const changes = result.spans.filter((x) => x.change);
  let current = 0;
  const node = (tag, cls, ...children) => {
    const e = document.createElement(tag);
    e.className = cls;
    e.append(...children);
    return e;
  };
  const status = node('span', 'status');
  status.setAttribute('role', 'status');
  function button(label, fn, cls = '') {
    const b = node('button', cls, label);
    b.type = 'button';
    b.onclick = async (event) => {
      if (!event.isTrusted) return;
      event.preventDefault();
      event.stopPropagation();
      try {
        await fn();
      } catch {
        status.textContent = 'Action failed. Try Quick Compare.';
      }
    };
    return b;
  }
  const css = node(
    'style',
    '',
    `
    .review{color-scheme:light dark; background:light-dark(#fff,#1e202a);color:light-dark(#212236,#edf0fb);font:13px/1.6 system-ui;padding:13px 15px;border:1px solid light-dark(#dedfea,#514e63);border-radius:12px;margin:8px 0;box-shadow:0 4px 10px #24214a08}
    .review .row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .review .space{flex:1}
    .review button{opacity:1;padding:3px 8px;font:500 12px/20px system-ui;background:light-dark(#f3f3fa,#303342)}
    .review .on{color:white;background:#6046df}
    .review .flags{color:light-dark(#865207,#ffdc94);margin:6px 0;overflow-wrap:anywhere}
    .review .body{white-space:pre-wrap;overflow-wrap:anywhere;max-height:230px;overflow:auto;border-block:1px solid #9292a535;margin:9px 0;padding:10px 4px;font-size:14px}
    .review .body button{display:inline;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;padding:0 1px;border-radius:3px;font:inherit;background:transparent;text-align:start}
    .review .active{outline:2px solid #9177ef;outline-offset:1px}
    .review del{background:light-dark(#ffd4da,#72293b);text-decoration:line-through}
    .review del+ins{margin-left:4px}.review ins{background:light-dark(#bdeed2,#14523c);text-decoration:underline}
    .review .kept ins{opacity:.52;text-decoration:line-through}
    .review .kept del{text-decoration:none}
    .review .row+.row{margin-top:9px}
    .review .status{display:block;font-size:12px}
    .review .preview{box-sizing:border-box;display:block;width:100%;min-height:82px;margin:8px 0;padding:8px;border:1px solid #8887;border-radius:6px;background:transparent;color:inherit;font:13px/1.5 system-ui}
    .review .preview[hidden]{display:none}
  `,
  );
  const body = node('div', 'body');
  const detail = flags.filter((x) => x.type === 'detail');
  const alerts = node(
    'div',
    'flags',
    detail
      .slice(0, 4)
      .map((x) => x.kind + '  ' + (x.old || '∅') + ' → ' + (x.next || '∅'))
      .join('   ·   '),
  );
  if (detail.length > 4) alerts.append('  +' + (detail.length - 4) + ' more');
  if (result.coarse) alerts.append('  Large edits grouped.');
  const preview = node('textarea', 'preview');
  preview.readOnly = true;
  preview.hidden = true;
  preview.setAttribute('aria-label', 'Merged preview');
  const merged = () => Engine.merge(result.spans, rejected);
  const actions = node('div', 'row'),
    marks = [];
  function update(move = false) {
    for (let i = 0; i < marks.length; i++) {
      marks[i].classList.toggle('active', i === current);
      marks[i].classList.toggle('kept', rejected.has(i));
    }
    if (!changes.length) return;
    const seek = (dir) => {
      current = (current + dir + changes.length) % changes.length;
      update(true);
    };
    const decide = (reject) => {
      if (reject) rejected.add(current);
      else rejected.delete(current);
      update();
    };
    const keep = rejected.has(current);
    actions.replaceChildren(
      button('Previous', () => seek(-1)),
      'Change ' + (current + 1) + ' / ' + changes.length,
      button('Next', () => seek(1)),
      node('div', 'space'),
      button('Reject', () => decide(true), keep ? 'on' : ''),
      button('Accept', () => decide(false), keep ? '' : 'on'),
    );
    status.textContent = rejected.size + ' rejected · Nothing saved';
    if (!preview.hidden) preview.value = merged();
    if (move) {
      const mark = marks[current].getBoundingClientRect(),
        rect = body.getBoundingClientRect();
      body.scrollTop += mark.top - rect.top - rect.height / 2 + mark.height / 2;
    }
  }
  for (const span of result.spans) {
    if (!span.change) {
      body.append(span.b);
      continue;
    }
    const trigger = button('', () => {
      current = span.id;
      update();
    });
    trigger.setAttribute('aria-label', 'Review change ' + (span.id + 1));
    if (span.a) trigger.append(node('del', '', span.a));
    if (span.b) trigger.append(node('ins', '', span.b));
    marks.push(trigger);
    body.append(trigger);
  }
  const send = async (action, content) => {
    const res = await transfer(action, content, original);
    status.textContent = res?.ok ? 'Opened AI Diff' : 'Could not open. Try Quick Compare.';
  };
  const open = button('Full comparison', () => send('previous', modified));
  open.title = 'Open the two unedited answers in AI Diff';
  const save = button('Save merge', () => send('merged', merged()));
  save.title = 'Confirm a destination in AI Diff';
  const copy = button('Copy merge', async () => {
    await navigator.clipboard.writeText(merged());
    status.textContent = 'Merged text copied';
  });
  const show = button('Preview', () => {
    preview.hidden = !preview.hidden;
    preview.value = merged();
    show.textContent = preview.hidden ? 'Preview' : 'Hide preview';
  });
  host.replaceChildren(
    css,
    node(
      'div',
      'review',
      node(
        'div',
        'row',
        node('strong', '', 'AI Diff'),
        '· Previous answer',
        node('div', 'space'),
        changes.length
          ? changes.length + (changes.length === 1 ? ' change' : ' changes')
          : 'No changes detected',
        button('Close', () => host.replaceChildren()),
      ),
      alerts,
      body,
      actions,
      node('div', 'row', open, node('div', 'space'), show, copy, save),
      preview,
      status,
    ),
  );
  update(true);
};

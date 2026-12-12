const { test } = require('node:test');
const assert = require('node:assert/strict');
const { compare, merge, warnings } = require('../engine.js');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
function check(a, b, opts) {
  const r = compare(a, b, opts);
  assert.equal(merge(r.spans, new Set()), b);
  assert.equal(r.spans.map((x) => x.a).join(''), a);
  if (!opts?.spaces && !opts?.eol) assert.equal(merge(r.spans, new Set(r.spans.map((x) => x.id))), a);
  assert.deepEqual(
    r.spans.filter((x) => x.change).map((x) => x.id),
    Array.from({ length: r.sections }, (_, i) => i),
  );
  return r;
}
test('identical, empty, insert, remove, replace', () => {
  for (const t of ['', 'Text', '🥝\n\n']) assert.equal(check(t, t).sections, 0);
  for (const [a, b, n, m] of [
    ['', 'Hi!', 1, 0],
    ['One two', '', 0, 2],
    ['Red apple', 'Red ripe apple', 1, 0],
    ['One two', 'One', 0, 1],
    ['Old', 'New', 1, 1],
  ]) {
    const r = check(a, b);
    assert.deepEqual([r.added, r.removed], [n, m]);
  }
});
test('paragraph insertion, removal, consistent word and line counts', () => {
  for (const unit of ['word', 'line', 'character']) {
    let r = check('One\nEnd', 'One\nNew paragraph\nEnd', { unit });
    assert.deepEqual([r.added, r.removed, r.plus, r.minus], [2, 0, 1, 0]);
    r = check('One\nNew paragraph\nEnd', 'One\nEnd', { unit });
    assert.deepEqual([r.added, r.removed, r.plus, r.minus], [0, 2, 0, 1]);
  }
});
test('Chinese, Kazakh, Cyrillic, accents, graphemes, punctuation and Markdown', () => {
  for (const unit of ['word', 'line', 'character']) {
    for (const [a, b] of [
      ['我爱旅行。', '我喜欢旅行！'],
      ['Қазақ тілі', 'Қазақша'],
      ['Привет', 'Добрый день'],
      ['# Title\n**bold**', '## Title\n[link](url)'],
      ['é👩🏾‍💻', 'é👨🏼‍🚀'],
      ['<x> & !', '<y> " +'],
    ])
      assert(check(a, b, { unit }).sections > 0);
  }
  assert.equal(check('a👩🏾‍💻b', 'a👍🏽b', { unit: 'character' }).spans[1].a, '👩🏾‍💻');
});
test('code, indentation, horizontal whitespace and CRLF normalization', () => {
  const a = 'if (x) {\r\n    f();\r\n}',
    b = 'if (x) {\n\tf();\n}';
  for (const unit of ['word', 'line', 'character']) {
    assert(check(a, b, { unit, eol: true }).sections > 0);
    assert(check(a, b, { unit, spaces: true }).sections > 0);
    assert.equal(check(a, b, { unit, eol: true, spaces: true }).sections, 0);
    assert.equal(check('A  B', 'AB', { unit, spaces: true }).sections, 0);
    assert(check('A\nB', 'AB', { unit, spaces: true }).sections > 0);
  }
});
test('merge only selected changes', () => {
  const r = check('A cat in Paris', 'A dog in London');
  assert.equal(merge(r.spans, new Set([0])), 'A cat in London');
});
test('exact protection, movement and prefix insertion', () => {
  const a = 'Alpha\nPrice $30\nBeta';
  for (const b of ['Alpha\nBeta', 'Alpha\nPrice $31\nBeta', 'Price $30\nAlpha\nBeta'])
    assert.equal(warnings(a, b, [[6, 15]]).length, 1);
  assert.equal(warnings(a, 'Intro\n' + a, [[6, 15]]).length, 0);
  assert.equal(
    warnings('Alpha large protected phrase', 'large protected phrase Alpha', [[6, 28]]).length,
    1,
  );
});
test('reorder large passages, bounded fallback and lossless reconstruction', () => {
  const x = 'Alpha 1.\n'.repeat(800),
    y = 'Beta 2.\n'.repeat(800);
  const r = check(x + y, y + x);
  assert(r.sections > 0);
  assert(r.coarse);
});
test('long document performance', () => {
  const a = 'The quick brown fox jumps across a page.\n'.repeat(5000);
  const start = performance.now();
  assert.equal(check(a, a.replace('fox', 'cat')).sections, 1);
  console.log(a.length, 'UTF-16 units;', Math.round(performance.now() - start), 'ms');
});
test('randomized reconstruction in all modes, including whitespace options', () => {
  let state = 281;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const symbols = ['A', 'B', ' ', '\n', '\r', '🎉', '中', '\t', '/', 'é'];
  const text = () =>
    Array.from(
      { length: Math.floor(random() * 40) },
      () => symbols[Math.floor(random() * symbols.length)],
    ).join('');
  for (let n = 0; n < 500; n++)
    check(text(), text(), {
      unit: ['word', 'character', 'line'][n % 3],
      spaces: !!(n % 2),
      eol: !!(n % 5),
    });
});
test('manifest resources, scoped permissions, icons and local scripts', () => {
  const manifest = require('../manifest.json'),
    root = path.resolve(__dirname, '..');
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage', 'contextMenus']);
  for (const [size, name] of Object.entries(manifest.icons)) {
    const png = fs.readFileSync(path.join(root, name));
    for (const offset of [16, 20]) assert.equal(png.readUInt32BE(offset), +size);
  }
  const paths = [
    manifest.action.default_popup,
    manifest.background.service_worker,
    manifest.options_page.split('#')[0],
  ];
  for (const script of manifest.content_scripts) {
    assert(
      script.matches.every((m) =>
        /^https:\/\/(chatgpt\.com|claude\.ai|gemini\.google\.com)\/\*$/.test(m),
      ),
    );
    paths.push(...script.js);
  }
  for (const file of paths) assert(fs.existsSync(path.join(root, file)));
});
test('background routes trusted senders only, session hand-off and two selected texts', async () => {
  let onMessage, onClick;
  const tabs = [],
    session = {},
    chrome = {
      runtime: {
        id: 'test',
        getURL: (x) => 'chrome-extension://test/' + x,
        onInstalled: { addListener() {} },
        onMessage: { addListener: (f) => (onMessage = f) },
      },
      contextMenus: { onClicked: { addListener: (f) => (onClick = f) } },
      action: { async setBadgeBackgroundColor() {}, async setBadgeText() {} },
      tabs: {
        async create({ url }) {
          tabs.push(url);
        },
      },
      storage: {
        local: {
          async get() {
            return {};
          },
        },
        session: {
          async set(x) {
            Object.assign(session, x);
          },
          async get(k) {
            return { [k]: session[k] };
          },
          async remove(k) {
            delete session[k];
          },
        },
      },
    };
  const ctx = vm.createContext({ chrome, URL, crypto: require('node:crypto').webcrypto });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../background.js'), 'utf8'), ctx);
  const msg = { action: 'save', content: 'private answer', href: 'https://chatgpt.com/c/b' };
  const sender = { id: 'test', url: 'https://chatgpt.com/c/a', tab: {} };
  assert.equal(
    onMessage(msg, { ...sender, url: 'https://example.org' }, () => {}),
    undefined,
  );
  assert((await new Promise((resolve) => onMessage(msg, sender, resolve))).ok);
  assert.equal(session[tabs[0].split('#')[1]].sourceUrl, msg.href);
  assert(!tabs[0].includes('answer'));
  onClick({ menuItemId: 'Original', selectionText: 'A' });
  onClick({ menuItemId: 'Modified', selectionText: 'B' });
  await vm.runInContext('queue', ctx);
  const pair = session[tabs[1].split('#')[1]];
  assert.deepEqual([pair.Original, pair.Modified], ['A', 'B']);
  assert.equal(session.clip, undefined);
  for (const action of ['previous', 'merged']) {
    assert(
      (
        await new Promise((resolve) =>
          onMessage({ ...msg, action, original: 'older answer' }, sender, resolve),
        )
      ).ok,
    );
    const item = session[tabs.at(-1).split('#')[1]];
    assert.equal(item.action, action === 'previous' ? 'previous' : 'save');
    assert.equal(item.original, action === 'previous' ? 'older answer' : undefined);
    assert.equal(item.sourcePlatform, action === 'previous' ? 'ChatGPT' : 'ChatGPT · Merge');
  }
  assert.equal(
    (await new Promise((resolve) => onMessage({ ...msg, action: 'previous' }, sender, resolve))).ok,
    false,
  );
  assert.equal(
    (
      await new Promise((resolve) =>
        onMessage({ ...msg, href: 'https://claude.ai/wrong' }, sender, resolve),
      )
    ).ok,
    false,
  );
});

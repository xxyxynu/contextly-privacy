// Run with Playwright and Chromium. Routes below are synthetic and never contact a website.
const { launch, root, base } = require('./harness.cjs'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const assert = require('node:assert/strict');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-diff-'));
let p, b, run;
async function boot() {
  run = await launch(profile);
  p = run.page;
  b = run.context;
  console.log('Chromium', b.browser()?.version());
  await p.goto(base + 'app.html');
  await p.waitForSelector('.pair');
}
const click = (s, scope = p) => scope.getByRole('button', { name: s, exact: true }).first().click();
const modal = (s) => click(s, p.locator('dialog'));
const wait = (s) => p.waitForSelector(s);
const docs = () => p.evaluate(() => DB.backup());
const view = () => wait('.viewer');
const ok = (label) => console.log('PASS', label);
async function save(name) {
  await click('Save Version');
  await p.getByPlaceholder('Document name').fill(name);
  await modal('Save Version');
  await wait('.columns select');
}
async function test() {
  await boot();
  const hostile = '<img src=x onerror="window.pwned=1"><script>bad()</script>';
  const old = 'Fee $29.\nStay safe.\n' + hostile,
    changed = 'Fee $35.\nStay well.\n' + hostile;
  await p.getByLabel('Original Text', { exact: true }).fill(old);
  await p.getByLabel('Modified Text', { exact: true }).fill(changed);
  await click('Protect text');
  await p.locator('dialog textarea').evaluate((e) => e.setSelectionRange(4, 7));
  await modal('Protect selection');
  await modal('Apply');
  await p.locator('.tools .primary').click();
  await view();
  assert.equal((await docs()).documents.length, 0);
  assert.equal(await p.locator('.notice').count(), 1);
  assert.equal(await p.locator('.viewer img,.viewer script').count(), 0);
  assert.equal(
    await p.evaluate(
      () => new DOMParser().parseFromString(report(), 'text/html').querySelectorAll('script,img').length,
    ),
    0,
  );
  ok('Temporary compare, exact protection, inert content in viewer and HTML export');
  await click('Inline');
  await wait('.inline del');
  await click('Next change');
  await wait('.focus');
  await click('Previous change');
  await p.getByLabel('Changes only').check();
  assert.equal(await p.locator('.diffrow:not(.changed)').count(), 0);
  await click('Side by side');
  await p.getByLabel('Granularity').selectOption('line');
  await view();
  await p.getByLabel('Granularity').selectOption('character');
  await view();
  await p.getByLabel('Granularity').selectOption('word');
  await view();
  ok('Modes, navigation, filter and granularity');
  await click('Review & merge');
  await modal('Reject Change');
  const merged = await p.locator('dialog textarea').inputValue();
  assert(merged.includes('$29') && merged.includes('well'));
  await modal('Close');
  await save('Launch');
  assert.equal((await docs()).versions.length, 2);
  await click('Mark as Final');
  await wait('.tools .primary');
  await p.getByText('Final version ✓').waitFor();
  await p.locator('.tools .primary').click();
  assert.equal(run.clipboard.at(-1), changed);
  await click('History');
  await modal('Edit version');
  await p.getByPlaceholder('Version name').fill('Approved');
  await p.locator('dialog textarea').fill('Signed off');
  await modal('Save changes');
  await modal('Done');
  await click('Add version');
  await p.locator('dialog textarea').fill('Next');
  await modal('Continue');
  await modal('Save Version');
  await p.waitForFunction(
    () => document.querySelectorAll('.columns select:first-of-type option').length === 6,
  );
  await click('History');
  await p.locator('.record').nth(1).getByRole('button', { name: 'Delete version' }).click();
  await modal('Cancel');
  assert.equal((await docs()).versions.length, 3);
  await click('History');
  await p.locator('.record').nth(1).getByRole('button', { name: 'Delete version' }).click();
  await modal('Delete');
  await p.waitForFunction(() => document.querySelectorAll('.columns select option').length === 4);
  const history = await docs();
  assert.deepEqual(history.versions.map((v) => v.versionNumber).sort(), [1, 3]);
  assert.equal(history.documents[0].finalVersionId, null);
  assert.equal(history.versions.find((x) => x.versionNumber === 1).content, old);
  ok('Merge preview, save, final, clipboard mock, history edit, cancellation, stable IDs and snapshots');
  await click('Mark as Final');
  await p.getByText('Final version ✓').waitFor();
  await click('Quick Compare');
  await click('Try example');
  await save('Other');
  await click('Library');
  await wait('.library .record');
  assert.equal(await p.locator('.library .record').count(), 2);
  await p.getByRole('searchbox').fill('laUnch');
  assert.equal(await p.locator('.library .record').count(), 1);
  await click('Copy final');
  await p.getByText('Copied to clipboard').waitFor();
  assert.equal(run.clipboard.at(-1), 'Next');
  const orig = await docs();
  await p.evaluate(async () => {
    await DB.restore(await DB.backup());
  });
  assert.equal((await docs()).documents.length, 4);
  await p.evaluate(async () => {
    const data = await DB.backup();
    data.documents.at(-1).next = 0;
    try {
      await DB.restore(data);
    } catch {
      return;
    }
    throw Error('accepted invalid backup');
  });
  assert.equal((await docs()).documents.length, 4);
  ok('Multi-document search, copy final, JSON round trip, malformed import rollback');
  await p.goto(base + 'popup.html');
  await wait('.popup .item');
  await p.getByRole('searchbox').fill('Other');
  assert.equal(await p.locator('.list .item').count(), 2);
  await click('Quick Compare');
  assert(run.messages.at(-1).url.endsWith('#quick'));
  ok('Popup search and tab request');
  assert.deepEqual(run.errors, []);
  await b.close();
  await boot();
  assert.equal((await docs()).documents.length, 4);
  assert((await docs()).versions.some((v) => v.content === old));
  ok('Reopen persistent profile in a new Chromium process, IndexedDB retained');
  const seed = orig.documents.find((d) => d.title === 'Launch');
  await p.evaluate(async () => {
    await chrome.storage.session.set({
      'inbox-test': {
        action: 'compare',
        content: 'Answers',
        sourcePlatform: 'ChatGPT',
        sourceTitle: 'Sample',
        sourceUrl: 'https://chatgpt.com/c/demo',
      },
    });
    location.hash = 'inbox-test';
  });
  await wait('dialog[open]');
  assert.equal(await p.locator('dialog select').inputValue(), '');
  await p.locator('dialog select').selectOption(seed.id);
  await modal('Compare');
  await view();
  await click('Save Version');
  await modal('Save Version');
  await wait('.columns select');
  const answer = (await docs()).versions.find((v) => v.content === 'Answers');
  assert.equal(answer.documentId, seed.id);
  assert.equal(answer.sourcePlatform, 'ChatGPT');
  assert.equal(answer.versionNumber, 4);
  ok('Incoming answer explicitly linked to chosen document, source metadata and numbering');
  await click('Settings');
  await p.getByLabel('Theme').selectOption('dark');
  await wait('html[data-theme=dark]');
  await click('Clear all local data');
  await modal('Delete');
  await wait('html[data-theme=system]');
  assert.equal((await docs()).documents.length, 0);
  assert.equal((await docs()).versions.length, 0);
  ok('Theme and clear all');
  for (const [adapter, host, markup] of [
    [
      'chatgpt',
      'chatgpt.com',
      '<div data-message-author-role="assistant"><div class="markdown"><p>Reply</p><pre><button>Copy</button><code>  ok()</code></pre></div></div>',
    ],
    [
      'claude',
      'claude.ai',
      '<div class="font-claude-response"><div class="standard-markdown">Reply</div></div>',
    ],
    [
      'gemini',
      'gemini.google.com',
      '<model-response><message-content>Reply</message-content></model-response>',
    ],
  ]) {
    await p.goto('https://' + host + '/c/old');
    await p.addScriptTag({ path: path.join(root, 'adapters/' + adapter + '.js') });
    await p.addScriptTag({ path: path.join(root, 'integration.js') });
    await p.evaluate((html) => {
      document.body.innerHTML = '<div data-is-streaming="true"></div>' + html;
    }, markup);
    await p.waitForTimeout(380);
    assert.equal(await p.locator('[data-ai-diff-tools]:visible').count(), 0);
    await p.evaluate(() => document.body.firstChild.remove());
    await wait('[data-ai-diff-tools]');
    await p.evaluate(() => {
      document.body.append(document.createElement('i'));
      history.pushState(null, '', '/c/new');
    });
    await p.waitForTimeout(370);
    assert.equal(await p.locator('[data-ai-diff-tools]').count(), 1);
    const box = await p.locator('[data-ai-diff-tools]').boundingBox();
    await p.mouse.click(box.x + 42, box.y + 11);
    await p.waitForTimeout(120);
    const msg = run.messages.at(-1);
    assert.equal(msg.action, 'save');
    assert(msg.content.startsWith('Reply'));
    assert(!msg.content.includes('Copy'));
    assert(!msg.documentId);
    assert.equal(msg.href, 'https://' + host + '/c/new');
    await p.evaluate((html) => {
      history.pushState(null, '', '/c/another');
      document.body.innerHTML = html.replace('Reply', 'Second conversation');
    }, markup);
    await wait('[data-ai-diff-tools]');
    const next = await p.locator('[data-ai-diff-tools]').boundingBox();
    await p.mouse.click(next.x + 148, next.y + 11);
    await p.waitForTimeout(120);
    const incoming = run.messages.at(-1);
    assert.equal(incoming.action, 'compare');
    assert.equal(incoming.href, 'https://' + host + '/c/another');
    assert(incoming.content.startsWith('Second conversation'));
    assert(!incoming.documentId);
    if (adapter === 'chatgpt') assert(msg.content.includes('  ok()'));
    await p.evaluate(() => chrome.storage.local.set({ settings: { platforms: [] } }));
    assert.equal(await p.locator('[data-ai-diff-tools]').count(), 0);
    ok(adapter + ' dynamic fixture, busy guard, de-duplication, navigation, text extraction, disable');
  }
  await p.goto(base + 'app.html');
  await click('Try example');
  await p.locator('.tools .primary').click();
  await view();
  assert(await p.locator('.viewer ins').count());
  ok('Quick Compare remains independent of site integrations');
  assert.deepEqual(run.errors, []);
}
test()
  .catch(async (e) => {
    console.error(e);
    console.error(
      await p
        .locator('body')
        .innerText()
        .catch(() => ''),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await b?.close();
    fs.rmSync(profile, { recursive: true, force: true });
  });

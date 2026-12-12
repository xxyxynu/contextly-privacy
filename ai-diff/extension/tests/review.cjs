const { launch, root, base } = require('./harness.cjs'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const fs = require('node:fs');
const manifest = require('../manifest.json');
async function main() {
  const { page: p, context, errors, messages, clipboard } = await launch();
  const button = (label, owner = p) =>
    owner.getByRole('button', { name: label, exact: true }).first().click();
  const modal = (label) => button(label, p.locator('dialog'));
  const view = () => p.waitForSelector('.viewer');
  try {
    await p.goto(base + 'app.html');
    await button('Try example');
    await p.locator('.tools .primary').click();
    await view();
    assert.equal(
      await p
        .locator('.finding')
        .nth(0)
        .innerText()
        .then((t) => t.includes('2')),
      true,
    );
    await p.locator('.finding').first().click();
    assert((await p.locator('dialog').innerText()).includes('30%'));
    await modal('Locate');
    await p.waitForSelector('.focus');
    await button('Review flags');
    const reject = p.locator('dialog .primary');
    if (process.env.SCREEN_DIR)
      await p.screenshot({ path: path.join(process.env.SCREEN_DIR, 'flags.png') });
    assert((await reject.innerText()).includes('(4)'));
    await reject.click();
    const text = await p.locator('dialog textarea').inputValue();
    for (const keep of ['30%', '15 days', 'includes insurance', 'Please find'])
      assert(text.includes(keep));
    assert(!text.includes('50%'));
    await modal('Copy');
    assert.equal(clipboard.at(-1), text);
    await modal('Close');
    assert.equal(await p.evaluate(async () => (await DB.list()).length), 0);
    assert((await p.evaluate(() => report())).includes('Outside scope'));
    console.log('PASS example, flags, location, bulk rejection preview, no implicit save, report');
    await button('Edit texts');
    await button('Clear both');
    await p.evaluate(() => {
      A = blank('Hi\r\n📌 Note\r\nPrice $10');
      B = blank('Hi\r\n📌 Offer\r\nPrice $100');
      editor();
    });
    await button('Set edit scope');
    await p.locator('dialog textarea').evaluate((e) => e.setSelectionRange(3, 10));
    await modal('Set scope');
    await p.locator('.tools .primary').click();
    await view();
    assert.deepEqual(await p.evaluate(() => editRange), [4, 11]);
    assert.equal(await p.evaluate(() => result.audit.rows.filter((f) => f.type === 'scope').length), 1);
    await button('Edit scope set');
    await modal('Clear scope');
    await view();
    assert.equal(await p.locator('.finding').count(), 2);
    await button('Settings');
    await p.getByText(/Smart protection ·/).click();
    await button('Quick Compare');
    await button('Try example');
    await p.locator('.tools .primary').click();
    await p.getByText('Smart protection off').waitFor();
    assert.equal(await p.evaluate(() => result.audit.rows.filter((f) => f.type === 'detail').length), 0);
    console.log('PASS CRLF and emoji selection, clearing scope and disabling auto checks');
    await p.evaluate(async () => {
      await chrome.storage.session.set({
        'inbox-pair': {
          action: 'previous',
          original: 'Old reply',
          content: 'New reply',
          sourcePlatform: 'Claude',
          sourceTitle: 'Title',
          sourceUrl: 'https://claude.ai/chat/test',
        },
      });
      location.hash = 'inbox-pair';
    });
    await p.getByText('Old', { exact: true }).waitFor();
    assert.equal(await p.evaluate(() => A.sourcePlatform), 'Claude');
    assert.equal(await p.evaluate(async () => (await DB.list()).length), 0);
    await button('Save Version');
    await modal('Save Version');
    await p.waitForSelector('.columns select');
    await button('History');
    await p.waitForSelector('.timeline');
    assert.equal(await p.locator('.timeline .record').count(), 2);
    await modal('Compare with V1');
    await view();
    assert.equal(await p.evaluate(() => A.versionNumber), 1);
    console.log('PASS explicit hand-off of adjacent replies, save with metadata, version timeline');
    for (const spec of manifest.content_scripts) {
      const site = spec.matches[0].replace('*', 'c/123');
      await p.goto(site);
      // Make the test fixture's shadow roots inspectable without changing shipped code.
      await p.evaluate(() => {
        const attach = Element.prototype.attachShadow;
        Element.prototype.attachShadow = function (init) {
          return attach.call(this, { ...init, mode: 'open' });
        };
      });
      const template = site.includes('chatgpt')
        ? '<div data-message-author-role="assistant"><div class="markdown">ANSWER</div></div>'
        : site.includes('claude')
          ? '<div class="font-claude-response"><div class="standard-markdown">ANSWER</div></div>'
          : '<model-response><message-content>ANSWER</message-content></model-response>';
      await p.evaluate(
        (markup) => {
          document.body.innerHTML = markup;
        },
        template.replace('ANSWER', 'Deposit 30%') +
          '<div data-message-author-role="user">Please rewrite it.</div>' +
          template.replace('ANSWER', 'Deposit 50%'),
      );
      for (const file of spec.js) await p.addScriptTag({ path: path.join(root, file) });
      await p.getByRole('button', { name: 'Compare previous', exact: true }).waitFor();
      assert.equal(await p.getByRole('button', { name: 'Compare previous' }).count(), 1);
      const count = messages.length;
      await button('Compare previous');
      await p.locator('.review .flags').waitFor();
      assert.equal(messages.length, count);
      assert((await p.locator('.review .flags').innerText()).includes('30% → 50%'));
      await button('Reject');
      await button('Preview');
      assert.equal(await p.locator('.preview').inputValue(), 'Deposit 30%');
      await button('Accept');
      assert.equal(await p.locator('.preview').inputValue(), 'Deposit 50%');
      await button('Reject');
      await button('Copy merge');
      assert.equal(clipboard.at(-1), 'Deposit 30%');
      await button('Save merge');
      assert.equal(messages.at(-1).action, 'merged');
      assert.equal(messages.at(-1).content, 'Deposit 30%');
      await button('Full comparison');
      assert.equal(messages.at(-1).action, 'previous');
      assert.equal(messages.at(-1).original, 'Deposit 30%');
      assert.equal(messages.at(-1).content, 'Deposit 50%');
      if (process.env.SCREEN_DIR)
        await p.screenshot({ path: path.join(process.env.SCREEN_DIR, 'panel.png') });
      await p.evaluate(() => {
        history.pushState(null, '', '/c/next');
        document.body.append(document.createElement('p'));
      });
      await p.locator('.review').waitFor({ state: 'detached' });
      await p.evaluate(() => {
        document.querySelectorAll(
          '[data-ai-diff-tools]',
        )[1].parentElement.firstElementChild.textContent = 'abc'.repeat(6000);
      });
      await button('Compare previous');
      await p.waitForTimeout(100);
      assert.equal(messages.at(-1).content.length, 18000);
      assert.equal(messages.at(-1).action, 'previous');
      console.log(
        'PASS inline decisions, copy, save/compare messages, navigation and large-answer routing',
        new URL(site).host,
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

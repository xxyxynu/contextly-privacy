// Optional native MV3 smoke test for a full Playwright Chromium installation.
// Uses a temporary browser profile, no Chrome API mocks, and a synthetic site fixture.
const { chromium } = require('playwright');
const path = require('node:path'),
  assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
async function smoke() {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--load-extension=' + root, '--disable-extensions-except=' + root],
  });
  try {
    const worker =
      ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker', { timeout: 12000 }));
    const url = new URL(worker.url());
    const page = await ctx.newPage();
    await page.goto('chrome-extension://' + url.hostname + '/popup.html');
    const quick = ctx.waitForEvent('page');
    await page.getByRole('button', { name: 'Quick Compare' }).click();
    const app = await quick;
    await app.getByText('Try example').click();
    await app.locator('.tools .primary').click();
    await app.locator('.viewer ins').first().waitFor();
    assert.equal(await app.evaluate(async () => (await DB.list()).length), 0);
    const site = await ctx.newPage();
    await site.route('**/*', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Fixture</title><div data-message-author-role="assistant"><div class="markdown">My answer</div></div>',
      }),
    );
    await site.goto('https://chatgpt.com/c/test');
    const tools = site.locator('[data-ai-diff-tools]');
    await tools.waitFor();
    const box = await tools.boundingBox(),
      opened = ctx.waitForEvent('page', { timeout: 8000 });
    await site.mouse.click(box.x + 40, box.y + 12);
    const incoming = await opened;
    await incoming.locator('dialog .primary').click();
    await incoming.locator('.columns select').first().waitFor();
    assert.equal(await incoming.evaluate(() => B.content), 'My answer');
    console.log('Native extension smoke passed');
  } finally {
    await ctx.close();
  }
}
smoke().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

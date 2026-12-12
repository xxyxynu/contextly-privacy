const { launch, base } = require('./harness.cjs');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
async function main() {
  const { context, page: p, errors } = await launch();
  const button = (label, root = p) =>
    root.getByRole('button', { name: label, exact: true }).first().click();
  const dialog = (label) => button(label, p.locator('dialog'));
  const ready = () => p.waitForSelector('.viewer');
  async function download(label, root) {
    const event = p.waitForEvent('download', { timeout: 5000 });
    await button(label, root);
    const file = await event;
    return { bytes: fs.readFileSync(await file.path(), 'utf8'), name: file.suggestedFilename() };
  }
  try {
    await p.goto(base + 'app.html');
    await p.waitForSelector('.pair');
    await p.evaluate(() => {
      A = blank('alpha');
      B = blank('beta');
      compare();
    });
    await ready();
    for (const ext of ['txt', 'md', 'html']) {
      await button('Export');
      await p.getByLabel('File type').selectOption(ext);
      const { name, bytes } = await download('Export', p.locator('dialog'));
      assert(name.endsWith('.' + ext));
      if (ext === 'html') assert(bytes.includes('<del>alpha</del><ins>beta</ins>'));
      else assert.equal(bytes, 'beta');
    }
    console.log('PASS downloaded TXT, Markdown and HTML contents');
    await button('Save Version');
    await dialog('Save Version');
    await p.waitForSelector('.columns select');
    await button('History');
    await p.locator('.history .record').last().getByText('View', { exact: true }).click();
    assert.equal(await p.locator('dialog textarea').inputValue(), 'alpha');
    await dialog('Restore as new version');
    await dialog('Save Version');
    await p.waitForFunction(() => document.querySelectorAll('.columns select option').length === 6);
    assert.deepEqual(await p.evaluate(() => doc.versions.map((v) => v.content)), [
      'alpha',
      'beta',
      'alpha',
    ]);
    await p.getByLabel('Original version').selectOption({ index: 0 });
    await p.getByText('No changes detected').first().waitFor();
    await p.getByLabel('Modified version').selectOption({ index: 1 });
    await ready();
    await button('Review & merge');
    await dialog('Reject Change');
    await dialog('Save as new version');
    await dialog('Save Version');
    await p.waitForFunction(() => document.querySelectorAll('.columns select option').length === 8);
    assert.deepEqual(await p.evaluate(() => doc.versions.map((v) => v.content)), [
      'alpha',
      'beta',
      'alpha',
      'alpha',
    ]);
    console.log('PASS restore, arbitrary selection, identical text, merge save without overwriting');
    await button('Settings');
    const json = await download('Export JSON');
    assert.equal(JSON.parse(json.bytes).versions.length, 4);
    await p.locator('input[type=file]').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(json.bytes),
    });
    await dialog('Import');
    await p.waitForSelector('.library .record');
    assert.equal(await p.locator('.library .record').count(), 2);
    await button('Delete document');
    await dialog('Delete');
    await p.waitForFunction(() => document.querySelectorAll('.library .record').length === 1);
    console.log('PASS JSON download, file import and confirmed document deletion');
    const id = await p.evaluate(async () => {
      const id = await DB.save('', 'Concurrent', [blank('Zero')]);
      await Promise.all(
        Array.from({ length: 12 }, (_, index) => DB.save(id, '', [blank(String(index))])),
      );
      return (await DB.get(id)).versions.map((v) => v.versionNumber);
    });
    assert.deepEqual(
      id,
      Array.from({ length: 13 }, (_, i) => i + 1),
    );
    console.log('PASS concurrent IndexedDB appends');
    await button('Quick Compare');
    await p.waitForSelector('.pair');
    const start = Date.now();
    await p.evaluate(() => {
      A = blank('The quick brown fox jumps across a page.\n'.repeat(5000));
      B = blank(A.content.replace('fox', 'cat'));
      compare();
    });
    await p.waitForSelector('.viewer ins', { timeout: 15000 });
    assert.equal(await p.locator('.diffrow').count(), 5000);
    console.log('PASS 5000-line comparison and render', Date.now() - start, 'ms');
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

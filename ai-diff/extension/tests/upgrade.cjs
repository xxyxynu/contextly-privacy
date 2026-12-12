// Give the unpacked v1.0.0 directory as an argument. Both versions share a temporary fixture origin.
const { launch, base } = require('./harness.cjs'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const old = path.resolve(process.argv[2] || '');
assert.equal(
  require(path.join(old, 'manifest.json')).version,
  '1.0.0',
  'Pass an unpacked v1.0.0 directory.',
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aidiff-upgrade-'));
async function run() {
  let first, second;
  try {
    first = await launch(dir);
    const p = first.page;
    await p.route(base + '**', (r) => {
      const file = path.resolve(old, '.' + new URL(r.request().url()).pathname);
      if (file.startsWith(old + path.sep) && fs.existsSync(file)) return r.fulfill({ path: file });
      return r.abort();
    });
    await p.goto(base + 'app.html');
    await p.waitForSelector('.pair');
    const { id, json } = await p.evaluate(async () => {
      const id = await DB.save('', 'Quote', [
        { content: 'Fee $25', ranges: [[4, 7]], note: 'Keep fee' },
        { content: 'Fee $30' },
        { content: 'Fee $35' },
      ]);
      const [v1, v2] = (await DB.get(id)).versions;
      await DB.change(id, v2.id, 'delete');
      await DB.change(id, v1.id, 'final');
      await chrome.storage.local.set({
        settings: { ...defaults, theme: 'dark', platforms: ['ChatGPT'] },
      });
      return { id, json: JSON.stringify(await DB.backup()) };
    });
    await first.context.close();
    first = null;
    second = await launch(dir);
    const q = second.page;
    await q.goto(base + 'app.html#doc/' + id);
    await q.waitForSelector('.viewer');
    const state = await q.evaluate(async () => ({
      doc: await DB.get(doc.id),
      settings: await settings(),
      rows: result.audit.rows,
    }));
    assert.deepEqual(
      state.doc.versions.map((v) => v.versionNumber),
      [1, 3],
    );
    assert.equal(state.doc.finalVersionId, state.doc.versions[0].id);
    assert.equal(state.doc.versions[0].note, 'Keep fee');
    assert.deepEqual(state.doc.versions[0].ranges, [[4, 7]]);
    assert.equal(state.settings.theme, 'dark');
    assert.deepEqual(state.settings.platforms, ['ChatGPT']);
    assert.equal(state.settings.smart, true);
    assert.equal(state.rows[0].old, '$25');
    const output = await q.evaluate(async (data) => {
      await DB.save(doc.id, '', [blank('Fee $40')]);
      await DB.restore(JSON.parse(data));
      const copy = (await DB.list()).find((x) => x.id !== doc.id);
      return [
        (await DB.get(doc.id)).versions.at(-1).versionNumber,
        (await DB.get(copy.id)).versions.map((v) => v.content),
      ];
    }, json);
    assert.deepEqual(output, [4, ['Fee $25', 'Fee $35']]);
    assert.deepEqual(second.errors, []);
    console.log(
      'PASS v1.0.0 → v1.1.0, same profile restart, metadata, settings, numbering and old backup import',
    );
  } finally {
    await first?.context.close();
    await second?.context.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

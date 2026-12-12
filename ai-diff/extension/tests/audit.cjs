const assert = require('node:assert/strict'),
  test = require('node:test');
const engine = require('../engine.js'),
  { audit, facts } = require('../audit.js');
function scan(a, b, opts = {}, scope = null) {
  const diff = engine.compare(a, b, opts);
  const { rows } = audit(a, b, diff, opts, scope);
  return {
    rows,
    details: rows.filter((x) => x.type === 'detail'),
    out: rows.filter((x) => x.type === 'scope'),
    reject: () => engine.merge(diff.spans, new Set(rows.flatMap((x) => x.ids))),
  };
}
test('Currencies, grouped numbers, dates, durations, percentage, email and URL', () => {
  const text =
    '¥1,500.20 · $18,500 · USD 18,500 · 250 000 ₸ · 100000 KZT · 600元 · 55.8% · 12.01.2027 · 2027-05-22 · May 19, 2027 · 2027年5月11日 · 15 days · 13天 · 9 күн · 5 дней · a@site.kz · https://site.kz/50/v2?a=1.';
  assert.deepEqual(
    facts(text).map((x) => x.kind),
    [
      ...Array(6).fill('Amount'),
      'Percentage',
      ...Array(4).fill('Date'),
      ...Array(4).fill('Duration'),
      'Email',
      'URL',
    ],
  );
  assert.equal(facts(text).at(-1).value, 'https://site.kz/50/v2?a=1');
});
test('Repeated values and swapped fields', () => {
  assert.equal(scan('A $100 B $100', 'A $100 B $120').details.length, 1);
  assert.equal(scan('A $10 B $20', 'A $20 B $10').details.length, 2);
  assert.equal(scan('old price $20', 'new price $20').details.length, 0);
  assert.equal(scan('30%', '50%', { smart: false }).details.length, 0);
});
test('Multi-part and end insertions resolve to visible changes in three granularities', () => {
  for (const unit of ['character', 'word', 'line']) {
    for (const [a, b] of [
      ['fee $10', 'fee $100'],
      ['contact a@b.us', 'contact a@b.usa'],
      ['$1,234.56', '€1,235.67'],
      ['https://a.kz/test', 'https://b.net/page'],
      ['15 days', '20 days'],
      ['May 3, 2027', 'May 4, 2028'],
    ]) {
      const r = scan(a, b, { unit });
      assert(r.details.length > 0);
      assert(
        r.details.every((q) => q.id !== null),
        a,
      );
      assert.equal(r.reject(), a);
    }
  }
});
test('Allowed edits, boundary insertions, external edits and crossing replacements', () => {
  const a = 'Start\nHello\nEnd',
    scope = [6, 11];
  assert.equal(scan(a, 'Start\nHey\nEnd', {}, scope).out.length, 0);
  assert.equal(scan(a, 'Start\n!Hello?\nEnd', {}, scope).out.length, 0);
  assert(scan(a, 'Prefix ' + a, {}, scope).out.length > 0);
  assert(scan(a, 'Start\nHe!!!nd', {}, scope).out.length > 0);
  assert(scan(a, a + '!', {}, scope).out.length > 0);
  assert.equal(scan(a, a, {}, scope).rows.length, 0);
});
test('Scope still reports ignored formatting and deleted passages; no false jump', () => {
  const a = 'Hello\nFee $30',
    b = 'Hello\nFee  $30';
  let r = scan(a, b, { spaces: true }, [0, 5]);
  assert.equal(r.out.length, 1);
  assert.equal(r.out[0].id, null);
  r = scan('a\nKeep the warranty.\nb', 'a\nb');
  assert(r.rows.some((x) => x.type === 'deleted' && x.old.includes('warranty')));
});
test('Chinese edits and unchanged emoji outside the selection', () => {
  const a = '🎉 报价\n订金30%，15天交付',
    b = '🎉 新报价\n订金50%，20天交付';
  const r = scan(a, b, {}, [3, 5]);
  assert.equal(r.details.length, 2);
  assert.equal(r.out.length, 2);
  assert.equal(r.reject(), '🎉 新报价\n订金30%，15天交付');
});

// All positions are offsets into the unmodified UTF-16 strings.
(function (scope) {
  const engine = scope.Engine || require('./engine.js');
  const currency =
    '(?:US\\$|[$€£¥￥₸₽₹₩₺₴]|\\b(?:USD|EUR|RMB|CNY|KZT|RUB|GBP|AED|CAD|AUD|JPY|INR|CHF)(?![a-z])|тенге|тг\\.?|人民币|美元|元)';
  const num = '[+−-]?\\d+(?:[.,\\u00a0\\u202f ]\\d{3})*(?:[.,]\\d+)?';
  const month =
    '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
  const day = '\\d{1,2}(?:st|nd|rd|th)?';
  const patterns = [
    ['URL', '(?:https?://|www\\.)[^\\s<>"“”。，；、！？]+'],
    ['Email', '[a-z0-9._%+-]{1,100}@[a-z0-9.-]{1,190}\\.[a-z]{2,24}\\b'],
    [
      'Date',
      '(?:\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|(?:\\d{4}年)?\\d{1,2}月\\d{1,2}[日号]?|(?:\\b' +
        month +
        '[ \\t]+' +
        day +
        '|' +
        day +
        '[ \\t]+' +
        month +
        ')(?:,?[ \\t]+\\d{4})?)',
    ],
    ['Amount', '(?:' + currency + '[ \\t]*' + num + '|' + num + '[ \\t]*' + currency + ')'],
    ['Percentage', num + '[ \\t]*(?:[%％]|percent\\b)'],
    [
      'Duration',
      num +
        '[ \\t]*(?:(?:business |working )?(?:days?|weeks?|months?|years?|hours?|minutes?)\\b|天|个月|年|小时|分钟|周|дней|дня|день|күн)',
    ],
    ['Number', num],
  ];
  const pattern = new RegExp(patterns.map(([, re]) => '(' + re + ')').join('|'), 'giu');
  function facts(text) {
    const items = [];
    for (const match of text.matchAll(pattern)) {
      const kind = patterns[match.slice(1).findIndex((x) => x !== undefined)][0];
      const value = kind === 'URL' ? match[0].replace(/[),.!?:;\]}]+$/u, '') : match[0];
      if (!value) continue;
      items.push({ kind, value, start: match.index, end: match.index + value.length });
    }
    return items;
  }
  // Locate the first visible edit overlapping an original or modified interval.
  function locate(edits, start, end, right = false) {
    const key = right ? 'offset' : 'start',
      side = right ? 'b' : 'a';
    let lo = 0,
      hi = edits.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1,
        x = edits[mid];
      if (
        x[key] + x[side].length < start ||
        (x[key] + x[side].length === start && x[side].length && start !== end)
      )
        lo = mid + 1;
      else hi = mid;
    }
    const hit = edits[lo];
    if (!hit || (start === end ? hit[key] > end : hit[key] >= end)) return null;
    return hit.id;
  }
  function audit(a, b, result, opts = {}, allowed = null) {
    const visible = result.spans.filter((x) => x.change);
    const rows = [];
    if (a === b) return { rows, coarse: false };
    const strict =
      opts.unit === 'word' && !opts.spaces && !opts.eol
        ? result
        : engine.compare(a, b, { unit: 'word' });
    const edits = strict.spans.filter((x) => x.change);
    let coarse = !!strict.coarse;
    // Use both sides to cover insertions at the very end of an amount or URL.
    function overlap(start, end, right) {
      const id = locate(visible, start, end, right);
      const ids = [];
      if (id !== null)
        for (let n = id; n < visible.length; n++) {
          const pos = visible[n][right ? 'offset' : 'start'];
          if (n !== id && pos >= end) break;
          ids.push(n);
        }
      return ids;
    }
    const add = (type, kind, old, next, start, end, right = false, partner = null) => {
      const ids = overlap(start, end, right);
      if (partner) ids.push(...overlap(partner.start, partner.end, true));
      const all = [...new Set(ids)].sort((a, b) => a - b);
      rows.push({ type, kind, old, next, id: all[0] ?? null, ids: all, start, right });
    };
    if (opts.smart !== false) {
      // Pair values only within one local edit. Never silently cancel a global swap.
      const left = facts(a),
        right = facts(b);
      let cursor = 0;
      const spans = strict.spans;
      const byStart = new Map(right.map((x) => [x.start, x]));
      for (const x of left) {
        while (cursor < spans.length && spans[cursor].start + spans[cursor].a.length <= x.start)
          cursor++;
        const segment = spans[cursor];
        if (!segment || segment.change || x.end > segment.start + segment.a.length) continue;
        const y = byStart.get(segment.offset + x.start - segment.start);
        if (y?.kind === x.kind && y.value === x.value) x.same = y.same = true;
      }
      const groups = new Map();
      for (const y of right)
        if (!y.same) {
          const id = locate(edits, y.start, y.end, true);
          if (id === null) continue;
          const key = id + '/' + y.kind;
          if (!groups.has(key)) groups.set(key, { values: [], index: 0 });
          groups.get(key).values.push(y);
        }
      for (const x of left)
        if (!x.same) {
          const key = locate(edits, x.start, x.end) + '/' + x.kind;
          const group = groups.get(key),
            y = group?.values[group.index++];
          if (y) y.same = true;
          if (x.value !== y?.value)
            add('detail', x.kind, x.value, y?.value || '', x.start, x.end, false, y);
        }
      for (const y of right) if (!y.same) add('detail', y.kind, '', y.value, y.start, y.end, true);
    }
    for (const x of edits) {
      if (x.a.trim() && !x.b.trim() && /[\p{L}\p{N}]/u.test(x.a))
        add('deleted', 'Removed text', x.a, '', x.start, x.start + x.a.length);
    }
    if (allowed) {
      const [from, to] = allowed;
      const chars = engine.compare(a, b, { unit: 'character' });
      coarse = coarse || !!chars.coarse;
      // Insertions at either endpoint count as in scope. Replacements crossing a boundary do not.
      const seen = new Set();
      for (const x of chars.spans) {
        if (!x.change || (x.start >= from && x.start + x.a.length <= to)) continue;
        const group = edits[locate(edits, x.start, x.start + x.a.length)] || x;
        if (seen.has(group)) continue;
        seen.add(group);
        add(
          'scope',
          'Outside scope',
          group.a,
          group.b,
          group.start,
          group.start + group.a.length,
          false,
          { start: group.offset, end: group.offset + group.b.length },
        );
      }
    }
    return { rows, coarse };
  }
  scope.Audit = { facts, audit };
  if (typeof module !== 'undefined') module.exports = scope.Audit;
})(globalThis);

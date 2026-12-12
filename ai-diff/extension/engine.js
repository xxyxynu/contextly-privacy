// Tokenize with UTF-16 offsets, keeping the exact input on both sides.
(function (scope) {
  const jsdiff = typeof require === 'function' ? require('./vendor/diff.js') : scope.Diff;
  const segment = {
    word: new Intl.Segmenter('en', { granularity: 'word' }),
    character: new Intl.Segmenter('en', { granularity: 'grapheme' }),
  };
  const horizontal = /[^\S\r\n]+/gu;
  const breaks = /\r\n?|\n/g;
  function tokenize(text, kind, opts) {
    const keys = [],
      ends = [0],
      words = [0];
    let count = 0;
    function add(value, end, word = false) {
      let key = opts.eol ? value.replace(breaks, '\n') : value;
      if (opts.spaces) key = key.replace(horizontal, '');
      if (key) {
        keys.push(key);
        ends.push(end);
        words.push((count += Number(word)));
      } else if (keys.length) ends[keys.length] = end;
    }
    if (kind === 'line') {
      for (const x of text.matchAll(/[^\r\n]*(?:\r\n?|\n)|[^\r\n]+$/g)) add(x[0], x.index + x[0].length);
    } else {
      for (const x of segment[kind].segment(text))
        add(x.segment, x.index + x.segment.length, x.isWordLike);
    }
    return { keys, ends, words };
  }
  function diff(a, b, kind, opts) {
    const A = tokenize(a, kind, opts),
      B = tokenize(b, kind, opts);
    let i = 0,
      j = 0,
      ai = 0,
      bj = 0,
      added = 0,
      removed = 0,
      coarse = false;
    const spans = [];
    function push(change, x, y) {
      const last = spans.at(-1);
      if (last && last.change === change) {
        last.a += x;
        last.b += y;
      } else spans.push({ change, a: x, b: y, start: ai, offset: bj });
      ai += x.length;
      bj += y.length;
    }
    // Bound Myers search on unrelated or very heavily edited inputs.
    let ops = jsdiff.diffArrays(A.keys, B.keys, { maxEditLength: 1500 });
    if (!ops) {
      coarse = true;
      const n = A.keys.length,
        m = B.keys.length;
      let p = 0,
        s = 0;
      while (p < Math.min(n, m) && A.keys[p] === B.keys[p]) p++;
      while (s < Math.min(n, m) - p && A.keys[n - 1 - s] === B.keys[m - 1 - s]) s++;
      ops = [
        { count: p },
        { count: n - p - s, removed: true },
        { count: m - p - s, added: true },
        { count: s },
      ];
    }
    for (const op of ops) {
      if (!op.count) continue;
      const ni = i + (op.added ? 0 : op.count),
        nj = j + (op.removed ? 0 : op.count);
      if (op.added) added += kind === 'word' ? B.words[nj] - B.words[j] : op.count;
      if (op.removed) removed += kind === 'word' ? A.words[ni] - A.words[i] : op.count;
      push(!!(op.added || op.removed), a.slice(A.ends[i], A.ends[ni]), b.slice(B.ends[j], B.ends[nj]));
      i = ni;
      j = nj;
    }
    if (ai < a.length || bj < b.length) push(false, a.slice(ai), b.slice(bj));
    return { spans, added, removed, coarse };
  }
  function compare(a, b, opts = {}) {
    const kind = opts.unit || 'word';
    const normalized = (t) => {
      if (opts.eol) t = t.replace(breaks, '\n');
      return opts.spaces ? t.replace(horizontal, '') : t;
    };
    if (a === b || normalized(a) === normalized(b))
      return {
        spans: [{ change: false, a, b, start: 0, offset: 0 }],
        added: 0,
        removed: 0,
        plus: 0,
        minus: 0,
        sections: 0,
      };
    const word = diff(a, b, 'word', opts),
      line = diff(a, b, 'line', opts);
    const out = kind === 'word' ? word : kind === 'line' ? line : diff(a, b, kind, opts);
    let sections = 0;
    for (const span of out.spans) if (span.change) span.id = sections++;
    return {
      spans: out.spans,
      added: word.added,
      removed: word.removed,
      plus: line.added,
      minus: line.removed,
      sections,
      coarse: out.coarse || word.coarse || line.coarse,
    };
  }
  function merge(spans, rejected) {
    return spans.map((s) => (s.change && rejected.has(s.id) ? s.a : s.b)).join('');
  }
  // Exact range tracking. Check both alignment and changes of order relative to unique lines.
  function warnings(a, b, ranges) {
    if (!ranges.length || a === b) return [];
    const exact = diff(a, b, 'character', {}).spans;
    const anchors = [];
    const lines = (t) => {
      const map = new Map();
      for (const m of t.matchAll(/[^\n\r]+/g)) map.set(m[0], map.has(m[0]) ? -1 : m.index);
      return map;
    };
    const oldLines = lines(a),
      newLines = lines(b);
    for (const [k, pos] of oldLines)
      if (pos >= 0 && newLines.get(k) >= 0) anchors.push([pos, newLines.get(k)]);
    // Unique words can act as anchors even within one line.
    function wordPositions(t) {
      const map = new Map();
      for (const x of segment.word.segment(t))
        if (x.isWordLike) map.set(x.segment, map.has(x.segment) ? -1 : x.index);
      return map;
    }
    const before = wordPositions(a),
      after = wordPositions(b);
    for (const [k, pos] of before) if (pos >= 0 && after.get(k) >= 0) anchors.push([pos, after.get(k)]);
    return ranges
      .filter(([start, end]) => {
        const s = exact.find((x) => !x.change && x.start <= start && x.start + x.a.length >= end);
        if (!s) return true;
        const dest = s.offset + start - s.start;
        return anchors.some(
          ([old, now]) => (old < start && now >= dest + end - start) || (old >= end && now < dest),
        );
      })
      .map(([start, end]) => a.slice(start, end));
  }
  scope.Engine = { compare, merge, warnings };
  if (typeof module !== 'undefined') module.exports = scope.Engine;
})(globalThis);

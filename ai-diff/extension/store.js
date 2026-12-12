const defaults = {
  theme: 'system',
  mode: 'split',
  unit: 'word',
  spaces: false,
  smart: true,
  eol: true,
  platforms: ['ChatGPT', 'Claude', 'Gemini'],
};
async function settings() {
  return { ...defaults, ...(await chrome.storage.local.get('settings')).settings };
}
function theme(value) {
  document.documentElement.dataset.theme = value;
}
const DB = (() => {
  const opened = new Promise((resolve, reject) => {
    const request = indexedDB.open('ai-diff', 1);
    request.onupgradeneeded = () => {
      for (const name of ['docs', 'versions']) request.result.createObjectStore(name, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const uid = () => crypto.randomUUID();
  const now = () => new Date().toISOString();
  async function transaction(write, fn) {
    const db = await opened;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['docs', 'versions'], write ? 'readwrite' : 'readonly');
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || Error('Could not complete the operation.'));
      const run = async () => {
        try {
          result = await fn(
            ...['docs', 'versions'].map((name) => {
              const s = tx.objectStore(name);
              const read = (request) =>
                new Promise((ok, no) => {
                  request.onsuccess = () => ok(request.result);
                  request.onerror = () => no(request.error);
                });
              return {
                get: (id) => read(s.get(id)),
                all: () => read(s.getAll()),
                put: (v) => s.put(v),
                del: (id) => s.delete(id),
                clear: () => s.clear(),
              };
            }),
          );
        } catch (error) {
          reject(error);
          try {
            tx.abort();
          } catch {}
        }
      };
      run();
    });
  }
  const ensure = (cond, msg = 'Document or version no longer exists.') => {
    if (!cond) throw Error(msg);
  };
  const list = () => transaction(false, (d) => d.all());
  const get = (id) =>
    transaction(false, async (d, v) => {
      const doc = await d.get(id);
      ensure(doc);
      return { ...doc, versions: await Promise.all(doc.ids.map((key) => v.get(key))) };
    });
  function mutate(id, fn) {
    return transaction(true, async (d, v) => {
      const time = now();
      const doc = id
        ? await d.get(id)
        : { id: uid(), createdAt: time, ids: [], next: 1, finalVersionId: null };
      ensure(doc);
      await fn(doc, v);
      doc.updatedAt = time;
      const last = doc.ids.length ? await v.get(doc.ids.at(-1)) : null;
      doc.latest = last
        ? { title: last.title, createdAt: last.createdAt, sourcePlatform: last.sourcePlatform }
        : null;
      d.put(doc);
      return doc.id;
    });
  }
  const save = (id, title, items) =>
    mutate(id, (doc, v) => {
      if (!id) doc.title = title.trim() || 'Untitled document';
      for (const x of items) {
        const versionNumber = doc.next++,
          key = uid();
        doc.ids.push(key);
        v.put({
          id: key,
          documentId: doc.id,
          versionNumber,
          title: x.title?.trim() || 'Version ' + versionNumber,
          content: x.content,
          createdAt: now(),
          sourcePlatform: x.sourcePlatform || 'Manual',
          sourceUrl: x.sourceUrl || '',
          sourceTitle: x.sourceTitle || '',
          note: x.note || '',
          contentType: 'text/plain',
          ranges: x.ranges || [],
        });
      }
    });
  const change = (id, key, op, values) =>
    mutate(id, async (doc, v) => {
      if (op === 'rename') {
        doc.title = values;
        return;
      }
      ensure(doc.ids.includes(key));
      if (op === 'final') {
        doc.finalVersionId = doc.finalVersionId === key ? null : key;
        return;
      }
      if (op === 'delete') {
        if (doc.finalVersionId === key) doc.finalVersionId = null;
        doc.ids = doc.ids.filter((x) => x !== key);
        v.del(key);
        return;
      }
      const version = await v.get(key);
      if (op === 'edit') {
        version.title = values.title;
        version.note = values.note;
      }
      if (op === 'protect') version.ranges = values;
      v.put(version);
    });
  const remove = (id) =>
    transaction(true, async (d, v) => {
      const doc = await d.get(id);
      ensure(doc);
      for (const key of doc.ids) v.del(key);
      d.del(id);
    });
  const clear = () =>
    transaction(true, (d, v) => {
      d.clear();
      v.clear();
    });
  const backup = () =>
    transaction(false, async (d, v) => ({
      format: 'AI Diff 1',
      documents: await d.all(),
      versions: await v.all(),
    }));
  // Imports are atomic and always receive fresh IDs. Rebuild cached metadata.
  function restore(data) {
    const valid = (test) => ensure(test, 'Invalid AI Diff backup.');
    const str = (x) => typeof x === 'string';
    const time = (x) => str(x) && Number.isFinite(Date.parse(x));
    valid(data?.format === 'AI Diff 1' && Array.isArray(data.documents) && Array.isArray(data.versions));
    const byId = new Map(data.versions.map((x) => [x.id, x]));
    valid(byId.size === data.versions.length);
    return transaction(true, (d, v) => {
      for (const doc of data.documents) {
        valid(
          str(doc.title) &&
            str(doc.id) &&
            time(doc.createdAt) &&
            time(doc.updatedAt) &&
            Array.isArray(doc.ids),
        );
        const id = uid(),
          ids = [];
        let latest = null,
          finalVersionId = null,
          last = 0;
        for (const key of doc.ids) {
          const x = byId.get(key);
          valid(
            str(key) &&
              x &&
              x.documentId === doc.id &&
              Number.isSafeInteger(x.versionNumber) &&
              x.versionNumber > last &&
              [x.content, x.title, x.note, x.sourcePlatform, x.sourceUrl, x.sourceTitle].every(str) &&
              time(x.createdAt) &&
              Array.isArray(x.ranges) &&
              x.ranges.every(
                (r) =>
                  Array.isArray(r) &&
                  r.length === 2 &&
                  r.every(Number.isInteger) &&
                  r[0] >= 0 &&
                  r[0] < r[1] &&
                  r[1] <= x.content.length,
              ),
          );
          last = x.versionNumber;
          byId.delete(key);
          const newKey = uid();
          ids.push(newKey);
          if (doc.finalVersionId === key) finalVersionId = newKey;
          latest = { title: x.title, createdAt: x.createdAt, sourcePlatform: x.sourcePlatform };
          v.put({
            ...latest,
            id: newKey,
            documentId: id,
            versionNumber: last,
            content: x.content,
            note: x.note,
            contentType: 'text/plain',
            sourceUrl: x.sourceUrl,
            sourceTitle: x.sourceTitle,
            ranges: x.ranges,
          });
        }
        valid(
          (!doc.finalVersionId || finalVersionId) &&
            Number.isSafeInteger(doc.next) &&
            doc.next > last &&
            doc.next < Number.MAX_SAFE_INTEGER,
        );
        d.put({
          id,
          ids,
          latest,
          finalVersionId,
          title: doc.title,
          next: doc.next,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        });
      }
      valid(!byId.size);
    });
  }
  return { list, get, save, change, remove, clear, backup, restore };
})();

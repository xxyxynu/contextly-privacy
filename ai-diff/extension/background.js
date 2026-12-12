const base = chrome.runtime.getURL('app.html');
const platforms = {
  'https://chatgpt.com': 'ChatGPT',
  'https://claude.ai': 'Claude',
  'https://gemini.google.com': 'Gemini',
};
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const side of ['Original', 'Modified'])
      chrome.contextMenus.create({
        id: side,
        title: 'Set as ' + side + ' Text',
        contexts: ['selection'],
      });
  });
});
async function deliver(payload) {
  const token = 'inbox-' + crypto.randomUUID();
  await chrome.storage.session.set({ [token]: payload });
  try {
    await chrome.tabs.create({ url: base + '#' + token });
  } catch (error) {
    await chrome.storage.session.remove(token);
    throw error;
  }
}
let queue = Promise.resolve();
async function selection(info) {
  const key = info.menuItemId;
  if (!['Original', 'Modified'].includes(key) || !info.selectionText) return;
  const { clip = {} } = await chrome.storage.session.get('clip');
  clip[key] = info.selectionText;
  if (clip.Original && clip.Modified) {
    await deliver({ action: 'pair', ...clip });
    await chrome.storage.session.remove('clip');
  } else {
    await chrome.storage.session.set({ clip });
    await chrome.action.setBadgeBackgroundColor({ color: '#6046e8' });
    await chrome.action.setBadgeText({ text: key[0] });
    return;
  }
  await chrome.action.setBadgeText({ text: '' });
}
chrome.contextMenus.onClicked.addListener((info) => {
  queue = queue.catch(() => {}).then(() => selection(info));
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    !sender.tab ||
    sender.id !== chrome.runtime.id ||
    !['save', 'compare', 'previous', 'merged'].includes(msg.action)
  )
    return;
  const url = new URL(sender.url),
    platform = platforms[url.origin];
  if (!platform || typeof msg.content !== 'string' || !msg.content.trim()) return;
  (async () => {
    const { settings } = await chrome.storage.local.get('settings');
    if (settings && !settings.platforms.includes(platform)) throw Error('Integration disabled.');
    const source = new URL(msg.href || sender.url);
    if (source.origin !== url.origin) throw Error('Source mismatch.');
    if (msg.action === 'previous' && (typeof msg.original !== 'string' || !msg.original.trim()))
      throw Error('Missing original.');
    await deliver({
      ...(msg.action === 'previous' ? { original: msg.original } : {}),
      action: msg.action === 'merged' ? 'save' : msg.action,
      content: msg.content,
      sourcePlatform: msg.action === 'merged' ? platform + ' · Merge' : platform,
      sourceUrl: source.href,
      sourceTitle: String(msg.title || ''),
    });
  })().then(
    () => reply({ ok: true }),
    () => reply({ ok: false }),
  );
  return true;
});

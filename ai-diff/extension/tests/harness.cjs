const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..'),
  base = 'https://aidiff.test/';
async function launch(profile = '') {
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME || undefined,
    args: JSON.parse(process.env.SHELL_FLAGS || '[]'),
    viewport: { width: 1380, height: 880 },
  });
  const errors = [],
    messages = [],
    clipboard = [];
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.origin === 'https://aidiff.test') {
      const file = path.resolve(root, '.' + u.pathname);
      if (file.startsWith(root + path.sep) && fs.existsSync(file)) return route.fulfill({ path: file });
    }
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
    });
  });
  await context.exposeBinding('message', (_, x) => messages.push(x));
  await context.exposeBinding('writeClip', (_, x) => clipboard.push(x));
  await context.addInitScript(() => {
    const listeners = [];
    function area(store) {
      return {
        async get(key) {
          return { [key]: JSON.parse(store.getItem(key) || 'null') ?? undefined };
        },
        async set(items) {
          for (const [key, value] of Object.entries(items)) {
            store.setItem(key, JSON.stringify(value));
            listeners.forEach((fn) => fn({ [key]: { newValue: value } }, 'local'));
          }
        },
        async remove(key) {
          store.removeItem(key);
        },
        async clear() {
          store.clear();
        },
      };
    }
    const api = {
      storage: {
        local: area(localStorage),
        session: area(sessionStorage),
        onChanged: { addListener: (f) => listeners.push(f) },
      },
      runtime: {
        id: 'test',
        getURL: (path) => location.origin + '/' + path,
        sendMessage: async (x) => {
          await message(x);
          return { ok: true };
        },
      },
      action: { setBadgeText: async () => {} },
      tabs: { create: async (x) => message(x) },
    };
    window.chrome = window.chrome || {};
    Object.assign(window.chrome, api);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: writeClip } });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(4500);
  return { context, page, base, errors, messages, clipboard };
}
module.exports = { launch, root, base };

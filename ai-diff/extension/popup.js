(async () => {
  const go = (route) => chrome.tabs.create({ url: chrome.runtime.getURL('app.html#' + route) });
  theme((await settings()).theme);
  const docs = sorted(await DB.list()),
    list = div('list'),
    q = input('Search documents', '', 'search');
  const latest = docs
    .filter((d) => d.latest)
    .sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt))[0];
  const item = (d, recent = false) =>
    btn(
      div(
        'grow',
        el('strong', 'cut', d.title),
        div(
          'sub cut',
          d.latest
            ? recent
              ? d.latest.title + ' · ' + when(d.latest.createdAt)
              : d.latest.sourcePlatform +
                ' · ' +
                d.ids.length +
                ' versions' +
                (d.finalVersionId ? ' · Final' : '')
            : 'No versions',
        ),
      ),
      () => go('doc/' + d.id),
      'doc',
      'item',
    );
  function render() {
    list.replaceChildren(...searchDocs(docs, q.value).map((d) => item(d)));
    if (!list.childElementCount)
      list.append(
        div(
          'sub empty',
          docs.length ? 'No matching documents' : 'Your saved versions will appear here.',
        ),
      );
  }
  q.oninput = render;
  render();
  const { clip } = await chrome.storage.session.get('clip');
  const clear = async () => {
    await chrome.storage.session.remove('clip');
    await chrome.action.setBadgeText({ text: '' });
    location.reload();
  };
  $('#app').append(
    row(
      brand(),
      gap(),
      ib('gear', 'Settings', () => go('settings')),
    ),
    btn('Quick Compare', () => go('quick'), 'compare', 'primary full'),
    ...(clip
      ? [
          row(
            'Selection ready',
            btn('Open', () => go('selection')),
            ib('close', 'Clear selection', clear),
          ),
        ]
      : []),
    ...(latest ? [div('caption', 'Latest version'), item(latest, true)] : []),
    div('caption', 'Saved documents'),
    q,
    list,
    btn('Open library', () => go('library'), 'library', 'full'),
  );
})();

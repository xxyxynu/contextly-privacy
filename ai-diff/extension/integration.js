(() => {
  const site = globalThis.aiAdapter;
  let smart = true;
  const controls = new WeakMap();
  let active = false,
    timer;
  const marker = 'data-ai-diff-tools';
  function extract(node) {
    const blocks = [...node.querySelectorAll(site.body)].filter(
      (b) => !b.parentElement.closest(site.body) || !node.contains(b.parentElement.closest(site.body)),
    );
    const parts = blocks.length ? blocks : [node];
    return parts
      .map((part) => {
        const clone = document.createElement('div');
        // Construct text/layout nodes only. Never attach copied site markup or resources.
        const allowed = new Set(
          'P DIV UL OL LI PRE CODE H1 H2 H3 H4 H5 H6 BR BLOCKQUOTE TABLE THEAD TBODY TR TD TH'.split(
            ' ',
          ),
        );
        function copyText(from, to) {
          for (const item of from.childNodes) {
            if (item.nodeType === 3) {
              to.append(item.data);
              continue;
            }
            if (
              item.nodeType !== 1 ||
              item.matches(
                'script,style,button,svg,nav,textarea,template,iframe,[role=button],[aria-hidden=true],[hidden],[' +
                  marker +
                  ']',
              )
            )
              continue;
            const child = document.createElement(allowed.has(item.tagName) ? item.tagName : 'span');
            to.append(child);
            if (item.tagName === 'PRE' && item.querySelector('code')) {
              child.textContent = item.querySelector('code').textContent;
            } else copyText(item, child);
          }
        }
        copyText(part, clone);
        // innerText on a rendered clone retains paragraph breaks and code indentation.
        const box = document.createElement('div');
        box.style.cssText =
          'position:fixed;inset:0 auto auto -200vw;width:90vw;opacity:0;pointer-events:none;white-space:pre-wrap';
        box.append(clone);
        document.body.append(box);
        try {
          return clone.innerText;
        } finally {
          box.remove();
        }
      })
      .join('\n\n');
  }
  function messages() {
    return [...document.querySelectorAll(site.messages)].filter(
      (node) =>
        !node.closest(
          '[data-message-author-role="user"], [data-testid="user-message"],[hidden],[aria-hidden=true]',
        ) &&
        !node.parentElement.closest(site.messages) &&
        node.getClientRects().length > 0,
    );
  }
  function inject(node) {
    const shell = document.createElement('div');
    shell.setAttribute(marker, '');
    const root = shell.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent =
      ':host{display:block;clear:both;margin:6px 0;color:inherit}button{background:transparent;color:inherit;opacity:.78;font:500 12px/22px system-ui;cursor:pointer;border:1px solid transparent;padding:1px 8px;border-radius:7px}button:hover{border-color:#9588ef;background:#8570ec18;opacity:1}button:disabled{opacity:.45;cursor:wait}span{font:12px system-ui}';
    root.append(style);
    const note = document.createElement('span');
    const panel = document.createElement('div');
    const transfer = (action, content, original) => {
      if (
        !active ||
        !node.isConnected ||
        document.querySelector(site.busy) ||
        controls.get(shell)?.url !== location.href
      )
        return Promise.resolve({ ok: false });
      return chrome.runtime.sendMessage({
        action,
        content,
        ...(action === 'previous' ? { original } : {}),
        title: document.title,
        href: location.href,
      });
    };
    let prevButton;
    for (const [label, action] of [
      ['＋ Save Version', 'save'],
      ['⇄ Compare saved', 'compare'],
      ['Compare previous', 'previous'],
    ]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.type = 'button';
      if (action === 'previous') {
        prevButton = b;
        b.title = 'Compare with the preceding visible assistant reply, without saving';
      }
      b.onclick = async (event) => {
        if (
          !event.isTrusted ||
          !active ||
          !node.isConnected ||
          document.querySelector(site.busy) ||
          controls.get(shell)?.url !== location.href
        )
          return;
        b.disabled = true;
        try {
          const content = extract(node);
          if (!content.trim()) {
            note.textContent = 'No text found. Use Quick Compare.';
            return;
          }
          note.textContent = '';
          let original;
          if (action === 'previous') {
            const nodes = messages(),
              idx = nodes.indexOf(node);
            if (idx <= 0) {
              note.textContent = 'Previous answer is no longer available.';
              return;
            }
            original = extract(nodes[idx - 1]);
            if (!original.trim()) {
              note.textContent = 'No previous text found.';
              return;
            }
            if (content.length + original.length <= 16000) {
              aiInline(panel, original, content, smart, transfer);
              return;
            }
          }
          const res = await transfer(action, content, original);
          note.textContent = res?.ok ? '' : 'Could not open. Use Quick Compare.';
        } catch {
          note.textContent = 'Refresh this page or use Quick Compare.';
        } finally {
          b.disabled = false;
        }
      };
      root.append(b);
    }
    root.append(note, panel);
    controls.set(shell, { prevButton, panel, url: location.href });
    node.append(shell);
  }
  function refresh() {
    if (!chrome.runtime?.id) {
      observer.disconnect();
      return;
    }
    const busy = !!document.querySelector(site.busy);
    const nodes = active ? messages() : [];
    const set = new Set(nodes);
    document.querySelectorAll('[' + marker + ']').forEach((shell) => {
      if (!set.has(shell.parentElement) || !controls.has(shell)) shell.remove();
      else {
        shell.style.display = busy ? 'none' : 'block';
        if (busy) controls.get(shell).panel.replaceChildren();
      }
    });
    if (!active || busy) return;
    nodes.forEach((node, index) => {
      let shell = node.querySelector(':scope > [' + marker + ']');
      if (!shell) {
        inject(node);
        shell = node.querySelector(':scope > [' + marker + ']');
      }
      const tools = controls.get(shell);
      if (!tools) return;
      const previous = nodes[index - 1];
      if (tools.url !== location.href || tools.previous !== previous) tools.panel.replaceChildren();
      tools.url = location.href;
      tools.previous = previous;
      tools.prevButton.hidden = !previous;
    });
  }
  const observer = new MutationObserver(() => {
    if (!timer)
      timer = setTimeout(() => {
        timer = null;
        refresh();
      }, 220);
  });
  function configure(value) {
    smart = value?.smart !== false;
    active = !value || value.platforms.includes(site.name);
    observer.disconnect();
    if (active)
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-is-streaming', 'data-message-author-role', 'class', 'aria-label'],
      });
    refresh();
  }
  chrome.storage.local.get('settings').then((x) => configure(x.settings));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) configure(changes.settings.newValue);
  });
})();

globalThis.aiAdapter = {
  name: 'ChatGPT',
  messages: '[data-message-author-role="assistant"]',
  body: '.markdown, [data-message-content]',
  busy: '[data-testid="stop-button"], button[aria-label^="Stop generating"], .result-streaming, [data-is-streaming="true"]',
};

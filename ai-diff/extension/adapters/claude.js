globalThis.aiAdapter = {
  name: 'Claude',
  messages: '[data-is-streaming="false"], [data-testid="assistant-message"], .font-claude-response',
  body: '.standard-markdown, .font-claude-response, .prose',
  busy: '[data-is-streaming="true"], button[aria-label*="Stop response"], button[aria-label*="Stop generating"]',
};

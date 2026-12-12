globalThis.aiAdapter = {
  name: 'Gemini',
  messages: 'model-response, [data-test-id="model-response"]',
  body: 'message-content, .markdown, .model-response-text',
  busy: 'stop-icon, .loading-indicator, button[aria-label*="Stop response"], [data-is-streaming="true"]',
};

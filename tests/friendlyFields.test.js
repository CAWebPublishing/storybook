import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('friendly editor renders array items as independently collapsible sections', async (t) => {
  const server = await createServer({
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  t.after(() => server.close());
  const { default: FriendlyFields } = await server.ssrLoadModule('/src/components/FriendlyFields.jsx');
  const values = { items: [{ label: 'First link' }, { label: 'Second link' }] };
  const attributes = {
    items: {
      label: 'Menu items',
      type: 'array',
      control: 'object',
      fields: { label: { label: 'Label', type: 'string', control: 'text' } },
    },
  };
  const markup = renderToStaticMarkup(React.createElement(FriendlyFields, {
    values, attributes, project: {}, onChange() {}, onError() {},
  }));
  assert.equal((markup.match(/<details\b/g) || []).length, 2);
  assert.equal((markup.match(/<details\b[^>]*\bopen(?:="")?/g) || []).length, 0);
  assert.match(markup, /<summary class="h6">Item 1: First link<\/summary>/);
  assert.match(markup, /<summary class="h6">Item 2: Second link<\/summary>/);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transform } from 'esbuild';

/** Compile the picker with controllable search state for interaction tests. */
async function pickerHarness(props) {
  let query = '';
  const source = fs.readFileSync(new URL('../src/components/IconPicker.jsx', import.meta.url), 'utf8')
    .replace("import React, { useState } from 'react';", '')
    .replace('export default function', 'function');
  const { code } = await transform(source, { loader: 'jsx', jsx: 'transform' });
  const Picker = Function('React', 'useState', `${code}\nreturn IconPicker;`)(
    React, () => [query, (value) => { query = value; }],
  );
  /** Find React elements without executing their handlers or rendering nested components. */
  const find = (node, predicate) => {
    if (!React.isValidElement(node)) return [];
    return [...(predicate(node) ? [node] : []),
      ...React.Children.toArray(node.props.children).flatMap((child) => find(child, predicate))];
  };
  return { render: () => Picker(props), find };
}

const icons = [
  { name: 'home', label: 'Home', tags: ['house'] },
  { name: 'search', label: 'Find' },
];

test('generic picker searches names, labels, and tags and saves only the icon name', async () => {
  const changes = [];
  const app = await pickerHarness({
    icons, value: 'home', onChange: (name) => changes.push(name),
    renderIcon: (icon) => React.createElement('span', { className: `library-${icon.name}` }),
  });
  const buttons = () => app.find(app.render(), (node) => node.type === 'button' && node.props['aria-pressed'] !== undefined);
  assert.equal(buttons().length, 2);
  assert.equal(buttons()[0].props['aria-pressed'], true);
  for (const [query, name] of [['HOUSE', 'home'], ['Find', 'search'], ['search', 'search']]) {
    app.find(app.render(), (node) => node.type === 'input')[0].props.onChange({ target: { value: query } });
    assert.deepEqual(buttons().map((button) => button.props['aria-label']), [name === 'home' ? 'Home' : 'Find']);
    buttons()[0].props.onClick();
    assert.equal(changes.at(-1), name);
  }
  app.find(app.render(), (node) => node.type === 'button' && node.props.children === 'Clear icon')[0].props.onClick();
  assert.equal(changes.at(-1), '');
  app.find(app.render(), (node) => node.type === 'input')[0].props.onChange({ target: { value: 'absent' } });
  assert.equal(buttons().length, 0);
  assert.match(renderToStaticMarkup(app.render()), /No matching icons/);
});

test('generic picker supports custom previews, disabled editing, and empty catalogs', async () => {
  const app = await pickerHarness({
    icons, value: 'home', disabled: true, onChange: () => assert.fail('Must not select'),
    renderIcon: (icon) => React.createElement('svg', { 'data-icon': icon.name }),
  });
  const tree = app.render();
  assert.equal(tree.props.disabled, true);
  assert.ok(app.find(tree, (node) => node.type === 'button').every((button) => button.props.disabled));
  const html = renderToStaticMarkup(tree);
  assert.match(html, /data-icon="home"/);
  assert.match(html, /aria-pressed="true"/);
  const empty = await pickerHarness({ icons: [], onChange() {}, renderIcon: () => null });
  assert.match(renderToStaticMarkup(empty.render()), /No icons available/);
});

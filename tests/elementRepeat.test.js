import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import test from 'node:test';
import { transformSync } from '@babel/core';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { previewableElements, validateNode } from '../src/addons/element-builder/enforcement.js';
import { previewHtml, previewJsx } from '../src/addons/element-builder/treeModel.js';
import { registerElementsMiddleware, renderElementsToJsx, renderNodeToHtml } from '../src/utils/elementsApi.js';
import { itemContent, itemValue, repeatItems } from '../src/utils/itemBindings.js';

const attributes = {
  settingsLinks: { type: 'array' },
  prefix: { type: 'string' },
};
const defaults = {
  prefix: 'Default',
  settingsLinks: [
    { label: 'Docs & help', href: '/docs', external: true },
    { label: 'Contact', href: '/contact', external: false },
  ],
};
const elements = [{
  id: 'root', tag: 'div', attrs: { classnames: ['settings-links'] }, children: [{
    id: 'link', tag: 'a', repeat: 'settingsLinks', bind: 'item.label',
    htmlAttrs: {
      href: '{{item.href}}', title: '{{prefix}}: {{item.label}}',
      target: { attr: 'item.external', when: true, value: '_blank' },
      rel: { attr: 'item.external', when: true, value: 'noopener noreferrer' },
    },
    children: [{
      id: 'icon', tag: 'span', text: ' (external)',
      visibility: { attr: 'item.external', when: true }, children: [],
    }],
  }],
}];

/** Compile generated JSX with its real repeat helper and default values. */
function component(source) {
  const stripped = source.replace(/^import .*;\n/gm, '').replace(/^export default /m, '');
  const { code } = transformSync(stripped, {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  return Function('React', 'defaultAttributes', '__CawebRepeatFragment', '__cawebRepeatItems',
    '__cawebItemValue', '__cawebItemContent',
    `${code}\nreturn UtilityHeader;`)(React, defaults, React.Fragment, repeatItems, itemValue, itemContent);
}

test('repeat bindings validate array sources and item scope', () => {
  assert.equal(validateNode(elements[0], 'root', attributes, defaults), null);
  assert.deepEqual(previewableElements(elements, attributes, defaults)[0].children[0].children[0].visibility,
    { attr: 'item.external', when: true });
  assert.match(validateNode({ tag: 'a', bind: 'item.label' }, 'root', attributes), /invalid repeat item/);
  assert.match(validateNode({ tag: 'div', repeat: 'prefix' }, 'root', attributes), /type array/);
  assert.match(validateNode({ tag: 'div', repeat: 'settingsLinks', children: [
    { tag: 'a', repeat: 'settingsLinks' },
  ] }, 'root', attributes), /nested repeats/);
  assert.match(validateNode({ tag: 'div', repeat: 'settingsLinks', children: [
    { tag: 'span', text: '{{item.constructor}}' },
  ] }, 'root', attributes), /invalid repeat item/);
  assert.match(validateNode({ tag: 'a', repeat: 'settingsLinks', htmlAttrs: {
    target: { attr: 'item.external', value: '_blank' },
  } }, 'root', attributes), /requires when or notWhen/);
  assert.throws(() => repeatItems({ settingsLinks: 'invalid' }, 'settingsLinks'), /must be an array/);
  assert.throws(() => repeatItems({ settingsLinks: ['invalid'] }, 'settingsLinks'), /must contain objects/);
});

test('repeat renders current values in previews and JSX but snapshots defaults in HTML', () => {
  const html = renderNodeToHtml(elements[0], 0, attributes, {}, [], defaults);
  assert.match(html, /href="\/docs" title="Default: Docs &amp; help" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /href="\/contact" title="Default: Contact">/);
  assert.equal((html.match(/\(external\)/g) || []).length, 1);
  const current = { prefix: 'Current', settingsLinks: [{ label: 'New', href: '/new', external: true }] };
  const preview = previewHtml(elements, current, 0, attributes);
  assert.match(preview, /href="\/new" title="Current: New" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(preview, /\/docs|\/contact/);
  for (const source of [renderElementsToJsx('utility-header', elements, attributes), previewJsx('utility-header', elements, attributes, current)]) {
    const render = (props) => renderToStaticMarkup(React.createElement(component(source), props));
    assert.match(render({}), /href="\/docs"/);
    assert.match(render(current), /href="\/new" title="Current: New" target="_blank" rel="noopener noreferrer"/);
    assert.match(render({ settingsLinks: [{ label: 'Count', href: '/count', external: false }] }),
      /href="\/count" title="Default: Count">Count/);
    assert.doesNotMatch(render({ settingsLinks: [] }), /<a/);
    assert.throws(() => render({ settingsLinks: 'invalid' }), /must be an array/);
    assert.throws(() => render({ settingsLinks: [{ label: true }] }), /must be text or a number/);
  }
  const withFallback = structuredClone(elements);
  withFallback[0].children[0].text = 'Fallback';
  const numeric = { settingsLinks: [{ label: 0, href: '/zero', external: false }] };
  assert.match(previewHtml(withFallback, numeric, 0, attributes), />\s*0\s*<\/a>/);
  assert.match(renderToStaticMarkup(React.createElement(component(renderElementsToJsx('utility-header', withFallback, attributes)), numeric)),
    />0<\/a>/);
  assert.throws(() => previewHtml(elements, { settingsLinks: [{ label: 'Bad', href: {} }] }, 0, attributes),
    /must be a scalar value/);
});

test('project arrays repeat read-only values independently of component Controls', () => {
  const tree = structuredClone(elements);
  tree[0].children[0].repeat = 'project.links';
  tree[0].children[0].repeatSource = 'project';
  const project = { links: [{ label: 'Project', href: '/project', external: false }] };
  const args = { prefix: 'Control', 'project.links': [{ label: 'Wrong', href: '/wrong' }] };
  assert.equal(validateNode(tree[0], 'root', attributes, args, false, project), null);
  assert.match(previewHtml(tree, args, 0, attributes, true, project), /\/project/);
  assert.doesNotMatch(previewHtml(tree, args, 0, attributes, true, project), /\/wrong/);
  assert.match(renderNodeToHtml(tree[0], 0, attributes, project, [], args), /\/project/);
  for (const source of [previewJsx('utility-header', tree, attributes, args, project), renderElementsToJsx('utility-header', tree, attributes, project)]) {
    const output = renderToStaticMarkup(React.createElement(component(source), args));
    assert.match(output, /\/project/);
    assert.doesNotMatch(output, /\/wrong/);
  }
  assert.match(validateNode(tree[0], 'root', attributes, args, false, {}), /Unknown project attribute/);
  assert.match(validateNode(tree[0], 'root', attributes, args, false, { links: ['invalid'] }), /must contain objects/);
});

test('nested project arrays repeat in previews and generated output', () => {
  const tree = structuredClone(elements);
  tree[0].children[0].repeat = 'project.google.links';
  tree[0].children[0].repeatSource = 'project';
  const project = { google: { links: [{ label: 'Nested', href: '/nested', external: false }] } };
  const args = { prefix: 'Control' };
  assert.equal(validateNode(tree[0], 'root', attributes, args, false, project), null);
  assert.match(previewHtml(tree, args, 0, attributes, true, project), /\/nested/);
  assert.match(renderNodeToHtml(tree[0], 0, attributes, project, [], args), /\/nested/);
  for (const source of [previewJsx('utility-header', tree, attributes, args, project), renderElementsToJsx('utility-header', tree, attributes, project)]) {
    assert.match(renderToStaticMarkup(React.createElement(component(source), args)), /\/nested/);
  }
});

test('array visibility works with repeated item fields in JSX and default HTML snapshots', () => {
  const node = {
    tag: 'div', repeat: 'settingsLinks', children: [
      { tag: 'span', text: 'Empty', visibility: { attr: 'item.tags', isEmpty: true } },
      { tag: 'i', text: 'Not empty', visibility: { attr: 'item.tags', isNotEmpty: true } },
      { tag: 'b', text: 'Featured', visibility: { attr: 'item.tags', includes: 'featured' } },
    ],
  };
  const values = { settingsLinks: [{ tags: [] }, { tags: ['featured'] }, { tags: null }] };
  assert.equal(validateNode(node, 'root', attributes, values), null);
  const snapshot = renderNodeToHtml(node, 0, attributes, {}, [], values);
  assert.equal((snapshot.match(/Empty/g) || []).length, 1);
  assert.equal((snapshot.match(/Not empty/g) || []).length, 1);
  assert.equal((snapshot.match(/Featured/g) || []).length, 1);
  const html = renderToStaticMarkup(React.createElement(component(renderElementsToJsx('utility-header', [node], attributes)), values));
  assert.equal((html.match(/Empty/g) || []).length, 1);
  assert.equal((html.match(/Not empty/g) || []).length, 1);
  assert.equal((html.match(/Featured/g) || []).length, 1);
});

test('conditional HTML attributes use defaults for saved HTML and current values in JSX', () => {
  const node = { tag: 'a', text: 'Open', htmlAttrs: {
    target: { attr: 'external', when: true, value: '_blank' },
  } };
  const defs = { external: { type: 'boolean' } };
  assert.equal(validateNode(node, 'root', defs), null);
  assert.equal(renderNodeToHtml(node, 0, defs, {}, [], { external: true }), '<a target="_blank">Open</a>');
  assert.equal(renderNodeToHtml(node, 0, defs, {}, [], { external: false }), '<a>Open</a>');
  assert.equal(previewHtml([node], { external: true }, 0, defs), '<a target="_blank">Open</a>');
});

test('saving a repeat snapshots the default array in generated HTML', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-repeat-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/semantics/utility-header');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), JSON.stringify(attributes));
  fs.writeFileSync(path.join(dir, 'default-attributes.json'), JSON.stringify(defaults));
  const routes = {};
  const app = Object.fromEntries(['get', 'post'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }]));
  registerElementsMiddleware(app, { rootDir: root });
  let payload;
  const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
  await routes['post /__caweb/elements'](Readable.from([JSON.stringify({
    componentDir: 'src/semantics/utility-header', elements,
  })]), response);
  assert.equal(response.statusCode, 200, payload.error);
  assert.match(fs.readFileSync(path.join(dir, 'utility-header.html'), 'utf8'), /href="\/docs"/);
  assert.match(fs.readFileSync(path.join(dir, 'utility-header.jsx'), 'utf8'), /__cawebRepeatItems/);
});

test('generated repeat imports bundle and render as a component', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-repeat-bundle-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'default-attributes.json'), JSON.stringify(defaults));
  fs.writeFileSync(path.join(dir, 'styles.scss'), '');
  const result = await build({
    stdin: { contents: renderElementsToJsx('utility-header', elements, attributes), resolveDir: dir, loader: 'jsx' },
    bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
    loader: { '.scss': 'empty' }, external: ['react', 'react/jsx-runtime'],
    alias: { '@caweb/storybook/utils/itemBindings.js': path.resolve(import.meta.dirname, '../src/utils/itemBindings.js') },
  });
  const module = { exports: {} };
  Function('require', 'module', 'exports', result.outputFiles[0].text)(
    createRequire(import.meta.url), module, module.exports
  );
  const html = renderToStaticMarkup(React.createElement(module.exports.default));
  assert.match(html, /href="\/docs".*target="_blank".*Docs &amp; help/);
  assert.match(html, /href="\/contact"[^>]*>Contact/);
});

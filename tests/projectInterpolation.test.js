import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformAsync } from '@babel/core';
import { interpolateWithArgs, reactStyleObject } from '../src/utils/interpolation.js';
import { previewHtml, previewJsx, resolveLiveHtmlAttrs } from '../src/addons/element-builder/treeModel.js';
import { embedProjectHtml, registerElementsMiddleware, renderElementsToJsx, renderNodeToHtml, validateNode } from '../src/utils/elementsApi.js';
import { registerAttributesMiddleware } from '../src/utils/attributesApi.js';
import { buildRenderCallbackPhp } from '../src/addons/divi/utils/php-renderer.js';
import { compileJsxToPhp, jsxPhpHelpers } from '../src/addons/divi/utils/jsx-to-php.js';
import { buildArgs, buildArgTypes, PROJECT_CONDITION_GLOBAL } from '../src/utils/buildArgTypes.js';
import { nestedControls, nestedPrefix, nestedProjectValues } from '../src/utils/nestedComponents.js';
import { findProjectValue, projectValueEntries } from '../src/utils/projectValues.js';
import { repeatProjectItems } from '../src/utils/itemBindings.js';
import { includeConditionalArg } from 'storybook/internal/csf';
import { managerHead, previewHead } from '../src/preset.js';
import { buildSchema, validateAttributesFile } from '../src/schema/attributes.js';

/** Render generated JSX with component args using the same React runtime as previews. */
async function renderJsx(source, args) {
  const code = source.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
  const result = await transformAsync(code, {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const Component = Function('React', 'defaultAttributes', `${result.code}\nreturn Example;`)(React, {});
  return renderToStaticMarkup(React.createElement(Component, args));
}

test('project values remain separate from Controls and render safely across previews and JSX', async () => {
  const project = { logo: 'logo"` ${literal} {{name}} & <.png', count: 0, hidden: false };
  const args = { logo: 'component', project: 'component-project', name: 'Control' };
  const node = {
    tag: 'div',
    attrs: { classnames: ['{{project.logo}}'], id: '{{logo}}-{{project.count}}', style: { opacity: '{{project.count}}' } },
    htmlAttrs: { title: '{{project.logo}} / {{logo}}', hidden: '{{project.hidden}}' },
    text: '{{project}} {{project.logo}} {{name}}',
    children: [],
  };
  assert.equal(interpolateWithArgs('{{project}} {{project.logo}}', args, project), `component-project ${project.logo}`);
  assert.deepEqual(reactStyleObject(node.attrs.style, args, project), { opacity: 0 });
  assert.equal(resolveLiveHtmlAttrs(node.htmlAttrs, args, project).hidden, false);
  const html = previewHtml([node], args, 0, {}, true, project);
  assert.match(html, /id="component-0"/);
  assert.match(html, /opacity: 0/);
  assert.doesNotMatch(html, / hidden/);
  assert.match(html, /&quot;/);
  for (const source of [previewJsx('example', [node], {}, args, project), renderElementsToJsx('example', [node], {}, project)]) {
    const markup = await renderJsx(source, args);
    assert.match(markup, /id="component-0"/);
    assert.match(markup, /opacity:0/);
    assert.match(markup, /component-project/);
    assert.match(markup, /\{\{name\}\}/);
    assert.doesNotMatch(markup, / hidden=/);
  }
  assert.throws(() => interpolateWithArgs('{{project.missing}}', args, project), /Unknown project attribute/);
  assert.throws(() => interpolateWithArgs('{{project.logo}}', args, { logo: {} }), /must be a string/);
});

test('nested project paths are discovered and resolve own values without traversing array items', () => {
  const project = { google: { search: 'cx-id', flags: { enabled: false }, links: [{ label: 'One' }], empty: null }, count: 0 };
  const entries = new Map(projectValueEntries(project));
  assert.equal(entries.get('project.google.search'), 'cx-id');
  assert.equal(entries.get('project.google.flags.enabled'), false);
  assert.equal(entries.get('project.google.empty'), null);
  assert.deepEqual(entries.get('project.google.links'), [{ label: 'One' }]);
  assert.equal(entries.has('project.google.links.0'), false);
  assert.equal(findProjectValue(project, 'project.google.search').value, 'cx-id');
  assert.equal(findProjectValue(project, 'project.google.links.0').found, false);
  assert.equal(findProjectValue(project, 'project.google.search.length').found, false);
  assert.equal(findProjectValue(project, 'project.google.toString').found, false);
  assert.equal(findProjectValue({ 'google.search': 'flat', google: { search: 'nested' } }, 'project.google.search').value, 'flat');
  assert.deepEqual(repeatProjectItems(project, 'project.google.links'), [{ label: 'One' }]);
  assert.deepEqual(nestedProjectValues({ title: { source: 'project', attr: 'project.google.search' } }, project), { title: 'cx-id' });
});

test('nested project bindings work across visibility, attributes, previews, and generated markup', async () => {
  const project = { google: { search: 'cx-123 & <', enabled: true, opacity: 0 } };
  const node = {
    tag: 'p', text: '{{project.google.search}}',
    visibility: { attr: 'project.google.enabled', source: 'project', when: true },
    attrs: {
      classnames: [{ attr: 'project.google.enabled', source: 'project', when: true, class: 'active' }],
      style: { opacity: '{{project.google.opacity}}' },
    },
    htmlAttrs: {
      title: '{{project.google.search}}',
      'data-enabled': { attr: 'project.google.enabled', source: 'project', when: true, value: 'yes' },
    },
    children: [],
  };
  assert.equal(validateNode(node, 'root', {}, {}, false, project), null);
  assert.match(validateNode(node, 'root', {}, {}, false, { google: {} }), /unknown/i);
  assert.equal(interpolateWithArgs('{{project.google.search}}', { 'project.google.search': 'wrong' }, project), 'cx-123 & <');
  assert.deepEqual(reactStyleObject(node.attrs.style, {}, project), { opacity: 0 });
  const outputs = [
    previewHtml([node], {}, 0, {}, true, project),
    embedProjectHtml(renderNodeToHtml(node, 0, {}, project), project),
    await renderJsx(previewJsx('example', [node], {}, {}, project), {}),
    await renderJsx(renderElementsToJsx('example', [node], {}, project), {}),
  ];
  for (const html of outputs) {
    assert.match(html, /cx-123 &amp; &lt;/);
    assert.match(html, /class="active"/);
    assert.match(html, /data-enabled="yes"/);
    assert.match(html, /opacity:\s*0/);
  }
  const types = buildArgTypes({ visible: { type: 'string', if: { arg: 'project.google.enabled', source: 'project', eq: true } } }, {}, project);
  assert.equal(includeConditionalArg(types.visible, {}, { [PROJECT_CONDITION_GLOBAL]: true }), true);
  assert.throws(() => interpolateWithArgs('{{project.google.missing}}', {}, project), /Unknown project attribute/);
});

test('element middleware reads current project values on save and preserves templates', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-bindings-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/example');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), '{}');
  const projectFile = path.join(root, 'attributes.json');
  const nodes = [{ tag: 'div', text: '{{project.logo}} {{name}}', htmlAttrs: { title: '{{project.logo}}' }, children: [] }];
  const routes = {};
  registerElementsMiddleware({
    get: (_url, handler) => { routes.get = handler; },
    post: (_url, handler) => { routes.post = handler; },
  }, { rootDir: root });
  /** Send a request to the registered middleware. */
  const request = async (method, body) => {
    const req = method === 'post' ? Readable.from([JSON.stringify(body)]) : { url: '/?componentDir=src/components/example' };
    let response;
    const res = { setHeader() {}, end: (content) => { response = JSON.parse(content); } };
    await routes[method](req, res);
    return { status: res.statusCode, body: response };
  };
  fs.writeFileSync(projectFile, JSON.stringify({ logo: 'first & {{name}}' }));
  let result = await request('post', { componentDir: 'src/components/example', elements: nodes });
  assert.equal(result.status, 200);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'elements.json'), 'utf8')), nodes);
  assert.match(result.body.html, /first &amp; &#123;&#123;name&#125;&#125; \{\{name\}\}/);
  assert.match(result.body.jsx, /first & \{\{name\}\}/);
  fs.writeFileSync(projectFile, JSON.stringify({ logo: 'second' }));
  result = await request('get');
  assert.equal(result.body.projectAttributes.logo, 'second');
  result = await request('post', { componentDir: 'src/components/example', elements: nodes });
  assert.match(result.body.html, /second/);
  fs.writeFileSync(projectFile, '{}');
  result = await request('post', { componentDir: 'src/components/example', elements: nodes });
  assert.equal(result.status, 500);
  assert.match(result.body.error, /Unknown project attribute/);
  assert.match(fs.readFileSync(path.join(dir, 'example.html'), 'utf8'), /second/);
  fs.writeFileSync(projectFile, '[]');
  result = await request('get');
  assert.equal(result.status, 500);
  assert.match(result.body.error, /must contain a project attribute object/);
});

test('element middleware validates project visibility and snapshots current project values', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-visibility-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/example');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), JSON.stringify({ show: { type: 'boolean' } }));
  const projectFile = path.join(root, 'attributes.json');
  const elements = [{ tag: 'div', htmlAttrs: {
    'data-test': { attr: 'project.enabled', source: 'project', when: true, value: 'active' },
  }, children: [
    { tag: 'span', text: 'Project', visibility: { attr: 'project.enabled', source: 'project', when: true }, children: [] },
    { tag: 'b', text: 'Control', visibility: { attr: 'show', when: true }, children: [] },
  ] }];
  const routes = {};
  registerElementsMiddleware({
    get() {}, post: (url, handler) => { routes[url] = handler; },
  }, { rootDir: root });
  /** Submit a saved tree or a nested-reference resolution request. */
  const request = async (url) => {
    const req = Readable.from([JSON.stringify({ componentDir: 'src/components/example', elements })]);
    let body;
    const res = { setHeader() {}, end: (content) => { body = JSON.parse(content); } };
    await routes[url](req, res);
    return { status: res.statusCode, body };
  };
  fs.writeFileSync(projectFile, JSON.stringify({ enabled: true }));
  assert.equal((await request('/__caweb/nested-resolve')).status, 200);
  let result = await request('/__caweb/elements');
  assert.equal(result.status, 200, result.body.error);
  assert.match(result.body.html, /Project/);
  assert.match(result.body.html, /data-test="active"/);
  assert.match(await renderJsx(result.body.jsx, { show: true }), /Project/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'elements.json'), 'utf8')), elements);
  fs.writeFileSync(projectFile, JSON.stringify({ enabled: false }));
  result = await request('/__caweb/elements');
  assert.equal(result.status, 200, result.body.error);
  assert.doesNotMatch(result.body.html, /Project/);
  assert.doesNotMatch(result.body.html, /data-test/);
  assert.match(result.body.html, /Control/);
  assert.doesNotMatch(await renderJsx(result.body.jsx, { show: true }), /Project/);
  assert.match(await renderJsx(result.body.jsx, { show: true }), /Control/);
  fs.writeFileSync(projectFile, '{}');
  assert.equal((await request('/__caweb/nested-resolve')).status, 400);
  result = await request('/__caweb/elements');
  assert.equal(result.status, 400);
  assert.match(result.body.error, /unknown attribute "project.enabled"/i);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'example.html'), 'utf8'), /Project/);
});

test('project-hidden children do not change the saved position of inner text', () => {
  const node = {
    tag: 'div', text: 'Middle', textPosition: 2, children: [
      { tag: 'i', text: 'Hidden', visibility: { attr: 'project.show', source: 'project', when: true } },
      { tag: 'b', text: 'Before' },
      { tag: 'em', text: 'After' },
    ],
  };
  const html = renderNodeToHtml(node, 0, {}, { show: false });
  assert.doesNotMatch(html, /Hidden/);
  assert.ok(html.indexOf('Before') < html.indexOf('Middle'));
  assert.ok(html.indexOf('Middle') < html.indexOf('After'));
});

test('project attributes control conditional HTML attributes across previews and saved output', async () => {
  const node = {
    tag: 'a', text: 'Link',
    htmlAttrs: {
      href: '/page',
      target: { attr: 'project.external', source: 'project', when: true, value: '_blank' },
    },
    children: [],
  };
  const args = { 'project.external': false };
  for (const enabled of [true, false]) {
    const project = { external: enabled };
    const html = previewHtml([node], args, 0, {}, true, project);
    const saved = renderNodeToHtml(node, 0, {}, project);
    assert.equal(html.includes('target="_blank"'), enabled);
    assert.equal(saved.includes('target="_blank"'), enabled);
    assert.equal(resolveLiveHtmlAttrs(node.htmlAttrs, args, project).target === '_blank', enabled);
    for (const jsx of [previewJsx('example', [node], {}, args, project), renderElementsToJsx('example', [node], {}, project)]) {
      assert.equal((await renderJsx(jsx, args)).includes('target="_blank"'), enabled);
    }
  }
});

test('project content and tag bindings remain read-only snapshots and preserve component-name collisions', async () => {
  const project = { heading: 'h2', title: '0 {{component}} & <' };
  const values = { 'project.heading': 'h3', 'project.title': 'Control' };
  const node = {
    tag: 'div', tagBind: 'project.heading', tagBindSource: 'project',
    bind: 'project.title', bindSource: 'project', text: 'Fallback', children: [],
  };
  assert.equal(validateNode(node, 'root', {}, values, false, project), null);
  assert.equal(previewHtml([node], values, 0, {}, true, project), '<h2>0 {{component}} &amp; &lt;</h2>');
  assert.equal(renderNodeToHtml(node, 0, {}, project), '<h2>0 &#123;&#123;component&#125;&#125; &amp; &lt;</h2>');
  for (const jsx of [previewJsx('example', [node], {}, values, project), renderElementsToJsx('example', [node], {}, project)]) {
    assert.match(await renderJsx(jsx, values), /^<h2(?: class="")?>0 \{\{component\}\} &amp; &lt;<\/h2>$/);
  }
  assert.match(validateNode(node, 'root', {}, values, false, { heading: 'h2' }), /Unknown bind project attribute/);
  assert.match(validateNode(node, 'root', {}, values, false, { heading: 'img', title: 'Title' }), /incompatible value/);
});

test('project attributes control class and style rules in saved and live output', async () => {
  const node = {
    tag: 'div', text: 'Example',
    attrs: {
      classnames: ['base', { attr: 'project.theme', source: 'project', when: 'dark', class: 'theme-{{value}}' }],
      style: { opacity: { attr: 'project.enabled', source: 'project', when: true, value: 0.5 } },
    },
    children: [],
  };
  const args = { 'project.theme': 'light', 'project.enabled': false };
  for (const enabled of [true, false]) {
    const project = { theme: enabled ? 'dark' : 'light', enabled };
    assert.equal(validateNode(node, 'root', {}, args, false, project), null);
    const outputs = [
      previewHtml([node], args, 0, {}, true, project),
      renderNodeToHtml(node, 0, {}, project),
      await renderJsx(previewJsx('example', [node], {}, args, project), args),
      await renderJsx(renderElementsToJsx('example', [node], {}, project), args),
    ];
    for (const output of outputs) {
      assert.equal(output.includes('theme-dark'), enabled);
      assert.equal(output.includes('opacity:'), enabled);
    }
  }
  assert.match(validateNode(node, 'root', {}, args, false, {}), /Unknown class rule attribute/);
  const defaultRule = {
    tag: 'div', classBind: 'project.enabled', classBindSource: 'project',
    attrs: { classnames: [{ when: true, class: 'enabled' }] }, children: [],
  };
  assert.equal(validateNode(defaultRule, 'root', {}, args, false, { enabled: true }), null);
  for (const output of [
    previewHtml([defaultRule], args, 0, {}, true, { enabled: true }),
    renderNodeToHtml(defaultRule, 0, {}, { enabled: true }),
    await renderJsx(renderElementsToJsx('example', [defaultRule], {}, { enabled: true }), args),
  ]) assert.match(output, /class="enabled"/);
});

test('attribute middleware saves project-controlled class and style metadata', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-class-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/example');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), '{}');
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify({ theme: 'dark', enabled: true }));
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root });
  const rootAttrs = {
    classnames: [{ attr: 'project.theme', source: 'project', when: 'dark', class: 'dark' }],
    style: { opacity: { attr: 'project.enabled', source: 'project', when: true, value: 0.5 } },
  };
  /** Submit root metadata through the Attribute Builder endpoint. */
  const save = async () => {
    let body;
    const res = { setHeader() {}, end: (content) => { body = JSON.parse(content); } };
    await routes['post /__caweb/attributes'](Readable.from([JSON.stringify({
      componentDir: 'src/components/example', rootAttrs,
    })]), res);
    return { status: res.statusCode, body };
  };
  assert.equal((await save()).status, 200);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'attributes.json'), 'utf8')).attrs, rootAttrs);
  fs.writeFileSync(path.join(root, 'attributes.json'), '{}');
  const result = await save();
  assert.equal(result.status, 400);
  assert.match(result.body.error, /Unknown controlling attribute/);
});

test('attribute middleware and file validation accept nested project conditions and metadata', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-nested-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/example');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'attributes.json');
  fs.writeFileSync(file, '{}');
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify({ google: { search: 'cx-id', enabled: true } }));
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root });
  /** Submit an attribute or root metadata using the development endpoint. */
  const save = async (data) => {
    let body;
    const res = { setHeader() {}, end: (content) => { body = JSON.parse(content); } };
    await routes['post /__caweb/attributes'](Readable.from([JSON.stringify({ componentDir: 'src/components/example', ...data })]), res);
    return { status: res.statusCode, body };
  };
  const definition = { label: 'Title', description: 'Title text', type: 'string',
    if: { arg: 'project.google.enabled', source: 'project', eq: true } };
  assert.equal((await save({ key: 'title', definition, defaultValue: '' })).status, 200);
  const rootAttrs = { classnames: [{ attr: 'project.google.search', source: 'project', when: 'cx-id', class: 'found' }],
    style: { opacity: { attr: 'project.google.enabled', source: 'project', when: true, value: 1 } } };
  assert.equal((await save({ rootAttrs })).status, 200);
  assert.deepEqual(validateAttributesFile(file, { rootDir: root }), []);
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify({ google: {} }));
  const missing = await save({ key: 'other', definition, defaultValue: '' });
  assert.equal(missing.status, 400);
  assert.match(missing.body.error, /Unknown project attribute/);
  assert.ok(validateAttributesFile(file, { rootDir: root }).some((error) => error.includes('project.google.enabled')));
});

test('project attributes control Storybook attribute visibility without becoming Controls', () => {
  const project = { enabled: false, tags: ['featured', { platform: 'web' }], details: { size: 2 }, empty: null };
  const attributes = {
    show: { type: 'string', if: { arg: 'project.enabled', source: 'project', eq: false } },
    hide: { type: 'string', if: { arg: 'project.enabled', source: 'project', truthy: true } },
    member: { type: 'string', if: { arg: 'project.tags', source: 'project', includes: 'featured' } },
    platform: { type: 'string', if: { arg: 'project.tags', source: 'project', includes: 'web' } },
    equal: { type: 'string', if: { arg: 'project.details', source: 'project', eq: { size: 2 } } },
    notEqual: { type: 'string', if: { arg: 'project.details', source: 'project', neq: { size: 3 } } },
    exists: { type: 'string', if: { arg: 'project.empty', source: 'project', exists: true } },
    absent: { type: 'string', if: { arg: 'project.empty', source: 'project', exists: false } },
  };
  const types = buildArgTypes(attributes, {}, project);
  const globals = { [PROJECT_CONDITION_GLOBAL]: true };
  assert.equal(includeConditionalArg(types.show, {}, globals), true);
  assert.equal(includeConditionalArg(types.hide, {}, globals), false);
  assert.equal(includeConditionalArg(types.member, {}, globals), true);
  for (const key of ['platform', 'equal', 'notEqual', 'exists']) assert.equal(includeConditionalArg(types[key], {}, globals), true);
  assert.equal(includeConditionalArg(types.absent, {}, globals), false);
  assert.deepEqual(buildArgs(attributes, {}), {});
  assert.deepEqual(nestedControls({ id: 'one', component: 'child' }, attributes).attributes[`${nestedPrefix('one')}show`].if,
    attributes.show.if);
  assert.throws(() => buildArgTypes(attributes, {}, {}), /Unknown project attribute/);
});

test('manager and preview receive the project snapshot without exposing script tags', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-head-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = { title: '</script><script>unexpected</script>' };
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify(project));
  for (const head of [managerHead('', { rootDir: root }), previewHead('', { rootDir: root })]) {
    assert.equal((head.match(/<script>/g) || []).length, 1);
    const json = head.match(/globalThis\.__CAWEB_STORYBOOK_OPTIONS__=(.*);<\/script>/)[1];
    assert.deepEqual(JSON.parse(json).projectAttributes, project);
  }
});

test('checked-in attribute schema matches project-aware source schema', () => {
  const schema = JSON.parse(fs.readFileSync(new URL('../schemas/attributes.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(schema, buildSchema());
});

test('attribute middleware returns the current project map and reports invalid files', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-attrs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/example');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), '{}');
  const file = path.join(root, 'attributes.json');
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root });
  /** Read the builder metadata through the route. */
  const read = () => {
    let body;
    const res = { setHeader() {}, end: (content) => { body = JSON.parse(content); } };
    routes['get /__caweb/attributes']({ url: '/?componentDir=src/components/example' }, res);
    return { status: res.statusCode, body };
  };
  fs.writeFileSync(file, JSON.stringify({ logo: 'first' }));
  assert.deepEqual(read().body.projectAttributes, { logo: 'first' });
  fs.writeFileSync(file, JSON.stringify({ logo: 'second' }));
  assert.deepEqual(read().body.projectAttributes, { logo: 'second' });
  fs.writeFileSync(file, '[]');
  assert.equal(read().status, 500);
  assert.match(read().body.error, /must contain a project attribute object/);
});

test('Divi HTML export embeds project values without converting component tokens', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-php-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'example.html'), '<p title="{{project.logo}}">{{project.logo}} {{name}}</p>');
  const php = buildRenderCallbackPhp({
    phpNamespace: 'Example', pascalModuleName: 'Example', componentDir: dir,
    componentName: 'example', slug: 'example', allKeys: ['name'],
    projectAttributes: { logo: "logo' & {{name}}" },
  });
  assert.match(php, /esc_html\( 'logo\\' & \{\{name\}\}' \)/);
  assert.match(php, /esc_html\( \$name \)/);
  assert.throws(() => buildRenderCallbackPhp({
    phpNamespace: 'Example', pascalModuleName: 'Example', componentDir: dir,
    componentName: 'example', slug: 'example', allKeys: ['name'],
  }), /Unknown project attribute/);
});

test('Divi HTML export embeds nested project paths', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-nested-php-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'example.html'), '<p title="{{project.google.search}}">{{project.google.search}} {{name}}</p>');
  const php = buildRenderCallbackPhp({
    phpNamespace: 'Example', pascalModuleName: 'Example', componentDir: dir,
    componentName: 'example', slug: 'example', allKeys: ['name'],
    projectAttributes: { google: { search: 'cx-id' } },
  });
  assert.match(php, /esc_html\( 'cx-id' \)/);
  assert.match(php, /esc_html\( \$name \)/);
});

test('Divi export retains the embedded project value from generated JSX', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-jsx-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const node = {
    tag: 'p', text: '{{project.logo}} {{name}}', htmlAttrs: { title: '{{project.logo}}' },
    attrs: { style: { opacity: '{{project.opacity}}', color: '{{color}}' } }, children: [],
  };
  fs.writeFileSync(path.join(dir, 'default-attributes.json'), '{}');
  fs.writeFileSync(path.join(dir, 'example.jsx'), renderElementsToJsx('example', [node], {}, { logo: "project's logo", opacity: 0 }));
  const php = buildRenderCallbackPhp({
    phpNamespace: 'Example', pascalModuleName: 'Example', componentDir: dir,
    componentName: 'example', slug: 'example', jsxFile: 'example.jsx', allKeys: ['name'],
  });
  assert.match(php, /project\\'s logo/);
  assert.match(php, /'name'/);
  assert.match(php, /array_filter/);
  const compiled = compileJsxToPhp(fs.readFileSync(path.join(dir, 'example.jsx'), 'utf8'), {
    componentDir: dir, componentName: 'Example',
  });
  /** Execute the generated render body using lightweight WordPress escaping stubs. */
  const runPhp = (body) => spawnSync('php', [], { encoding: 'utf8', input: `<?php
function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function esc_attr($value) { return esc_html($value); }
class Renderer { ${jsxPhpHelpers}
  public static function render($props) { ${body} return $html; }
}
echo Renderer::render(['name' => 'Control', 'color' => '  ']);
` });
  const result = runPhp(compiled);
  if (result.error?.code === 'ENOENT') {
    t.diagnostic('PHP is unavailable; runtime verification skipped.');
    return;
  }
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /style="opacity: 0;"/);
  assert.doesNotMatch(result.stdout, /color:/);
  assert.match(result.stdout, /project&#039;s logo Control/);
  const emptyStyles = renderElementsToJsx('example', [node], {}, { logo: 'project', opacity: null });
  const emptyResult = runPhp(compileJsxToPhp(emptyStyles, { componentDir: dir, componentName: 'Example' }));
  assert.equal(emptyResult.status, 0, emptyResult.stderr);
  assert.doesNotMatch(emptyResult.stdout, /style=/);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import React from 'react';
import { build } from 'esbuild';
import { normalizeAttributeTarget, attributeTargetKey } from '../src/utils/attributeTarget.js';
import { registerAttributesMiddleware } from '../src/utils/attributesApi.js';
import { saveControlsStory } from '../src/addons/attribute-builder/controlsPreview.js';

test('explicit targets isolate project CRUD, values, ordering and deletion history from components', async (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-project-target-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const definition = { label: 'Title', description: 'The title.', type: 'string' };
  for (const namespace of ['navigation', 'footer']) {
    const dir = path.join(root, 'storybook-pages/settings', namespace);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'attributes.json'), JSON.stringify({ title: definition }));
  }
  const component = path.join(root, 'src/components/card');
  fs.mkdirSync(component, { recursive: true });
  fs.writeFileSync(path.join(component, 'attributes.json'), JSON.stringify({ title: definition }));
  fs.writeFileSync(path.join(component, 'default-attributes.json'), '{"title":"Component"}');
  const file = path.join(root, 'attributes.json');
  const initial = { logo: 'kept', navigation: { title: 'Project', retained: true }, footer: { title: 'Footer' } };
  fs.writeFileSync(file, JSON.stringify(initial));
  const handlers = new Map();
  const app = Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => handlers.set(`${method.toUpperCase()} ${url}`, handler)]));
  registerAttributesMiddleware(app, { rootDir: root });
  const target = { scope: 'project', namespace: 'navigation' };
  /** Exercise the real middleware with a same-origin JSON request. */
  const request = async (method, endpoint, body, headers = {}) => {
    const req = Readable.from(body === undefined ? [] : [JSON.stringify(body)]);
    Object.assign(req, { method, url: endpoint, headers: {
      origin: 'http://localhost', host: 'localhost', 'content-type': 'application/json', ...headers,
    } });
    let payload;
    const res = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    await handlers.get(`${method} ${endpoint.split('?')[0]}`)(req, res);
    return { status: res.statusCode, payload };
  };
  const loaded = await request('GET', `/__caweb/attributes?target=${encodeURIComponent(JSON.stringify(target))}`);
  assert.equal(loaded.status, 200);
  assert.deepEqual(loaded.payload.defaults, initial.navigation);
  assert.deepEqual(loaded.payload.usedBy, []);
  const added = await request('POST', '/__caweb/attributes', { target, key: 'accent', definition, defaultValue: 'blue' });
  assert.equal(added.status, 200);
  assert.equal(added.payload.defaults.accent, 'blue');
  assert.equal(fs.existsSync(path.join(root, 'storybook-pages/settings/navigation/default-attributes.json')), false);
  const moved = await request('PUT', '/__caweb/attributes', { target, order: ['accent', 'title'] });
  assert.deepEqual(moved.payload.order, ['accent', 'title']);
  const renamed = await request('POST', '/__caweb/attributes', {
    target, previousKey: 'accent', key: 'color', definition, defaultValue: 'red',
  });
  assert.equal(renamed.status, 200);
  assert.deepEqual(renamed.payload.defaults, { title: 'Project', retained: true, color: 'red' });
  const deleted = await request('DELETE', '/__caweb/attributes', { target, key: 'color' });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.payload.defaults.color, undefined);
  const token = deleted.payload.restoreToken;
  assert.equal((await request('POST', '/__caweb/attributes/restore', {
    target: { scope: 'project', namespace: 'footer' }, restoreToken: token,
  })).status, 404);
  assert.equal((await request('POST', '/__caweb/attributes/restore', { target, restoreToken: token })).status, 200);
  assert.equal((await request('PUT', '/__caweb/project-values', { target, values: { title: 'Saved', color: 'green' } })).status, 200);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
    ...initial, navigation: { title: 'Saved', retained: true, color: 'green' },
  });
  const before = fs.readFileSync(file, 'utf8');
  assert.equal((await request('PUT', '/__caweb/project-values', { target, values: { title: 42 } })).status, 400);
  assert.equal((await request('PUT', '/__caweb/project-values', { target, values: { unknown: 'x' } })).status, 400);
  assert.equal((await request('POST', '/__caweb/attributes', { target, rootAttrs: {} })).status, 400);
  assert.equal((await request('POST', '/__caweb/attributes', { target, key: 'invalid', definition, defaultValue: 42 })).status, 400);
  assert.equal((await request('POST', '/__caweb/attributes', { target, key: 'other', definition },
    { origin: 'http://example.com' })).status, 403);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(fs.readFileSync(path.join(component, 'default-attributes.json'), 'utf8'), '{"title":"Component"}');
  const componentTarget = { scope: 'component', componentDir: 'src/components/card' };
  const componentLoaded = await request('GET', `/__caweb/attributes?target=${encodeURIComponent(JSON.stringify(componentTarget))}`);
  assert.equal(componentLoaded.payload.defaults.title, 'Component');
  assert.equal((await request('POST', '/__caweb/attributes', {
    target: componentTarget, previousKey: 'title', key: 'title', definition, defaultValue: 'Updated component',
  })).status, 200);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(attributeTargetKey(target), 'project:navigation');
  for (const invalid of [null, { scope: 'guess' }, { scope: 'project', namespace: '../card' },
    { scope: 'project', namespace: 'constructor' }, { scope: 'project', namespace: 'navigation', componentDir: 'src/components/card' }]) {
    assert.throws(() => normalizeAttributeTarget(invalid));
  }
  const itemsDefinition = { label: 'Items', description: 'Nested item fields', type: 'array', control: 'object', fields: {
    label: { ...definition, required: true },
    target: { ...definition, options: ['_self', '_blank'] },
    children: { label: 'Children', description: 'Recursive items', type: 'array', control: 'object', recursive: true },
  } };
  const items = [{ label: 'Parent', children: [{ label: 'Child', target: '_blank' }] }];
  assert.equal((await request('POST', '/__caweb/attributes', {
    target, key: 'items', definition: itemsDefinition, defaultValue: items,
  })).status, 200);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).navigation.items, items);
  const nestedBefore = fs.readFileSync(file, 'utf8');
  assert.equal((await request('PUT', '/__caweb/project-values', { target, values: { items } })).status, 200);
  for (const invalid of [
    [{ label: 'Parent', children: [{}] }],
    [{ label: 'Parent', children: [{ label: 'Child', target: '_unknown' }] }],
    [{ label: 'Parent', children: [{ label: 42 }] }],
  ]) {
    assert.equal((await request('PUT', '/__caweb/project-values', { target, values: { items: invalid } })).status, 400);
    assert.equal(fs.readFileSync(file, 'utf8'), nestedBefore);
  }
  for (const invalid of [
    { ...itemsDefinition, fields: [] },
    { ...itemsDefinition, recursive: true },
    { ...itemsDefinition, fields: { title: { ...definition, defaultValue: false } } },
    { ...itemsDefinition, fields: { title: { ...definition, description: '' } } },
    { ...itemsDefinition, fields: { icon: { ...definition, type: 'number', control: 'icon', defaultValue: 0 } } },
  ]) {
    assert.equal((await request('POST', '/__caweb/attributes', {
      target, previousKey: 'items', key: 'items', definition: invalid, defaultValue: items,
    })).status, 400);
    assert.equal(fs.readFileSync(file, 'utf8'), nestedBefore);
  }
});

test('Controls save project values without invoking native story-file saving and retain pending edits', async (t) => {
  const previous = globalThis.fetch;
  t.after(() => { globalThis.fetch = previous; });
  const story = { id: 'settings-navigation--navigation', type: 'story', args: { title: 'Before', retained: true },
    argTypes: { title: { control: 'text' } },
    parameters: { caweb: { attributeTarget: { scope: 'project', namespace: 'navigation' } } } };
  const updates = [];
  const api = { getCurrentStoryData: () => story, updateStory: async (...args) => updates.push(args) };
  let nativeSaves = 0;
  let release;
  let body;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/__caweb/project-values');
    body = JSON.parse(options.body);
    return new Promise((resolve) => { release = resolve; });
  };
  const pending = saveControlsStory(api, () => { nativeSaves += 1; });
  story.args = { ...story.args, title: 'Edited while saving' };
  release(new Response(JSON.stringify({ ok: true, defaults: { title: 'Before' } }), {
    headers: { 'content-type': 'application/json' },
  }));
  await pending;
  assert.deepEqual(body, { target: { scope: 'project', namespace: 'navigation' }, values: { title: 'Before' } });
  assert.deepEqual(updates[0][1].initialArgs, { title: 'Before', retained: true });
  assert.equal(story.args.title, 'Edited while saving');
  assert.equal(nativeSaves, 0);
  globalThis.fetch = async () => new Response('{"error":"Disk full"}', {
    status: 500, headers: { 'content-type': 'application/json' },
  });
  await assert.rejects(saveControlsStory(api, () => { nativeSaves += 1; }), /Disk full/);
  assert.equal(updates.length, 1);
  globalThis.fetch = async () => new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
  await assert.rejects(saveControlsStory(api, () => { nativeSaves += 1; }), /did not return the saved project values/);
  assert.equal(updates.length, 1);
  delete story.parameters;
  await saveControlsStory(api, () => { nativeSaves += 1; });
  assert.equal(nativeSaves, 1);
});

test('builder target boundary blocks component-only panels for project stories and preserves legacy stories', async () => {
  const compiled = await build({ entryPoints: [new URL('../src/addons/shared/BuilderTarget.jsx', import.meta.url).pathname],
    bundle: true, platform: 'node', format: 'cjs', write: false, external: ['react', 'storybook/*'] });
  let target = { scope: 'project', namespace: 'navigation' };
  const module = { exports: {} };
  /** Provide only the manager API needed by the target boundary. */
  const require = (name) => {
    if (name === 'react') return React;
    if (name === 'storybook/manager-api') return { useStorybookApi: () => ({
      getCurrentStoryData: () => ({ parameters: { caweb: { attributeTarget: target } } }),
    }) };
    throw new Error(`Unexpected import: ${name}`);
  };
  Function('require', 'module', 'exports', compiled.outputFiles[0].text)(require, module, module.exports);
  const Boundary = module.exports.default;
  const children = React.createElement('builder');
  assert.equal(Boundary({ children }).props.role, 'status');
  assert.deepEqual(Boundary({ children, project: true }).props.attributeTarget, target);
  target = { scope: 'component', componentDir: 'src/components/card' };
  assert.deepEqual(Boundary({ children }).props.attributeTarget, target);
  target = { scope: 'invalid' };
  assert.equal(Boundary({ children }).props.role, 'alert');
  target = undefined;
  assert.equal(Boundary({ children }).props.attributeTarget, null);
});

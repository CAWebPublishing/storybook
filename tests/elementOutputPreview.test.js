import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { registerElementsMiddleware } from '../src/utils/elementsApi.js';

/** Mount the saved-output preview with a controllable Storybook channel and API. */
async function createPreviewHarness() {
  const channel = new EventEmitter();
  const requests = [];
  const story = { id: 'card-story', type: 'story', args: { layout: 'default' } };
  const api = { getCurrentStoryData: () => story };
  let data = {
    elements: [{ tag: 'div', attrs: { classnames: ['card-{{layout}}'] }, children: [] }],
    attributes: { attrs: { classnames: 'root-{{layout}}' } },
  };
  let fail = false;
  const slots = [];
  let index = 0;
  let effects = [];
  let changed = true;
  let props = { storyId: story.id, componentDir: 'src/components/card' };
  let tree;
  const hooks = {
    createElement: (type, componentProps, ...children) => ({
      type, props: { ...componentProps, children: children.length === 1 ? children[0] : children },
    }),
    useState(initial) {
      const current = index++;
      if (!(current in slots)) slots[current] = initial;
      return [slots[current], (value) => {
        const next = typeof value === 'function' ? value(slots[current]) : value;
        if (!Object.is(slots[current], next)) { slots[current] = next; changed = true; }
      }];
    },
    useEffect(effect, deps) {
      const current = index++;
      if (!slots[current] || !deps.every((value, i) => Object.is(value, slots[current].deps[i]))) {
        effects.push(() => {
          slots[current]?.cleanup?.();
          slots[current] = { deps, cleanup: effect() };
        });
      }
    },
  };
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/addons/scss-builder/ElementOutputPreview.jsx', import.meta.url))],
    bundle: true, format: 'cjs', platform: 'node', write: false, external: ['react', 'storybook/*'],
  });
  const module = { exports: {} };
  const require = (name) => {
    if (name === 'react') return hooks;
    if (name === 'storybook/manager-api') return {
      addons: { getChannel: () => channel }, useArgs: () => [story.args], useStorybookApi: () => api,
    };
    if (name === 'storybook/internal/core-events') return { STORY_ARGS_UPDATED: 'args', STORY_PREPARED: 'prepared' };
    throw new Error(`Unexpected dependency: ${name}`);
  };
  const fetch = async (url) => {
    requests.push(url);
    return { ok: !fail, status: fail ? 500 : 200, json: async () => fail ? { error: 'Unable to load elements' } : data };
  };
  Function('require', 'module', 'exports', 'fetch', result.outputFiles[0].text)(require, module, module.exports, fetch);
  const Component = module.exports.ElementOutputPreview;
  const flush = () => {
    let runs = 0;
    while (changed) {
      assert.ok(runs++ < 50, 'render loop');
      changed = false;
      index = 0;
      effects = [];
      tree = Component(props);
      for (const effect of effects) effect();
    }
  };
  const settle = async () => {
    flush();
    for (let i = 0; i < 3; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
      flush();
    }
  };
  const find = (type) => {
    const visit = (node) => {
      if (Array.isArray(node)) return node.flatMap(visit);
      if (!node || typeof node !== 'object') return [];
      return [...(node.type === type ? [node] : []), ...visit(node.props?.children)];
    };
    return visit(tree);
  };
  return {
    channel, requests, story, flush, settle, find,
    setData: (value) => { data = value; },
    setFailure: (value) => { fail = value; },
    setProps: (value) => { props = value; changed = true; },
    unmount: () => slots.forEach((slot) => slot?.cleanup?.()),
  };
}

test('SCSS element output uses saved data, current Controls, and refreshes only on matching saves', async () => {
  const app = await createPreviewHarness();
  await app.settle();
  assert.equal(app.requests.length, 1);
  assert.match(app.find('pre')[0].props.children, /card-default/);
  assert.match(app.find('pre')[0].props.children, /root-default/);
  app.channel.emit('caweb/element-builder/preview', {
    storyId: 'card-story', elements: [{ tag: 'p', text: 'Unsaved draft' }],
  });
  app.flush();
  assert.doesNotMatch(app.find('pre')[0].props.children, /Unsaved draft/);
  app.channel.emit('args', { storyId: 'other', args: { layout: 'wrong' } });
  app.channel.emit('args', { storyId: 'card-story', args: { layout: 'standout' } });
  app.flush();
  assert.match(app.find('pre')[0].props.children, /card-standout/);
  app.find('button')[1].props.onClick();
  app.flush();
  assert.match(app.find('pre')[0].props.children, /values\.layout/);
  app.channel.emit('caweb/element-builder/saved', { componentDir: 'src/components/other' });
  await app.settle();
  assert.equal(app.requests.length, 1);
  app.setData({ elements: [{ tag: 'p', text: 'Saved update', children: [] }], attributes: {} });
  app.channel.emit('caweb/element-builder/saved', { componentDir: 'src/components/card' });
  await app.settle();
  assert.equal(app.requests.length, 2);
  assert.match(app.find('pre')[0].props.children, /Saved update/);
  app.unmount();
  app.channel.emit('caweb/element-builder/saved', { componentDir: 'src/components/card' });
  assert.equal(app.requests.length, 2);
});

test('element middleware supplies saved attributes even when Attribute Builder is disabled', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-element-output-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/card');
  fs.mkdirSync(dir, { recursive: true });
  const attributes = { attrs: { classnames: 'card-{{layout}}' }, layout: { type: 'string' } };
  fs.writeFileSync(path.join(dir, 'attributes.json'), JSON.stringify(attributes));
  fs.writeFileSync(path.join(dir, 'elements.json'), JSON.stringify([{ tag: 'div', children: [] }]));
  let handler;
  registerElementsMiddleware({ get: (_path, fn) => { handler = fn; }, post() {} }, { rootDir: root });
  let body;
  const response = { setHeader() {}, end: (content) => { body = JSON.parse(content); } };
  handler({ url: '/__caweb/elements?componentDir=src%2Fcomponents%2Fcard' }, response);
  assert.deepEqual(body.attributes, attributes);
  assert.deepEqual(body.elements, [{ tag: 'div', children: [] }]);
  assert.deepEqual(body.attributeKeys, ['layout']);
});

test('SCSS element output reloads on directory changes and reports loading errors', async () => {
  const app = await createPreviewHarness();
  await app.settle();
  app.setFailure(true);
  app.setProps({ storyId: 'card-story', componentDir: 'src/components/other' });
  await app.settle();
  assert.match(app.requests.at(-1), /componentDir=src%2Fcomponents%2Fother/);
  assert.equal(app.find('pre').length, 0);
  assert.match(app.find('small')[0].props.children.join(''), /Unable to load elements/);
  app.setFailure(false);
  app.channel.emit('caweb/attributes/updated', { componentDir: 'src/components/other' });
  await app.settle();
  assert.equal(app.find('pre').length, 1);
  app.unmount();
});

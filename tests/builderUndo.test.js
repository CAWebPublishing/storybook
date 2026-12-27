import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { restoreNode } from '@caweb/storybook/addons/element-builder/treeModel.js';
import { buildArgTypes } from '@caweb/storybook/utils/buildArgTypes.js';

test('restoring a deleted subtree preserves later edits and reports missing parents or duplicate IDs', () => {
  const child = { id: 'child', tag: 'span', children: [{ id: 'grandchild', tag: 'b', children: [] }] };
  const deletion = { node: child, parentId: 'parent', index: 1, beforeId: 'first', afterId: 'last' };
  const nodes = [{ id: 'parent', tag: 'div', text: 'Later edit', children: [
    { id: 'new', tag: 'i', children: [] },
    { id: 'first', tag: 'p', children: [] },
    { id: 'last', tag: 'p', children: [] },
  ] }];
  const restored = restoreNode(nodes, deletion);
  assert.equal(restored[0].text, 'Later edit');
  assert.deepEqual(restored[0].children.map((node) => node.id), ['new', 'first', 'child', 'last']);
  assert.equal(restored[0].children[2].children[0].id, 'grandchild');
  assert.throws(() => restoreNode(restored, deletion), /already exists/);
  assert.throws(() => restoreNode([], deletion), /parent no longer exists/);
});

/** Mount a builder against mocked Storybook state and APIs for interaction tests. */
async function createHarness(builder) {
  const channel = new EventEmitter();
  const instances = [];
  let current;
  let renderPanel;
  let attributes = {
    title: { label: 'Title', description: 'Title text', type: 'string', control: 'text', priority: 1 },
    other: { label: 'Other', description: 'Other text', type: 'string', priority: 2 },
  };
  let defaults = { title: 'Saved', other: '' };
  let elements = [{
    id: 'root', tag: 'div', attrs: { classnames: [], id: '', style: {} }, text: 'Original',
    htmlAttrs: {}, bind: '', children: [{
      id: 'child', tag: 'span', attrs: { classnames: [], id: '', style: {} },
      text: 'Child', htmlAttrs: {}, bind: '', children: [],
    }],
  }];
  const deleted = new Map();
  const story = { id: `${builder}-story`, title: 'Components/Card', type: 'story', args: {}, argTypes: {} };
  const api = {
    getCurrentStoryData: () => story,
    getData: () => story,
    updateStory: (_id, update) => Object.assign(story, update),
    updateStoryArgs: (_story, updates) => Object.assign(story.args, updates),
    emit: (...args) => channel.emit(...args),
  };
  const response = (data) => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => data });
  const fetch = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : {};
    if (url === '/__caweb/attributes/restore') {
      const saved = deleted.get(body.restoreToken);
      attributes = { ...attributes, [saved.key]: saved.definition };
      defaults = { ...defaults, [saved.key]: saved.value };
      return response({ attributes, defaults, order: Object.keys(attributes) });
    }
    if (url.startsWith('/__caweb/attributes')) {
      if (options.method === 'DELETE') {
        const token = `token-${deleted.size}`;
        deleted.set(token, { key: body.key, definition: attributes[body.key], value: defaults[body.key] });
        attributes = { ...attributes };
        defaults = { ...defaults };
        delete attributes[body.key];
        delete defaults[body.key];
        return response({ attributes, defaults, order: Object.keys(attributes), restoreToken: token, updatedStories: [] });
      }
      return response({ attributes, defaults, order: Object.keys(attributes) });
    }
    if (options.method === 'POST') elements = body.elements;
    return response({ elements });
  };
  const same = (left, right) => left && right && left.length === right.length &&
    left.every((value, i) => Object.is(value, right[i]));
  const hooks = {
    createElement(type, props, ...children) {
      return { type, props: { ...props, children: children.length === 1 ? children[0] : children } };
    },
    useState(initial) {
      const instance = current;
      const i = instance.index++;
      if (!(i in instance.slots)) instance.slots[i] = typeof initial === 'function' ? initial() : initial;
      return [instance.slots[i], (next) => {
        const value = typeof next === 'function' ? next(instance.slots[i]) : next;
        if (!Object.is(value, instance.slots[i])) {
          instance.slots[i] = value;
          instance.changed = true;
        }
      }];
    },
    useRef(initial) {
      const i = current.index++;
      if (!(i in current.slots)) current.slots[i] = { current: initial };
      return current.slots[i];
    },
    useMemo(fn, deps) {
      const i = current.index++;
      if (!current.slots[i] || !same(current.slots[i].deps, deps)) current.slots[i] = { deps, value: fn() };
      return current.slots[i].value;
    },
    useCallback(fn, deps) { return hooks.useMemo(() => fn, deps); },
    useEffect(fn, deps) {
      const instance = current;
      const i = instance.index++;
      if (!instance.slots[i] || !same(instance.slots[i].deps, deps)) {
        instance.effects.push(() => {
          instance.slots[i]?.cleanup?.();
          instance.slots[i] = { deps, cleanup: fn() };
        });
      }
    },
  };
  const addons = {
    register: (_id, callback) => callback(),
    add: (_id, config) => { renderPanel = config.render; },
    getChannel: () => channel,
    getElements: () => ({}),
  };
  const manager = { addons, types: { PANEL: 'panel' }, useStorybookApi: () => api, useArgs: () => [story.args, () => {}] };
  const result = await build({
    entryPoints: [fileURLToPath(new URL(`../src/addons/${builder}-builder/index.jsx`, import.meta.url))], bundle: true,
    format: 'cjs', platform: 'node', write: false, external: ['react', 'storybook/*'],
  });
  const require = (name) => {
    if (name === 'react') return hooks;
    if (name === 'storybook/manager-api') return manager;
    if (name === 'storybook/internal/core-events') return { STORY_ARGS_UPDATED: 'args', STORY_PREPARED: 'prepared' };
    throw new Error(`Unexpected dependency: ${name}`);
  };
  const storage = new Map();
  const window = { sessionStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  const module = { exports: {} };
  Function('require', 'module', 'exports', 'fetch', 'window', result.outputFiles[0].text)(
    require, module, module.exports, fetch, window
  );
  const Component = renderPanel({ active: true }).type;
  function mount() {
    const instance = { slots: [], index: 0, effects: [], changed: true };
    instances.push(instance);
    return instance;
  }
  function flush() {
    let runs = 0;
    while (instances.some((instance) => instance.changed)) {
      assert.ok(runs++ < 100, 'render loop');
      for (const instance of instances.filter((item) => item.changed)) {
        current = instance;
        instance.changed = false;
        instance.index = 0;
        instance.effects = [];
        instance.tree = Component({ active: true });
        for (const effect of instance.effects) effect();
      }
    }
  }
  async function settle() {
    flush();
    for (let i = 0; i < 4; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
      flush();
    }
  }
  function find(instance, predicate) {
    const visit = (node) => {
      if (Array.isArray(node)) return node.flatMap(visit);
      if (!node || typeof node !== 'object') return [];
      return [...(predicate(node) ? [node] : []), ...visit(node.props?.children)];
    };
    return visit(instance.tree);
  }
  function button(instance, label) {
    const matches = find(instance, (node) => node.type === 'button' && node.props.children === label);
    assert.equal(matches.length, 1, `Expected one ${label} button`);
    return matches[0];
  }
  return {
    mount, flush, settle, find, button,
    setAttributes: (value) => { attributes = value; defaults = {}; },
    getElements: () => elements,
    getStory: () => story,
    updateArgs: (updates) => {
      story.args = { ...story.args, ...updates };
      channel.emit('args', { storyId: story.id, args: story.args });
    },
  };
}

test('Attribute Builder category edits immediately update Controls metadata', async () => {
  const app = await createHarness('attribute');
  const instance = app.mount();
  await app.settle();
  const attributes = {
    title: { label: 'Title', description: 'Title text', type: 'string', priority: 1, category: 'Content' },
    other: { label: 'Other', description: 'Other text', type: 'string', priority: 2, category: 'Content' },
  };
  app.setAttributes(attributes);
  app.getStory().argTypes = buildArgTypes(attributes);
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: 'title' } });
  app.flush();
  const section = () => app.find(instance, (node) => node.type?.name === 'CoreControlSection')[0];
  section().props.update('category', 'Appearance');
  app.flush();
  assert.equal(app.getStory().argTypes.title.table.category, '\u200BAppearance');
  assert.equal(app.getStory().argTypes.other.table.category, '\u200B\u200BContent');
  section().props.update('category', '');
  app.flush();
  assert.equal(app.getStory().argTypes.title.table.category, '');
});

test('Attribute Builder panels synchronize loads and deletions without discarding the other draft', async () => {
  const app = await createHarness('attribute');
  const first = app.mount();
  const second = app.mount();
  await app.settle();
  const select = (instance, value) => {
    const selector = app.find(instance, (node) => node.type === 'select')[0];
    selector.props.onChange({ target: { value } });
    app.flush();
  };
  const section = (instance) => app.find(instance, (node) => node.type?.name === 'CoreControlSection')[0];
  select(first, 'title');
  select(second, 'title');
  section(second).props.update('label', 'Unsaved label');
  app.flush();
  await app.button(first, 'Delete').props.onClick();
  app.flush();
  assert.equal(section(second).props.form.label, 'Unsaved label');
  assert.equal(app.find(second, (node) => node.type === 'select')[0].props.value, '');
  assert.equal(app.button(second, 'Undo Delete').props.disabled, false);
  await app.button(second, 'Undo Delete').props.onClick();
  app.flush();
  assert.equal(section(second).props.form.label, 'Unsaved label');
  assert.equal(app.button(first, 'Undo Delete').props.disabled, true);

  app.setAttributes({ fresh: { label: 'Fresh', description: 'Loaded elsewhere', type: 'string' } });
  await app.button(first, 'Load').props.onClick();
  app.flush();
  const options = app.find(second, (node) => node.type === 'option');
  assert.ok(options.some((node) => node.props.value === 'fresh'));
  assert.equal(section(second).props.form.label, 'Unsaved label');
  select(second, 'fresh');
  await app.button(second, 'Delete').props.onClick();
  app.flush();
  assert.equal(app.find(first, (node) => node.type === 'option').some((node) => node.props.value === 'fresh'), false);
});

test('Element Builder restores saved deletions as a draft without losing later edits', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  app.button(instance, '<span>').props.onClick();
  app.flush();
  app.button(instance, 'Delete').props.onClick();
  app.flush();
  const form = () => app.find(instance, (node) => node.type === 'form')[0];
  await form().props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].children.length, 0);
  assert.equal(app.button(instance, 'Undo Delete').props.disabled, false);

  app.button(instance, 'Undo Delete').props.onClick();
  app.flush();
  await app.button(instance, 'Discard Unsaved Changes').props.onClick();
  app.flush();
  assert.equal(app.button(instance, 'Undo Delete').props.disabled, false);
  const text = app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'Optional text or {{attrKey}}')[0];
  text.props.onChange({ target: { value: 'Later edit' } });
  app.flush();
  app.button(instance, 'Undo Delete').props.onClick();
  app.flush();
  await form().props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].text, 'Later edit');
  assert.equal(app.getElements()[0].children[0].id, 'child');
  assert.equal(app.button(instance, 'Undo Delete').props.disabled, true);
});

test('Element Builder locks inherited classes and IDs without copying them into local fields', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  const inherited = ['from-title', { when: 'Heading', class: 'heading' }];
  app.setAttributes({ title: { label: 'Title', description: 'Heading text', type: 'string', attrs: {
    classnames: inherited, id: 'inherited-id',
  } } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  const id = () => app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'panel-header')[0];
  const bind = () => app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'heading')[0];
  id().props.onChange({ target: { value: 'local-id' } });
  app.flush();
  bind().props.onChange({ target: { value: 'title' } });
  app.flush();
  assert.equal(id().props.value, 'inherited-id');
  assert.equal(id().props.readOnly, true);
  assert.equal(id().props.onChange, undefined);
  const editors = app.find(instance, (node) => node.type?.name === 'ClassnamesEditor');
  assert.equal(editors.length, 2);
  assert.deepEqual(editors[0].props.entries, inherited);
  assert.equal(editors[0].props.readOnly, true);
  editors[1].props.onChange(['local-class']);
  app.flush();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.deepEqual(app.getElements()[0].attrs.classnames, ['local-class']);
  assert.equal(app.getElements()[0].attrs.id, 'local-id');
  bind().props.onChange({ target: { value: '' } });
  app.flush();
  assert.equal(id().props.value, 'local-id');
  assert.equal(id().props.readOnly, false);
  assert.equal(app.find(instance, (node) => node.type?.name === 'ClassnamesEditor').length, 1);
  id().props.onChange({ target: { value: '' } });
  app.flush();
  assert.equal(id().props.value, '');
});

test('Element Builder shows read-only bound tags and blocks incompatible content saves', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  app.setAttributes({
    title: { type: 'string', control: 'text' },
    image: { type: 'object', control: 'file' },
    heading: { type: 'string', control: 'select', options: ['h1', 'h2', 'h3'] },
  });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.updateArgs({ heading: 'h2' });
  app.flush();
  const tagBind = () => app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'titleHeadingLevel')[0];
  tagBind().props.onChange({ target: { value: 'heading' } });
  app.flush();
  const boundTag = () => app.find(instance, (node) => node.type === 'input' && node.props.readOnly && node.props.value.startsWith('h'))[0];
  assert.equal(boundTag().props.value, 'h2');
  assert.equal(boundTag().props.onChange, undefined);
  app.updateArgs({ heading: 'h3' });
  app.flush();
  assert.equal(boundTag().props.value, 'h3');
  const bind = () => app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'heading')[0];
  bind().props.onChange({ target: { value: 'image' } });
  app.flush();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].bind, '');
  assert.ok(app.find(instance, (node) => node.type === 'small' &&
    typeof node.props.children === 'string' && node.props.children.startsWith('Validation error:')).length);
  bind().props.onChange({ target: { value: 'title' } });
  app.flush();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].bind, 'title');
  assert.equal(app.getStory().args.heading, 'h3');
});

test('Element Builder filters suggestions by rendered tag without restricting custom attributes', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  const second = app.mount();
  await app.settle();
  const list = (panel) => app.find(panel, (node) => node.type === 'datalist' &&
    node.props.id.startsWith('caweb-element-html-attrs-'))[0];
  const suggestions = () => list(instance).props.children.map((node) => node.props.value);
  const changeTag = (value) => {
    app.find(instance, (node) => node.type === 'select' &&
      Array.isArray(node.props.children) && node.props.children.some((child) => child?.props?.value === 'img'))[0]
      .props.onChange({ target: { value } });
    app.flush();
  };
  assert.ok(suggestions().includes('title'));
  assert.ok(suggestions().includes('aria-label'));
  assert.ok(!suggestions().includes('href'));
  assert.ok(!suggestions().includes('alt'));
  changeTag('img');
  assert.ok(suggestions().includes('src'));
  assert.ok(suggestions().includes('alt'));
  assert.ok(!suggestions().includes('href'));
  assert.notEqual(list(instance).props.id, list(second).props.id);
  assert.ok(!list(second).props.children.some((node) => node.props.value === 'src'));
  changeTag('a');
  assert.ok(suggestions().includes('href'));
  assert.ok(suggestions().includes('target'));
  assert.ok(!suggestions().includes('src'));
  assert.equal(suggestions().length, new Set(suggestions()).size);
  changeTag('div');
  app.button(instance, '+ Add attribute').props.onClick();
  app.flush();
  const name = () => app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'aria-label')[0];
  name().props.onChange({ target: { value: 'href' } });
  app.flush();
  assert.equal(name().props.list, list(instance).props.id);
  app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'value or {{attrKey}}')[0]
    .props.onChange({ target: { value: '/custom' } });
  app.flush();
  changeTag('span');
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].htmlAttrs.href, '/custom');

  app.setAttributes({ elementTag: { type: 'string', options: ['a', 'button'] } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'titleHeadingLevel')[0]
    .props.onChange({ target: { value: 'elementTag' } });
  app.flush();
  app.updateArgs({ elementTag: 'a' });
  app.flush();
  assert.ok(suggestions().includes('href'));
  app.updateArgs({ elementTag: 'button' });
  app.flush();
  assert.ok(suggestions().includes('disabled'));
  assert.ok(!suggestions().includes('href'));
  assert.equal(name().props.value, 'href');
});

test('Element Builder explicitly binds file metadata without changing source or local attrs', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  app.setAttributes({
    image: { type: 'object', control: 'file', attrs: {
      classnames: ['image-class'], id: 'image-id', style: { borderRadius: '4px' },
    } },
    title: { type: 'string', attrs: { id: 'title-id' } },
  });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'select' && Array.isArray(node.props.children) &&
    node.props.children.some((child) => child?.props?.value === 'img'))[0]
    .props.onChange({ target: { value: 'img' } });
  app.flush();
  const id = () => app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'panel-header')[0];
  const metadata = () => app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'image')[0];
  id().props.onChange({ target: { value: 'local-id' } });
  app.flush();
  app.find(instance, (node) => node.type?.name === 'ClassnamesEditor')[0].props.onChange(['local-class']);
  app.flush();
  metadata().props.onChange({ target: { value: 'image' } });
  app.flush();
  assert.equal(id().props.value, 'image-id');
  assert.equal(id().props.readOnly, true);
  const inherited = app.find(instance, (node) => node.type?.name === 'ClassnamesEditor' && node.props.readOnly)[0];
  assert.deepEqual(inherited.props.entries, ['image-class']);
  assert.equal(inherited.props.defaultAttribute, 'image');
  assert.equal(app.find(instance, (node) => node.type === 'textarea' && node.props.readOnly)[0].props.value,
    JSON.stringify({ borderRadius: '4px' }, null, 2));
  app.button(instance, '+ Add attribute').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'aria-label')[0]
    .props.onChange({ target: { value: 'src' } });
  app.flush();
  app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'value or {{attrKey}}')[0]
    .props.onChange({ target: { value: '{{image}}' } });
  app.flush();
  const save = async () => {
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
  };
  await save();
  const saved = app.getElements()[0];
  assert.equal(saved.metadataBind, 'image');
  assert.equal(saved.bind, '');
  assert.deepEqual(saved.htmlAttrs, { src: '{{image}}' });
  assert.deepEqual(saved.attrs, { classnames: ['local-class'], id: 'local-id', style: {} });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  assert.equal(metadata().props.value, 'image');
  metadata().props.onChange({ target: { value: '' } });
  app.flush();
  assert.equal(id().props.value, 'local-id');
  assert.equal(id().props.readOnly, false);
  assert.equal(app.find(instance, (node) => node.type === 'textarea' && node.props.readOnly).length, 0);
  assert.equal(app.find(instance, (node) => node.type?.name === 'ClassnamesEditor' && node.props.readOnly).length, 0);
  assert.equal(app.find(instance, (node) => node.type === 'input' &&
    node.props.placeholder === 'value or {{attrKey}}')[0].props.value, '{{image}}');
  metadata().props.onChange({ target: { value: 'missing' } });
  app.flush();
  await save();
  assert.equal(app.getElements()[0].metadataBind, 'image');
});

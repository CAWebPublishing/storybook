import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import test from 'node:test';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { findNode, flattenTree, flattenDisplayTree, moveSibling, removeNode, restoreNode, setClassRuleOperator } from '../src/addons/element-builder/treeModel.js';
import { buildArgTypes } from '@caweb/storybook/utils/buildArgTypes.js';
import { CONTROLS_PREVIEW_EVENT, LIVE_PREVIEW_EVENT, LIVE_PREVIEW_CLEAR_EVENT } from '../src/addons/shared/events.js';
import { includeConditionalArg } from 'storybook/internal/csf';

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

test('moving boundary children promotes intact subtrees before or after their parent without mutating the tree', () => {
  const child = { id: 'child', tag: 'span', children: [{ id: 'descendant', tag: 'b', children: [] }] };
  const sibling = { id: 'sibling', tag: 'img', children: [] };
  const parent = { id: 'parent', tag: 'section', text: 'Keep', children: [child, sibling] };
  const tree = [{ id: 'before', children: [] }, parent, { id: 'after', children: [] }];
  const original = structuredClone(tree);
  const beforeText = moveSibling(tree, child.id, -1);
  assert.equal(findNode(beforeText, 'parent').textPosition, 1);
  assert.deepEqual(findNode(beforeText, 'parent').children, [child, sibling]);
  const up = moveSibling(beforeText, child.id, -1);
  assert.deepEqual(up.map((node) => node.id), ['before', 'child', 'parent', 'after']);
  assert.strictEqual(up[1], child);
  assert.deepEqual(up[2], { ...parent, children: [sibling] });
  const reordered = moveSibling(tree, child.id, 1);
  assert.deepEqual(reordered[1].children, [sibling, child]);
  const down = moveSibling(reordered, child.id, 1);
  assert.deepEqual(down.map((node) => node.id), ['before', 'parent', 'child', 'after']);
  assert.strictEqual(down[2], child);
  assert.deepEqual(tree, original);
  assert.strictEqual(moveSibling(tree, 'before', -1), tree);
  assert.strictEqual(moveSibling(tree, 'after', 1), tree);
  assert.strictEqual(moveSibling(tree, 'missing', 1), tree);
});

test('moving an only child out of a nested parent crosses exactly one level', () => {
  const child = { id: 'child', children: [] };
  const parent = { id: 'parent', children: [child] };
  const tree = [{ id: 'grandparent', children: [parent] }];
  for (const offset of [-1, 1]) {
    const moved = moveSibling(tree, child.id, offset);
    assert.equal(moved.length, 1);
    assert.equal(moved[0].id, 'grandparent');
    assert.deepEqual(moved[0].children, offset < 0
      ? [child, { ...parent, children: [] }]
      : [{ ...parent, children: [] }, child]);
  }
});

test('repeated moves traverse nested sibling subtrees in both directions without losing descendants', () => {
  const moved = { id: 'moved', tag: 'section', children: [{ id: 'kept', tag: 'b', children: [] }] };
  const branch = { id: 'branch', tag: 'div', children: [
    { id: 'nested', tag: 'div', children: [{ id: 'leaf', tag: 'p', children: [] }] },
  ] };
  for (const offset of [-1, 1]) {
    const original = offset < 0 ? [branch, moved] : [moved, branch];
    const snapshot = structuredClone(original);
    let tree = moveSibling(original, 'moved', offset);
    assert.deepEqual(findNode(tree, 'branch').children.map((node) => node.id),
      offset < 0 ? ['nested', 'moved'] : ['moved', 'nested']);
    tree = moveSibling(tree, 'moved', offset);
    assert.deepEqual(findNode(tree, 'nested').children.map((node) => node.id),
      offset < 0 ? ['leaf', 'moved'] : ['moved', 'leaf']);
    tree = moveSibling(tree, 'moved', offset);
    assert.deepEqual(findNode(tree, 'leaf').children, [moved]);
    tree = moveSibling(tree, 'moved', offset);
    assert.deepEqual(findNode(tree, 'nested').children.map((node) => node.id),
      offset < 0 ? ['moved', 'leaf'] : ['leaf', 'moved']);
    tree = moveSibling(tree, 'moved', offset);
    assert.deepEqual(findNode(tree, 'branch').children.map((node) => node.id),
      offset < 0 ? ['moved', 'nested'] : ['nested', 'moved']);
    tree = moveSibling(tree, 'moved', offset);
    assert.deepEqual(tree.map((node) => node.id), offset < 0 ? ['moved', 'branch'] : ['branch', 'moved']);
    assert.strictEqual(findNode(tree, 'moved'), moved);
    assert.deepEqual(original, snapshot);
  }
});

test('anchor movement visits its containing div, heading text, and outer divs, then reverses exactly', () => {
  const anchor = { id: 'anchor', tag: 'a', htmlAttrs: { href: '/card' }, children: [
    { id: 'label', tag: 'span', text: 'Read more', children: [] },
  ] };
  const tree = [{ id: 'outer', tag: 'div', children: [
    { id: 'inner', tag: 'div', children: [
      { id: 'heading', tag: 'h4', text: 'Title' },
      { id: 'body', tag: 'div', children: [anchor] },
    ] },
  ] }];
  const original = structuredClone(tree);
  const positions = [
    { parentId: 'inner', index: 1 },
    { parentId: 'heading', index: 0 },
    { parentId: 'heading', index: 0 },
    { parentId: 'inner', index: 0 },
    { parentId: 'outer', index: 0 },
  ];
  const snapshots = [tree];
  let moved = tree;
  for (const position of positions) {
    moved = moveSibling(moved, 'anchor', -1);
    const row = flattenTree(moved).find((entry) => entry.node.id === 'anchor');
    assert.equal(row.parentId, position.parentId);
    assert.equal(row.index, position.index);
    assert.strictEqual(row.node, anchor);
    snapshots.push(moved);
  }
  for (let index = snapshots.length - 2; index >= 0; index -= 1) {
    moved = moveSibling(moved, 'anchor', 1);
    assert.deepEqual(flattenTree(moved).map(({ node, parentId, index: siblingIndex }) =>
      ({ id: node.id, parentId, index: siblingIndex })),
    flattenTree(snapshots[index]).map(({ node, parentId, index: siblingIndex }) =>
      ({ id: node.id, parentId, index: siblingIndex })));
    assert.strictEqual(findNode(moved, 'anchor'), anchor);
    assert.deepEqual(flattenDisplayTree(moved).map(({ node, isText }) => `${node.id}:${Boolean(isText)}`),
      flattenDisplayTree(snapshots[index]).map(({ node, isText }) => `${node.id}:${Boolean(isText)}`));
  }
  assert.deepEqual(tree, original);
});

test('movement stops on both sides of static and bound text and keeps its position through deletion undo', () => {
  const child = { id: 'child', tag: 'span', children: [] };
  for (const content of [{ text: 'Inner text' }, { bind: 'heading', text: '' }]) {
    const tree = [{ id: 'parent', tag: 'div', ...content, children: [child] }];
    const before = moveSibling(tree, 'child', -1);
    assert.deepEqual(flattenDisplayTree(before).map(({ node, isText }) => isText ? '#text' : node.id),
      ['parent', 'child', '#text']);
    assert.strictEqual(findNode(before, 'child'), child);
    assert.deepEqual(moveSibling(before, 'child', 1), tree);
    assert.deepEqual(flattenDisplayTree(removeNode(before, 'child')).map(({ node, isText }) => isText ? '#text' : node.id),
      ['parent', '#text']);
    const restored = restoreNode(removeNode(before, 'child'),
      { node: child, parentId: 'parent', index: 0, beforeText: true });
    assert.deepEqual(restored, before);
  }
  const tree = [{ id: 'parent', tag: 'div', text: 'Inner', textPosition: 1, children: [child] }];
  const after = moveSibling(tree, 'child', 1);
  assert.deepEqual(flattenDisplayTree(after).map(({ node, isText }) => isText ? '#text' : node.id),
    ['parent', '#text', 'child']);
  assert.deepEqual(moveSibling(after, 'child', -1), tree);
  assert.deepEqual(moveSibling(after, 'child', 1).map((node) => node.id), ['parent', 'child']);
});

test('promoting a subtree stops before outer text, then traverses text and void siblings reversibly', () => {
  const child = { id: 'child', tag: 'span', children: [{ id: 'kept', tag: 'b', text: 'Keep' }] };
  const tree = [{ id: 'outer', tag: 'div', text: 'Outer', textPosition: 1, children: [
    { id: 'branch', tag: 'section', children: [child] },
    { id: 'void', tag: 'img', children: [] },
  ] }];
  const snapshot = structuredClone(tree);
  const states = [tree];
  for (let index = 0; index < 4; index += 1) {
    states.push(moveSibling(states.at(-1), 'child', 1));
    assert.strictEqual(findNode(states.at(-1), 'child'), child);
  }
  assert.equal(findNode(states[1], 'outer').textPosition, 2);
  assert.equal(findNode(states[2], 'outer').textPosition, 1);
  assert.deepEqual(findNode(states[3], 'outer').children.map((node) => node.id), ['branch', 'void', 'child']);
  assert.deepEqual(states[4].map((node) => node.id), ['outer', 'child']);
  let reversed = states.at(-1);
  for (let index = states.length - 2; index >= 0; index -= 1) {
    reversed = moveSibling(reversed, 'child', -1);
    assert.deepEqual(reversed, states[index]);
  }
  assert.deepEqual(tree, snapshot);
});

/** Mount a builder against mocked Storybook state and APIs for interaction tests. */
async function createHarness(builder, { elementsEnabled = false, projectAttributes = {}, requiresOverwriteConfirmation = false, initialElements, nestedReferences = [] } = {}) {
  const channel = new EventEmitter();
  const instances = [];
  let current;
  let renderPanel;
  let attributes = {
    title: { label: 'Title', description: 'Title text', type: 'string', control: 'text', priority: 1 },
    other: { label: 'Other', description: 'Other text', type: 'string', priority: 2 },
  };
  let defaults = { title: 'Saved', other: '' };
  let elements = initialElements || [{
    id: 'root', tag: 'div', attrs: { classnames: [], id: '', style: {} }, text: 'Original',
    htmlAttrs: {}, bind: '', children: [{
      id: 'child', tag: 'span', attrs: { classnames: [], id: '', style: {} },
      text: 'Child', htmlAttrs: {}, bind: '', children: [],
    }],
  }];
  const deleted = new Map();
  const requests = [];
  const navigated = [];
  let index;
  let refreshIndex = async () => {};
  let attributeResponse;
  const story = { id: `${builder}-story`, title: 'Components/Card', type: 'story', args: {}, argTypes: {} };
  const api = {
    getCurrentStoryData: () => story,
    getData: () => story,
    updateStory: (_id, update) => Object.assign(story, update),
    updateStoryArgs: (_story, updates) => Object.assign(story.args, updates),
    emit: (...args) => channel.emit(...args),
    getIndex: () => index,
    fetchIndex: () => refreshIndex(),
    selectStory: (id) => navigated.push(id),
  };
  const response = (data) => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => data });
  const fetch = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : {};
    requests.push({ url, method: options.method, body });
    if (url.startsWith('/__caweb/scss')) {
      return response({ source: '.card {}', revision: 'revision' });
    }
    if (url === '/__caweb/nested-components') return response({ components: [] });
    if (url === '/__caweb/nested-resolve') return response({ references: nestedReferences });
    if (url.startsWith('/__caweb/attributes') && attributeResponse && options.method) {
      const override = attributeResponse(url, options.method, body);
      if (override) return response(override);
    }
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
      return response({ attributes, defaults, order: Object.keys(attributes), projectAttributes });
    }
    if (options.method === 'POST') elements = body.elements;
    return response({ elements, projectAttributes, requiresOverwriteConfirmation });
  };
  const same = (left, right) => left && right && left.length === right.length &&
    left.every((value, i) => Object.is(value, right[i]));
  const hooks = {
    cloneElement(element, props) {
      return { ...element, props: { ...element.props, ...props } };
    },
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
    register: (_id, callback) => callback(api),
    add: (_id, config) => { renderPanel = config.render; },
    getChannel: () => channel,
    getElements: () => elementsEnabled ? { 'caweb/element-builder/panel': {} } : {},
  };
  const manager = { addons, types: { PANEL: 'panel' }, useStorybookApi: () => api, useArgs: () => [story.args, () => {}] };
  const result = await build({
    entryPoints: [fileURLToPath(new URL(`../src/addons/${builder}-builder/index.jsx`, import.meta.url))], bundle: true,
    format: 'cjs', platform: 'node', write: false, external: ['react', 'storybook/*', 'postcss', 'postcss-scss', 'postcss-selector-parser'],
  });
  const require = (name) => {
    if (name === 'react') return hooks;
    if (name === 'storybook/manager-api') return manager;
    if (name === 'storybook/internal/core-events') return { STORY_ARGS_UPDATED: 'args', STORY_PREPARED: 'prepared', STORY_CHANGED: 'changed' };
    if (name === 'storybook/internal/csf') return { includeConditionalArg };
    if (['postcss', 'postcss-scss', 'postcss-selector-parser'].includes(name)) return createRequire(import.meta.url)(name);
    throw new Error(`Unexpected dependency: ${name}`);
  };
  const storage = new Map();
  const window = {
    location: { origin: 'http://localhost', search: `?path=/story/${story.id}` },
    sessionStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  };
  const module = { exports: {} };
  Function('require', 'module', 'exports', 'fetch', 'window', result.outputFiles[0].text)(
    require, module, module.exports, fetch, window
  );
  const rendered = renderPanel({ active: true });
  const boundary = builder === 'scss' ? rendered.props.children : rendered;
  const Component = boundary.props.children.type;
  function mount(component = Component, getProps = () => ({})) {
    const instance = { slots: [], index: 0, effects: [], changed: true, component, getProps };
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
        instance.tree = instance.component({ active: true, attributeTarget: story.parameters?.caweb?.attributeTarget, ...instance.getProps() });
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
      const sharedConditions = ['ConditionsEditor', 'ConditionFields'].includes(node.type?.name)
        ? visit(node.type(node.props)) : [];
      return [...(predicate(node) ? [node] : []), ...sharedConditions, ...visit(node.props?.children)];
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
    setIndex: (value) => { index = value; },
    setRefreshIndex: (value) => { refreshIndex = value; },
    setAttributeResponse: (value) => { attributeResponse = value; },
    location: window.location,
    navigated,
    requests,
    channel,
    updateArgs: (updates) => {
      story.args = { ...story.args, ...updates };
      channel.emit('args', { storyId: story.id, args: story.args });
    },
  };
}

test('SCSS Builder shows the element output pane only when Element Builder is enabled', async () => {
  for (const elementsEnabled of [false, true]) {
    const app = await createHarness('scss', { elementsEnabled });
    const instance = app.mount();
    await app.settle();
    const preview = app.find(instance, (node) => node.type?.name === 'ElementOutputPreview');
    assert.equal(preview.length, elementsEnabled ? 1 : 0);
    if (elementsEnabled) {
      assert.equal(preview[0].props.componentDir, 'src/components/card');
      assert.equal(preview[0].props.storyId, 'scss-story');
    }
  }
});

test('Element Builder previews edits automatically and restores the story on discard', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  const previews = [];
  const clears = [];
  app.channel.on(LIVE_PREVIEW_EVENT, (payload) => previews.push(payload));
  app.channel.on(LIVE_PREVIEW_CLEAR_EVENT, (payload) => clears.push(payload));
  assert.equal(app.find(instance, (node) => node.type === 'label' &&
    String(node.props.children).includes('Live preview')).length, 0);
  app.button(instance, '+ Add Child').props.onClick();
  await app.settle();
  assert.equal(previews.at(-1).storyId, 'element-story');
  assert.ok(previews.at(-1).elements.length);
  await app.button(instance, 'Discard Unsaved Changes').props.onClick();
  await app.settle();
  assert.equal(clears.at(-1).storyId, 'element-story');
});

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

test('Attribute Builder edits and adds nested fields with live metadata and blocks incomplete saves', async () => {
  const app = await createHarness('attribute');
  const attributes = { items: { label: 'Items', description: 'Menu items', type: 'array', control: 'object',
    fields: { label: { label: 'Label', description: 'Label text', type: 'string', control: 'text', defaultValue: 'Short' } } } };
  app.setAttributes(attributes);
  app.getStory().args = { items: [{ label: 'Short' }] };
  app.getStory().argTypes = buildArgTypes(attributes);
  const events = [];
  app.channel.on(CONTROLS_PREVIEW_EVENT, (payload) => events.push(payload));
  const parent = app.mount();
  await app.settle();
  app.find(parent, (node) => node.type === 'select')[0].props.onChange({ target: { value: 'items' } });
  app.flush();
  const editor = () => app.find(parent, (node) => node.type?.name === 'AttributeFieldsEditor')[0];
  let external;
  const child = app.mount(editor().type, () => external || editor().props);
  app.flush();
  assert.equal(app.find(child, (node) => node.type === 'button' && node.props.children === 'Remove field').length, 0);
  app.find(child, (node) => node.type === 'select')[0].props.onChange({ target: { value: 'label' } });
  app.flush();
  const fieldRow = app.find(child, (node) => node.type === 'div' && node.props.style?.display === 'flex' &&
    Array.isArray(node.props.children) && node.props.children.some((item) => item?.props?.['aria-label'] === 'Nested attribute field'))[0];
  assert.equal(fieldRow.props.children[1].props.children, 'Remove field');
  const core = () => app.find(child, (node) => node.type?.name === 'CoreControlSection')[0];
  core().props.update('control', 'radio');
  app.flush();
  app.find(child, (node) => node.type?.name === 'OptionsAndConditionSection')[0].props.update('optionsText', 'Short\nLong');
  app.flush();
  const preview = events.findLast((payload) => payload.attributes);
  assert.equal(preview.attributes.items.fields.label.control, 'radio');
  assert.deepEqual(preview.attributes.items.fields.label.options, ['Short', 'Long']);
  assert.deepEqual(app.getStory().args.items, [{ label: 'Short' }]);
  core().props.update('label', 'Editable label ');
  app.flush();
  assert.equal(core().props.form.label, 'Editable label ');
  const current = editor().props;
  external = { ...current, form: { ...current.form, extraFields: { ...current.form.extraFields, fields: {
    ...current.form.extraFields.fields,
    label: { ...current.form.extraFields.fields.label, label: 'Reloaded label', control: 'text' },
  } } } };
  child.changed = true;
  app.flush();
  assert.equal(core().props.form.label, 'Reloaded label');
  assert.equal(core().props.form.control, 'text');
  external = undefined;
  child.changed = true;
  app.flush();
  app.find(child, (node) => node.type === 'select')[0].props.onChange({ target: { value: '' } });
  app.flush();
  for (const [name, value] of [['key', 'target'], ['label', 'Target'], ['description', 'Target window']]) {
    core().props.update(name, value);
    app.flush();
  }
  assert.equal(events.findLast((payload) => payload.attributes).attributes.items.fields.target.label, 'Target');
  core().props.update('description', ' ');
  app.flush();
  const before = app.requests.length;
  await parent.tree.props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.requests.length, before);
  assert.match(JSON.stringify(parent.tree), /description.*required/i);
  app.find(child, (node) => node.type === 'button' && node.props.children === 'Remove field')[0].props.onClick();
  app.flush();
  assert.equal(Object.hasOwn(events.findLast((payload) => payload.attributes).attributes.items.fields, 'target'), false);
  assert.equal(app.find(child, (node) => node.type === 'button' && node.props.children === 'Remove field').length, 0);
});

test('Attribute Builder routes project metadata and events explicitly without loading component elements', async () => {
  const app = await createHarness('attribute');
  const target = { scope: 'project', namespace: 'navigation' };
  app.getStory().title = 'Settings/Navigation';
  app.getStory().parameters = { caweb: { attributeTarget: target } };
  const attributes = { menu: { label: 'Menu', description: 'Menu style', type: 'string', control: 'select',
    options: ['singlelevel', 'dropdown'] } };
  app.setAttributes(attributes);
  app.getStory().argTypes = buildArgTypes(attributes);
  const events = [];
  app.channel.on('caweb/attributes/updated', (payload) => events.push(payload));
  const instance = app.mount();
  await app.settle();
  const loaded = app.requests.find((request) => request.url.startsWith('/__caweb/attributes?'));
  const query = new URL(loaded.url, 'http://localhost').searchParams;
  assert.deepEqual(JSON.parse(query.get('target')), target);
  assert.equal(query.get('componentDir'), 'project:navigation');
  assert.equal(app.requests.some((request) => request.url.startsWith('/__caweb/elements')), false);
  assert.equal(app.find(instance, (node) => node.type === 'input' && node.props.readOnly)[0].props.value, 'project:navigation');
  assert.equal(app.find(instance, (node) => node.type === 'option' &&
    node.props.children === 'Edit: root attrs (component root)').length, 0);
  assert.equal(app.button(instance, 'Regenerate Schema').props.disabled, true);
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: 'menu' } });
  app.flush();
  app.find(instance, (node) => node.type?.name === 'CoreControlSection')[0].props.update('description', 'Updated style');
  app.flush();
  app.setAttributeResponse((url, method, body) => method === 'POST'
    ? { key: body.key, attributes, defaults: {}, order: ['menu'] } : null);
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  const posted = app.requests.find((request) => request.method === 'POST' && request.url === '/__caweb/attributes');
  assert.deepEqual(posted.body.target, target);
  assert.equal(posted.body.definition.description, 'Updated style');
  assert.deepEqual(events.at(-1).target, target);
  assert.equal(events.at(-1).componentDir, 'project:navigation');
});

test('all component builders honor explicit directories independently of story titles', async () => {
  for (const builder of ['attribute', 'element', 'scss']) {
    const app = await createHarness(builder);
    app.getStory().title = 'Examples/Completely Different';
    app.getStory().parameters = { caweb: { attributeTarget: {
      scope: 'component', componentDir: 'src/semantics/header/navigation',
    } } };
    app.mount();
    await app.settle();
    assert.ok(app.requests.some((request) => {
      const url = new URL(request.url, 'http://localhost');
      return url.searchParams.get('componentDir') === 'src/semantics/header/navigation';
    }));
    assert.equal(app.requests.some((request) => request.url.includes('completely-different')), false);
  }
});

test('Divi editing and automatic mappings are available only when enabled', async (t) => {
  const original = globalThis.__CAWEB_STORYBOOK_OPTIONS__;
  t.after(() => {
    if (original === undefined) delete globalThis.__CAWEB_STORYBOOK_OPTIONS__;
    else globalThis.__CAWEB_STORYBOOK_OPTIONS__ = original;
  });
  for (const divi of [false, true]) {
    globalThis.__CAWEB_STORYBOOK_OPTIONS__ = { divi };
    const app = await createHarness('attribute');
    const instance = app.mount();
    await app.settle();
    await app.button(instance, 'Load').props.onClick();
    app.flush();
    app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: 'title' } });
    app.flush();
    const section = () => app.find(instance, (node) => node.type?.name === 'CoreControlSection')[0];
    section().props.update('control', 'boolean');
    app.flush();
    assert.equal(app.find(instance, (node) => node.type?.name === 'DiviMappingSection').length, divi ? 1 : 0);
    assert.equal(section().props.form.diviType, divi ? 'toggle' : '');
    assert.equal(app.find(instance, (node) => node.type?.name === 'HtmlAttrsSection')[0].props.diviEnabled, divi);
  }
});

test('builders target kebab-case component directories from PascalCase story titles', async () => {
  for (const builder of ['attribute', 'element', 'scss']) {
    const app = await createHarness(builder);
    app.getStory().title = 'Components/FullwidthPanel';
    const instance = app.mount();
    await app.settle();
    assert.ok(app.find(instance, (node) => node.type === 'input' &&
      node.props.value === 'src/components/fullwidth-panel').length, builder);
    if (builder !== 'attribute') continue;
    app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '__root_attrs__' } });
    app.flush();
    assert.equal(app.find(instance, (node) => node.type?.name === 'HtmlAttrsSection')[0].props.componentDir,
      'src/components/fullwidth-panel');
    app.find(instance, (node) => node.type === 'input' && node.props.type === 'checkbox')[0]
      .props.onChange({ target: { checked: false } });
    app.flush();
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    assert.deepEqual(app.requests.filter((request) => request.url === '/__caweb/attributes' && request.method === 'POST').at(-1).body,
      { componentDir: 'src/components/fullwidth-panel', rootAttrs: { active: false }, confirmShared: false });
  }
});

test('root title updates follow the same indexed story without overriding user navigation', async () => {
  for (const scenario of ['deactivate', 'reactivate', 'delayed-index', 'custom-id', 'other-file', 'user-navigated']) {
    const app = await createHarness('attribute');
    const oldTitle = scenario === 'reactivate' ? 'Components/Deprecated/Card' : 'Components/Card';
    const newTitle = scenario === 'reactivate' ? 'Components/Card' : 'Components/Deprecated/Card';
    app.getStory().title = oldTitle;
    const entry = {
      id: 'attribute-story', type: 'story', title: oldTitle,
      importPath: './src/components/card/card.stories.jsx', exportName: 'Secondary', name: 'Secondary',
    };
    const next = { ...entry, id: scenario === 'custom-id' ? entry.id : 'new-story-id', title: newTitle };
    app.setIndex({ entries: { [entry.id]: entry } });
    let refreshes = 0;
    app.setRefreshIndex(async () => {
      refreshes += 1;
      if (scenario === 'user-navigated') app.location.search = '?path=/story/other-story';
      if (scenario === 'delayed-index' && refreshes === 1) return;
      app.setIndex({ entries: { [next.id]: next, 'another-story': { ...next, id: 'another-story', exportName: 'Primary' } } });
    });
    app.setAttributeResponse((url, method) => url === '/__caweb/attributes' && method === 'POST' ? {
      attributes: { attrs: { active: scenario === 'reactivate' } }, defaults: {}, order: [],
      storyTitleUpdates: [{
        file: scenario === 'other-file' ? 'src/components/other/other.stories.jsx' : 'src/components/card/card.stories.jsx',
        oldTitle, newTitle,
      }],
    } : null);
    const instance = app.mount();
    await app.settle();
    app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '__root_attrs__' } });
    app.flush();
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    assert.deepEqual(app.navigated, ['deactivate', 'reactivate', 'delayed-index'].includes(scenario) ? ['new-story-id'] : [], scenario);
    assert.equal(refreshes, scenario === 'other-file' ? 0 : scenario === 'delayed-index' ? 2 : 1, scenario);
  }
});

test('deleting and undoing inactive root attrs follow the rewritten story', async () => {
  const app = await createHarness('attribute');
  app.setAttributes({ attrs: { active: false } });
  const story = app.getStory();
  story.title = 'Components/Deprecated/Card';
  const entry = {
    id: story.id, type: 'story', title: story.title,
    importPath: './src/components/card/card.stories.jsx', exportName: 'Default', name: 'Default',
  };
  app.setIndex({ entries: { [entry.id]: entry } });
  let next = { ...entry, id: 'active-story', title: 'Components/Card' };
  app.setRefreshIndex(async () => app.setIndex({ entries: { [next.id]: next } }));
  app.setAttributeResponse((url, method) => {
    if (url === '/__caweb/attributes' && method === 'DELETE') return {
      attributes: {}, defaults: {}, order: [], restoreToken: 'root-token', updatedStories: [entry.importPath],
      storyTitleUpdates: [{ file: entry.importPath.slice(2), oldTitle: entry.title, newTitle: next.title }],
    };
    if (url === '/__caweb/attributes/restore') return {
      attributes: { attrs: { active: false } }, defaults: {}, order: [],
      storyTitleUpdates: [{ file: entry.importPath.slice(2), oldTitle: 'Components/Card', newTitle: entry.title }],
    };
    return null;
  });
  const instance = app.mount();
  await app.settle();
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '__root_attrs__' } });
  app.flush();
  await app.button(instance, 'Delete').props.onClick();
  assert.deepEqual(app.navigated, ['active-story']);
  Object.assign(story, next);
  app.location.search = '?path=/story/active-story';
  next = { ...entry, id: 'restored-story' };
  await app.settle();
  await app.button(instance, 'Undo Delete').props.onClick();
  assert.deepEqual(app.navigated, ['active-story', 'restored-story']);
});

test('root active toggle appears beside Regenerate Schema and updates the root draft', async () => {
  const app = await createHarness('attribute');
  const instance = app.mount();
  await app.settle();
  const toggle = () => app.find(instance, (node) => node.type === 'input' &&
    node.props.type === 'checkbox')[0];
  assert.equal(toggle(), undefined);
  app.setAttributes({ attrs: { id: 'card' } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '__root_attrs__' } });
  app.flush();
  const toolbar = app.find(instance, (node) => node.type === 'div' && Array.isArray(node.props.children) &&
    node.props.children.some((child) => child?.type === 'button' && child.props.children === 'Regenerate Schema'))[0];
  const buttonIndex = toolbar.props.children.findIndex((child) => child?.props?.children === 'Regenerate Schema');
  const label = toolbar.props.children[buttonIndex + 1];
  assert.equal(label.type, 'label');
  assert.equal(label.props.children[1], 'Active');
  assert.equal(toggle().props.checked, true);
  toggle().props.onChange({ target: { checked: false } });
  app.flush();
  assert.equal(toggle().props.checked, false);
  assert.deepEqual(JSON.parse(app.find(instance, (node) => node.type === 'pre')[0].props.children),
    { attrs: { id: 'card', active: false } });
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '' } });
  app.flush();
  assert.equal(toggle(), undefined);
});

test('Attribute Builder resolves root templates as Controls change while preserving generated JSON', async () => {
  const app = await createHarness('attribute');
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ attrs: {
    classnames: ['card card-{{layout}}', { attr: 'show', when: false, class: 'hidden' }],
    id: 'card-{{layout}}-{{count}}',
    style: { color: { attr: 'show', when: false, value: 'red' }, '--count': '{{count}}' },
  } });
  app.updateArgs({ layout: 'standout', show: false, count: 0 });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '__root_attrs__' } });
  app.flush();
  const output = () => JSON.parse(app.find(instance, (node) => node.type === 'pre')[0].props.children);
  const raw = output();
  assert.equal(raw.attrs.classnames[0], 'card card-{{layout}}');
  app.button(instance, 'Resolved attrs').props.onClick();
  app.flush();
  assert.deepEqual(output(), { attrs: { classnames: 'card card-standout hidden', id: 'card-standout-0',
    style: { color: 'red', '--count': 0 } } });
  app.updateArgs({ layout: 'understated', show: true, count: null });
  app.flush();
  assert.deepEqual(output(), { attrs: { classnames: 'card card-understated', id: 'card-understated-',
    style: { '--count': '' } } });
  app.button(instance, 'attributes.json').props.onClick();
  app.flush();
  assert.deepEqual(output(), raw);
});

test('Attribute Builder resolves project attributes separately from Controls', async () => {
  const app = await createHarness('attribute', { projectAttributes: { logo: 'project-logo', size: 0 } });
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ attrs: { id: '{{logo}}-{{project.logo}}', style: { opacity: '{{project.size}}' } } });
  app.updateArgs({ logo: 'component-logo' });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '__root_attrs__' } });
  app.flush();
  app.button(instance, 'Resolved attrs').props.onClick();
  app.flush();
  const output = JSON.parse(app.find(instance, (node) => node.type === 'pre')[0].props.children);
  assert.deepEqual(output, { attrs: { id: 'component-logo-project-logo', style: { opacity: 0 } } });
});

test('Attribute Builder exposes nested project attributes to its editors and resolved preview', async () => {
  const app = await createHarness('attribute', { projectAttributes: { google: { search: 'cx-id' } } });
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ attrs: { id: '{{project.google.search}}' } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: '__root_attrs__' } });
  app.flush();
  assert.ok(app.find(instance, (node) => node.type?.name === 'HtmlAttrsSection')[0].props.projectKeys.includes('project.google.search'));
  app.button(instance, 'Resolved attrs').props.onClick();
  app.flush();
  assert.equal(JSON.parse(app.find(instance, (node) => node.type === 'pre')[0].props.children).attrs.id, 'cx-id');
});

test('Attribute Builder resolves selected attribute rules and unsaved templates without modifying defaults', async () => {
  const app = await createHarness('attribute');
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ title: { label: 'Title', description: 'Heading', type: 'string', attrs: {
    classnames: ['title-{{layout}}', { when: 'Hello', template: 'has-{{value}}' }],
    id: 'title-{{count}}',
    style: { color: { attr: 'title', when: 'Hello', value: 'blue' } },
  } } });
  app.updateArgs({ title: 'Hello', layout: 'standout', count: 0 });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'select')[0].props.onChange({ target: { value: 'title' } });
  app.flush();
  const output = () => JSON.parse(app.find(instance, (node) => node.type === 'pre')[0].props.children);
  const raw = output();
  app.button(instance, 'Resolved attrs').props.onClick();
  app.flush();
  assert.deepEqual(output(), { title: { attrs: { classnames: 'title-standout has-Hello', id: 'title-0',
    style: { color: 'blue' } } } });
  app.find(instance, (node) => node.type?.name === 'HtmlAttrsSection')[0].props.update('attrsId', 'edited-{{layout}}');
  app.flush();
  app.updateArgs({ title: '', layout: 'default' });
  app.flush();
  assert.deepEqual(output(), { title: { attrs: { classnames: 'title-default', id: 'edited-default', style: {} } } });
  app.button(instance, 'attributes.json').props.onClick();
  app.flush();
  assert.deepEqual(output().title.attrs.classnames, raw.title.attrs.classnames);
  assert.deepEqual(output().title.attrs.style, raw.title.attrs.style);
  assert.equal(output().title.attrs.id, 'edited-{{layout}}');
  app.button(instance, 'default-attributes.json').props.onClick();
  app.flush();
  assert.deepEqual(output(), { title: '' });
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

test('Element Builder enables boundary movement and saves children outside their parent', async () => {
  for (const direction of ['up', 'down']) {
    const app = await createHarness('element');
    const instance = app.mount();
    await app.settle();
    const saves = [];
    app.channel.on('caweb/element-builder/saved', (payload) => saves.push(payload));
    app.button(instance, '<span>').props.onClick();
    app.flush();
    const action = () => app.find(instance, (node) =>
      node.type === 'button' && node.props['aria-label'] === `Move element ${direction}`)[0];
    assert.equal(action().props.disabled, false);
    action().props.onClick();
    app.flush();
    if (direction === 'up') {
      assert.equal(action().props.disabled, false);
      await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
      app.flush();
      assert.equal(app.getElements()[0].textPosition, 1);
      assert.equal(app.getElements()[0].children[0].id, 'child');
      saves.length = 0;
      action().props.onClick();
      app.flush();
    }
    assert.equal(action().props.disabled, true);
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
    const saved = app.getElements();
    assert.deepEqual(saved.map((node) => node.id), direction === 'up' ? ['child', 'root'] : ['root', 'child']);
    assert.deepEqual(saved.find((node) => node.id === 'root').children, []);
    assert.equal(saved.find((node) => node.id === 'child').text, 'Child');
    assert.deepEqual(saves, [{ componentDir: 'src/components/card' }]);
  }
});

test('Element Builder saves over existing files without prompting', async () => {
  const app = await createHarness('element', { requiresOverwriteConfirmation: true });
  const instance = app.mount();
  await app.settle();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  const save = app.requests.find((request) => request.url === '/__caweb/elements' && request.method === 'POST');
  assert.equal(save.body.confirmOverwrite, true);
  assert.equal(save.body.elements[0].id, 'root');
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

test('Element Builder lists tags alphabetically and saves form, input, and heading tags', async () => {
  const app = await createHarness('element', {
    initialElements: [{ id: 'root', tag: 'div', attrs: { classnames: [] }, children: [] }],
  });
  const instance = app.mount();
  await app.settle();
  const tagSelect = () => app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === 'Tag (fallback)')[0].props.children[1];
  const options = tagSelect().props.children.map((option) => option.props.value);
  assert.deepEqual(options, [...options].sort());
  for (const tag of ['form', 'input', 'h5', 'h6']) {
    assert.ok(options.includes(tag));
    tagSelect().props.onChange({ target: { value: tag } });
    app.flush();
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
    assert.equal(app.getElements()[0].tag, tag);
  }
});

test('Element Builder offers and saves project visibility attributes', async () => {
  const app = await createHarness('element', { projectAttributes: { colorscheme: 'oceanside' } });
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ 'project.colorscheme': { type: 'string' } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  const field = (label) => app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === label)[0].props.children[1];
  field('Visibility').props.onChange({ target: { value: 'conditional' } });
  app.flush();
  const projectOptions = app.find(instance, (node) => node.type === 'optgroup' && node.props.label === 'Project attributes');
  assert.equal(projectOptions.length, 1);
  assert.ok(app.find(instance, (node) => node.type === 'option' && node.props.value === 'component:project.colorscheme').length);
  assert.ok(app.find(instance, (node) => node.type === 'option' && node.props.value === 'project:project.colorscheme').length);
  field('Visibility attribute').props.onChange({ target: { value: 'project:project.colorscheme' } });
  app.flush();
  app.find(instance, (node) => node.type?.name === 'RuleValueInput' &&
    node.props.label === 'Visibility when equal to')[0].props.onChange('oceanside');
  await app.settle();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.deepEqual(app.getElements()[0].visibility, { attr: 'project.colorscheme', when: 'oceanside', source: 'project' });
});

test('Element Builder offers nested project attributes and nested array repeat sources', async () => {
  const app = await createHarness('element', { projectAttributes: { google: { search: 'cx-id', links: [{ label: 'One' }] } } });
  const instance = app.mount();
  await app.settle();
  const field = (label) => app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === label)[0].props.children[1];
  assert.ok(app.find(instance, (node) => node.type === 'option' && node.props.value === 'project.google.search').length);
  assert.ok(app.find(instance, (node) => node.type === 'option' && node.props.value === 'project:project.google.links').length);
  field('Content binding source').props.onChange({ target: { value: 'project' } });
  app.flush();
  field('Bind attribute key').props.onChange({ target: { value: 'project.google.search' } });
  app.flush();
  assert.ok(app.find(instance, (node) => node.type === 'input' && node.props.value === 'cx-id' && node.props.readOnly).length);
  field('Visibility').props.onChange({ target: { value: 'conditional' } });
  app.flush();
  field('Visibility attribute').props.onChange({ target: { value: 'project:project.google.search' } });
  app.flush();
  app.find(instance, (node) => node.type?.name === 'RuleValueInput' &&
    node.props.label === 'Visibility when equal to')[0].props.onChange('cx-id');
  await app.settle();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].bind, 'project.google.search');
  assert.deepEqual(app.getElements()[0].visibility, { attr: 'project.google.search', source: 'project', when: 'cx-id' });
});

test('Element Builder offers project attributes for conditional HTML attributes', async () => {
  const app = await createHarness('element', { projectAttributes: { external: true } });
  const instance = app.mount();
  await app.settle();
  app.button(instance, '+ Add attribute').props.onClick();
  app.flush();
  app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'aria-label')[0]
    .props.onChange({ target: { value: 'target' } });
  app.flush();
  app.find(instance, (node) => node.type === 'input' && node.props.placeholder === 'value or {{attrKey}}')[0]
    .props.onChange({ target: { value: '_blank' } });
  app.flush();
  const field = (label) => app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === label)[0].props.children[1];
  field('Attribute visibility').props.onChange({ target: { value: 'conditional' } });
  app.flush();
  field('Condition attribute').props.onChange({ target: { value: 'project:project.external' } });
  app.flush();
  assert.ok(app.find(instance, (node) => node.type === 'option' && node.props.value === 'project:project.external').length);
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.deepEqual(app.getElements()[0].htmlAttrs.target, {
    attr: 'project.external', source: 'project', when: true, value: '_blank',
  });
});

test('Element Builder binds project content and tags without editing Controls', async () => {
  const app = await createHarness('element', { projectAttributes: { title: 'Project title', heading: 'h2' } });
  const instance = app.mount();
  await app.settle();
  const field = (label) => app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === label)[0].props.children[1];
  const change = (label, value) => {
    field(label).props.onChange({ target: { value } });
    app.flush();
  };
  change('Content binding source', 'project');
  change('Bind attribute key', 'project.title');
  change('Tag binding source', 'project');
  change('Bind tag key', 'project.heading');
  const bound = app.find(instance, (node) => node.type === 'input' &&
    node.props.value === 'Project title');
  assert.ok(bound.some((node) => node.props.readOnly && !node.props.onChange));
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].bindSource, 'project');
  assert.equal(app.getElements()[0].tagBindSource, 'project');
  assert.deepEqual(app.getStory().args, {});
});

test('Element Builder offers project arrays for repeated elements', async () => {
  const app = await createHarness('element', { projectAttributes: { links: [{ label: 'One' }] } });
  const instance = app.mount();
  await app.settle();
  const field = app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === 'Repeat for each')[0].props.children[1];
  field.props.onChange({ target: { value: 'project:project.links' } });
  app.flush();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].repeat, 'project.links');
  assert.equal(app.getElements()[0].repeatSource, 'project');
});

test('Element Builder binds nested component values to project attributes', async () => {
  const node = { id: 'root', tag: 'div', component: 'src/components/child', children: [] };
  const reference = { id: 'root', component: node.component, htmlPath: 'components/child/child.html',
    jsxImport: '../child/child.jsx', attributes: { title: { type: 'string' } } };
  const app = await createHarness('element', {
    projectAttributes: { title: 'Read only' }, initialElements: [node], nestedReferences: [reference],
  });
  const instance = app.mount();
  await app.settle();
  const selector = app.find(instance, (element) => element.type === 'label' &&
    Array.isArray(element.props.children) && element.props.children[0] === 'title')[0].props.children[1];
  selector.props.onChange({ target: { value: 'project:project.title' } });
  app.flush();
  await app.find(instance, (element) => element.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.deepEqual(app.getElements()[0].bindings.title, { source: 'project', attr: 'project.title' });
});

test('Element Builder saves a nested component binding to a nested project attribute', async () => {
  const node = { id: 'root', tag: 'div', component: 'src/components/child', children: [] };
  const reference = { id: 'root', component: node.component, htmlPath: 'components/child/child.html',
    jsxImport: '../child/child.jsx', attributes: { title: { type: 'string' } } };
  const app = await createHarness('element', {
    projectAttributes: { google: { search: 'cx-id' } }, initialElements: [node], nestedReferences: [reference],
  });
  const instance = app.mount();
  await app.settle();
  const selector = app.find(instance, (element) => element.type === 'label' &&
    Array.isArray(element.props.children) && element.props.children[0] === 'title')[0].props.children[1];
  selector.props.onChange({ target: { value: 'project:project.google.search' } });
  app.flush();
  await app.find(instance, (element) => element.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.deepEqual(app.getElements()[0].bindings.title, { source: 'project', attr: 'project.google.search' });
});

test('Element Builder selects a project default for conditional class rules', async () => {
  const node = { id: 'root', tag: 'div', attrs: { classnames: [{ when: true, class: 'on' }] }, children: [] };
  const app = await createHarness('element', { projectAttributes: { enabled: true }, initialElements: [node] });
  const instance = app.mount();
  await app.settle();
  const selector = app.find(instance, (element) => element.type === 'label' &&
    Array.isArray(element.props.children) && element.props.children[0] === 'Default class rule attribute')[0].props.children[1];
  selector.props.onChange({ target: { value: 'project:project.enabled' } });
  app.flush();
  await app.find(instance, (element) => element.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.equal(app.getElements()[0].classBind, 'project.enabled');
  assert.equal(app.getElements()[0].classBindSource, 'project');
});

test('Element Builder edits and saves array visibility operators', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ choices: { type: 'array' } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  const field = (label) => app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === label)[0].props.children[1];
  const change = (label, value) => {
    field(label).props.onChange({ target: { value } });
    app.flush();
  };
  const save = async () => {
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
  };
  change('Visibility', 'conditional');
  change('Visibility attribute', 'component:choices');
  change('Visibility operator', 'isEmpty');
  assert.equal(app.find(instance, (node) => node.type?.name === 'RuleValueInput' &&
    node.props.label.startsWith('Visibility')).length, 0);
  await save();
  assert.deepEqual(app.getElements()[0].visibility, { attr: 'choices', isEmpty: true });

  change('Visibility operator', 'isNotEmpty');
  assert.equal(app.find(instance, (node) => node.type?.name === 'RuleValueInput' &&
    node.props.label.startsWith('Visibility')).length, 0);
  await save();
  assert.deepEqual(app.getElements()[0].visibility, { attr: 'choices', isNotEmpty: true });

  change('Visibility operator', 'includes');
  const input = app.find(instance, (node) => node.type?.name === 'RuleValueInput' &&
    node.props.label === 'Visibility when array includes')[0];
  input.props.onChange('featured');
  app.flush();
  await save();
  assert.deepEqual(app.getElements()[0].visibility, { attr: 'choices', includes: 'featured' });
  change('Visibility operator', 'when');
  await save();
  assert.deepEqual(app.getElements()[0].visibility, { attr: 'choices', when: 'featured' });
});

test('Element Builder edits, validates, and saves shared AND/OR visibility groups', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ choices: { type: 'array' }, layout: { type: 'string' } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  const change = (label, value) => {
    const field = app.find(instance, (node) => node.type === 'label' &&
      Array.isArray(node.props.children) && node.props.children[0] === label)[0].props.children[1];
    field.props.onChange({ target: { value } });
    app.flush();
  };
  const save = async () => {
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
  };
  change('Visibility', 'conditional');
  change('Visibility attribute', 'component:choices');
  change('Visibility operator', 'isNotEmpty');
  change('Visibility match', 'all');
  app.button(instance, '+ Add condition').props.onClick();
  app.flush();
  change('Condition 2 attribute', 'component:layout');
  change('Condition 2 operator', 'notWhen');
  app.find(instance, (node) => node.type?.name === 'RuleValueInput' &&
    node.props.label === 'Condition 2 when not equal to')[0].props.onChange('custom');
  app.flush();
  const conditions = [{ attr: 'choices', isNotEmpty: true }, { attr: 'layout', notWhen: 'custom' }];
  await save();
  assert.deepEqual(app.getElements()[0].visibility, { all: conditions });
  change('Visibility match', 'any');
  await save();
  assert.deepEqual(app.getElements()[0].visibility, { any: conditions });
  change('Visibility match', 'single');
  await save();
  assert.deepEqual(app.getElements()[0].visibility, conditions[0]);
});

test('extra HTML attribute visibility uses shared array operators and preserves its value across AND/OR edits', async () => {
  const node = { id: 'root', tag: 'div', attrs: { classnames: [] }, children: [],
    htmlAttrs: { title: { attr: 'choices', isNotEmpty: true, value: 'matched' } } };
  const app = await createHarness('element', { initialElements: [node] });
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ choices: { type: 'array' }, layout: { type: 'string' } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  const field = (label) => app.find(instance, (node) => node.type === 'label' &&
    Array.isArray(node.props.children) && node.props.children[0] === label)[0].props.children[1];
  const change = (label, value) => {
    field(label).props.onChange({ target: { value } });
    app.flush();
  };
  const save = async () => {
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
  };
  const options = JSON.stringify(field('Condition operator').props.children);
  for (const operator of ['isEmpty', 'isNotEmpty', 'includes']) assert.ok(options.includes(operator));
  change('Condition match', 'all');
  app.button(instance, '+ Add condition').props.onClick();
  app.flush();
  change('Condition 2 attribute', 'component:layout');
  change('Condition 2 operator', 'notWhen');
  app.find(instance, (node) => node.type?.name === 'RuleValueInput' &&
    node.props.label === 'Condition 2 when not equal to')[0].props.onChange('custom');
  app.flush();
  const conditions = [{ attr: 'choices', isNotEmpty: true }, { attr: 'layout', notWhen: 'custom' }];
  await save();
  assert.deepEqual(app.getElements()[0].htmlAttrs.title, { all: conditions, value: 'matched' });
  change('Condition match', 'any');
  await save();
  assert.deepEqual(app.getElements()[0].htmlAttrs.title, { any: conditions, value: 'matched' });
  for (const index of [2, 1]) {
    app.find(instance, (node) => node.type === 'button' &&
      node.props['aria-label'] === `Remove condition ${index}`)[0].props.onClick();
    app.flush();
  }
  const saves = () => app.requests.filter((request) => request.url === '/__caweb/elements' && request.method === 'POST').length;
  const before = saves();
  await save();
  assert.equal(saves(), before, 'An empty group must not be persisted');
  change('Condition match', 'single');
  change('Condition attribute', 'component:choices');
  change('Condition operator', 'isEmpty');
  await save();
  assert.deepEqual(app.getElements()[0].htmlAttrs.title, { attr: 'choices', isEmpty: true, value: 'matched' });
  change('Attribute visibility', 'always');
  await save();
  assert.equal(app.getElements()[0].htmlAttrs.title, 'matched');
});

test('Element Builder saves array classnames and conditional HTML attributes', async () => {
  const node = { id: 'root', tag: 'div', attrs: {
    classnames: [{ attr: 'choices', when: true, class: 'matched' }],
  }, htmlAttrs: { title: { attr: 'choices', when: true, value: 'matched' } }, children: [] };
  const app = await createHarness('element', { initialElements: [node] });
  const instance = app.mount();
  await app.settle();
  app.setAttributes({ choices: { type: 'array' } });
  await app.button(instance, 'Load').props.onClick();
  app.flush();
  const field = (label) => app.find(instance, (element) => element.type === 'label' &&
    Array.isArray(element.props.children) && element.props.children[0] === label)[0].props.children[1];
  for (const operator of ['isEmpty', 'isNotEmpty', 'includes']) {
    const editor = app.find(instance, (element) => element.type?.name === 'ClassnamesEditor' &&
      !element.props.readOnly)[0];
    const entry = setClassRuleOperator(editor.props.entries[0], operator);
    editor.props.onChange([{ ...entry, ...(operator === 'includes' ? { includes: false } : {}) }]);
    field('Condition operator').props.onChange({ target: { value: operator } });
    app.flush();
    const inputs = app.find(instance, (element) => element.type?.name === 'RuleValueInput' &&
      element.props.label === 'When array includes');
    assert.equal(inputs.length, operator === 'includes' ? 1 : 0);
    if (operator === 'includes') {
      inputs[0].props.onChange(false);
      app.flush();
    }
    await app.find(instance, (element) => element.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
    assert.deepEqual(app.getElements()[0].attrs.classnames, [{
      attr: 'choices', [operator]: operator === 'includes' ? false : true, class: 'matched',
    }]);
    assert.deepEqual(app.getElements()[0].htmlAttrs.title, {
      attr: 'choices', [operator]: operator === 'includes' ? false : true, value: 'matched',
    });
  }
});

test('Element Builder reports invalid style JSON and saves valid CSS property names', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  const editor = () => app.find(instance, (node) => node.type === 'textarea' &&
    node.props.placeholder === '{"background-color":"blue"}')[0];
  editor().props.onChange({ target: { value: '{ background-color: blue }' } });
  app.flush();
  editor().props.onBlur();
  app.flush();
  assert.equal(editor().props.value, '{ background-color: blue }');
  assert.ok(app.find(instance, (node) => node.type === 'small' &&
    typeof node.props.children === 'string' && node.props.children.startsWith('Invalid style JSON:')).length);
  editor().props.onChange({ target: { value: '{"background-color":"blue"}' } });
  app.flush();
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.deepEqual(app.getElements()[0].attrs.style, { 'background-color': 'blue' });
});

test('Element Builder reports invalid conditional styles and persists valid rule objects unchanged', async () => {
  const app = await createHarness('element');
  const instance = app.mount();
  await app.settle();
  const editor = () => app.find(instance, (node) => node.type === 'textarea' &&
    node.props.placeholder === '{"background-color":"blue"}')[0];
  const style = { color: { attr: 'title', when: 'Danger', value: '{{title}}' }, display: 'flex' };
  for (const invalid of [{ color: { when: 'Danger', value: 'red' } },
    { color: { attr: 'missing', when: 'Danger', value: 'red' } }]) {
    editor().props.onChange({ target: { value: JSON.stringify(invalid) } });
    app.flush();
    editor().props.onBlur();
    app.flush();
    assert.equal(editor().props.value, JSON.stringify(invalid));
    assert.ok(app.find(instance, (node) => node.type === 'small' &&
      typeof node.props.children === 'string' && node.props.children.includes('attrs.style')).length);
    await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
    app.flush();
    assert.deepEqual(app.getElements()[0].attrs.style, {});
  }
  editor().props.onChange({ target: { value: JSON.stringify(style) } });
  app.flush();
  assert.equal(editor().props.value, JSON.stringify(style));
  editor().props.onBlur();
  app.flush();
  assert.equal(editor().props.value, JSON.stringify(style, null, 2));
  await app.find(instance, (node) => node.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  app.flush();
  assert.deepEqual(app.getElements()[0].attrs.style, style);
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

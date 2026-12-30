import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { keyframes, styled } from 'storybook/theming/emotion';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { includeConditionalArg } from 'storybook/internal/csf';
import { selectionIcons } from '../src/utils/iconCatalog.js';
import { buildArgTypes } from '../src/utils/buildArgTypes.js';
import { createMainConfig, getConfigOptions } from '../src/config.js';
import { managerHead } from '../src/preset.js';

/** Collect React elements without executing nested components. */
function find(node, predicate) {
  if (!React.isValidElement(node)) return [];
  return [...(predicate(node) ? [node] : []),
    ...React.Children.toArray(node.props.children).flatMap((child) => find(child, predicate))];
}

/** Load icon-aware Controls with native table and manager APIs injected. */
async function loadControls(manager, entry = '../src/addons/attribute-builder/IconControls.jsx', reactOverrides = {}) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
    bundle: true, platform: 'node', format: 'cjs', write: false,
    external: ['react', 'react-dom', 'storybook/*', '@storybook/*'],
  });
  const module = { exports: {} };
  const require = (name) => {
    if (name === 'react') return { ...React, useState: (initial) => [initial, () => {}], ...reactOverrides };
    if (name === 'react-dom') return { createPortal: (element) => element };
    if (name === 'storybook/internal/csf') return { includeConditionalArg };
    if (name === 'storybook/internal/core-events') return { STORY_ARGS_UPDATED: 'storyArgsUpdated' };
    if (name === 'storybook/manager-api') return manager;
    if (name === '@storybook/addon-docs/blocks') return { PureArgsTable: 'native-args-table' };
    if (name === 'storybook/internal/components') return {
      Bar: 'native-bar', Button: 'button',
      Form: Object.assign((props) => React.createElement('form', props), { Input: 'input' }),
      Modal: Object.assign((props) => React.createElement('dialog', props), Object.fromEntries(
        ['Content', 'Header', 'Title', 'Description', 'Actions', 'Close', 'Error'].map((part) => [part, `modal-${part.toLowerCase()}`]))),
    };
    if (name === 'storybook/theming/emotion') return { keyframes, styled };
    if (name === '@storybook/icons') return { ChevronDownIcon: 'down-chevron', ChevronRightIcon: 'right-chevron',
      AddIcon: 'add-icon', CheckIcon: 'check-icon', UndoIcon: 'undo-icon', TrashIcon: 'trash-icon' };
    throw new Error(`Unexpected import: ${name}`);
  };
  Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}

test('icon Controls registers after native panels are available through the addon lifecycle', async () => {
  const callbacks = new Map();
  const panels = {};
  const replacements = [];
  const api = {
    register: (id, callback) => callbacks.set(id, callback),
    getElements: () => panels,
    add: (id, panel) => replacements.push({ id, panel }),
  };
  await loadControls({ addons: api, types: { PANEL: 'panel' } }, '../src/icon-controls.js');
  assert.equal(replacements.length, 0);
  assert.equal(callbacks.size, 1);
  panels['addon-controls'] = { paramKey: 'controls', render: () => React.createElement('native-panel') };
  callbacks.get('caweb/icon-controls')();
  assert.equal(replacements.length, 1);
  assert.equal(replacements[0].id, 'addon-controls');
  assert.notEqual(replacements[0].panel.render, panels['addon-controls'].render);
  const wrapper = replacements[0].panel.render({ active: true });
  assert.equal(wrapper.props.renderPanel, panels['addon-controls'].render);
});

test('only icon-aware panels own their scroll area while retaining native story callbacks', async () => {
  let rows = { icon: { control: 'icon' } };
  const createStory = () => {};
  const panel = React.createElement('native-panel', { hasScrollbar: true, hasHorizontalScrollbar: true },
    React.createElement('native-controls', { saveStory() {}, createStory }));
  const module = await loadControls({
    useStorybookApi: () => ({ getCurrentStoryData: () => ({ id: 'example', argTypes: rows }) }),
  }, '../src/addons/attribute-builder/controlsPreviewPanel.jsx', { useEffect: () => {} });
  const custom = module.ControlsPreviewPanel({ active: true, renderPanel: () => panel }).props.children;
  assert.equal(custom.props.hasScrollbar, false);
  assert.equal(custom.props.hasHorizontalScrollbar, false);
  assert.equal(custom.props.children.props.createStory, createStory);
  rows = { title: { control: 'text' } };
  const native = module.ControlsPreviewPanel({ active: true, renderPanel: () => panel }).props.children;
  assert.equal(native.props.hasScrollbar, true);
  assert.equal(native.props.hasHorizontalScrollbar, true);
  assert.equal(native.props.children.props.controls.type, 'native-controls');
  assert.equal(native.props.children.props.controls.props.createStory, createStory);
});

test('Controls panel refreshes native actions after array args update for the selected story', async () => {
  const channel = new (await import('node:events')).EventEmitter();
  const story = { id: 'example--navigation', type: 'story', args: { items: [{ label: 'Before' }] }, argTypes: {} };
  const api = { getCurrentStoryData: () => story };
  let refresh;
  let version = 0;
  let scheduled = false;
  const renderedLabels = [];
  const controls = React.createElement('native-controls', { saveStory() {} });
  const panel = React.createElement('native-panel', null, controls);
  const module = await loadControls({
    addons: { getChannel: () => channel },
    useStorybookApi: () => api,
  }, '../src/addons/attribute-builder/controlsPreviewPanel.jsx', {
    useEffect: (callback) => { refresh = callback; },
    useState: (initial) => [version ?? initial, (update) => {
      version = typeof update === 'function' ? update(version) : update;
      scheduled = true;
    }],
  });
  const renderPanel = () => {
    renderedLabels.push(api.getCurrentStoryData().args.items[0].label);
    return panel;
  };
  module.ControlsPreviewPanel({ active: true, renderPanel });
  const cleanup = refresh();
  channel.emit('storyArgsUpdated', { storyId: 'example--other', args: { items: [{ label: 'Other' }] } });
  assert.equal(scheduled, false);
  story.args = { items: [{ label: 'After' }] };
  channel.emit('storyArgsUpdated', { storyId: story.id, args: story.args });
  assert.equal(scheduled, true);
  module.ControlsPreviewPanel({ active: true, renderPanel });
  assert.deepEqual(renderedLabels, ['Before', 'After']);
  cleanup();
  scheduled = false;
  channel.emit('storyArgsUpdated', { storyId: story.id, args: { items: [] } });
  assert.equal(scheduled, false);
});

test('native Controls places deletion beside conditional actions and shows it when unchanged', async (t) => {
  const previous = { CONFIG_TYPE: globalThis.CONFIG_TYPE, MutationObserver: globalThis.MutationObserver };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  globalThis.CONFIG_TYPE = 'DEVELOPMENT';
  let actionContainer = null;
  let notify;
  globalThis.MutationObserver = class {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() {}
  };
  const root = { querySelector: (selector) => selector.includes('Reset changes') && actionContainer ? { parentElement: actionContainer } : null };
  const state = [];
  let hookIndex = 0;
  let effects = 0;
  const api = { getCurrentStoryData: () => ({ id: 'example--first', importPath: './src/example.stories.jsx', type: 'story', argTypes: {} }) };
  const module = await loadControls({ useStorybookApi: () => api, useParameter: () => ({}) },
    '../src/addons/attribute-builder/controlsPreviewPanel.jsx', {
      useEffect: (callback) => { effects += 1; if (effects === 2) callback(); },
      useRef: () => ({ current: root }),
      useState: (initial) => {
        const index = hookIndex++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (update) => { state[index] = typeof update === 'function' ? update(state[index]) : update; }];
      },
    });
  const panel = React.createElement('native-panel', null, React.createElement('native-controls', { saveStory() {} }));
  hookIndex = 0;
  const wrapped = module.ControlsPreviewPanel({ active: true, renderPanel: () => panel }).props.children.props.children;
  /** Render the native wrapper after a Storybook action-bar update. */
  const render = () => { hookIndex = 1; return wrapped.type(wrapped.props); };
  let tree = render();
  assert.equal(React.Children.toArray(tree.props.children).length, 2);
  assert.equal(React.Children.toArray(tree.props.children)[1].props.api, undefined);
  actionContainer = {};
  notify();
  tree = render();
  assert.equal(React.Children.toArray(tree.props.children)[1].props.api, api);
  actionContainer = null;
  notify();
  assert.equal(React.Children.toArray(render().props.children).length, 2);
});

test('Icon Picker metadata round-trips without a per-attribute catalog', async () => {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/addons/attribute-builder/formModel.js', import.meta.url))],
    bundle: true, platform: 'node', format: 'cjs', write: false,
  });
  const module = { exports: {} };
  Function('module', 'exports', result.outputFiles[0].text)(module, module.exports);
  const { createEmptyForm, attributeToForm, formToPayload } = module.exports;
  const form = { ...createEmptyForm(), key: 'icon', label: 'Icon', description: 'Choose an icon',
    control: 'icon' };
  const payload = formToPayload(form);
  assert.equal(payload.definition.control, 'icon');
  const loaded = attributeToForm('icon', payload.definition, '');
  assert.equal(loaded.control, 'icon');
  assert.equal(Object.hasOwn(loaded, 'iconSelection'), false);
  assert.deepEqual(buildArgTypes({ icon: payload.definition }).icon.control, payload.definition.control);
  assert.throws(() => formToPayload({ ...form, type: 'number' }), /String value type/);
});

test('consumer configuration embeds a local catalog in development and production without static directories', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'storybook-icon-catalog-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const rootDir = path.join(directory, 'consumer');
  fs.mkdirSync(path.join(rootDir, 'icons'), { recursive: true });
  const filename = path.join(rootDir, 'icons', 'selection.json');
  const catalog = { icons: [{ properties: { name: 'home' }, icon: { paths: ['M0 0z'], tags: ['</script>'] } }] };
  fs.writeFileSync(filename, JSON.stringify(catalog));
  const config = { caweb: { iconSelection: './icons/selection.json' } };
  const main = createMainConfig(config, { rootDir, configDir: rootDir });
  assert.deepEqual(main.staticDirs, []);
  const options = main.addons.at(-1).options;
  assert.equal(options.iconSelection, config.caweb.iconSelection);
  for (const configType of ['DEVELOPMENT', 'PRODUCTION']) {
    const head = managerHead('', { ...options, configType });
    const context = {};
    Function('globalThis', head.replace(/^<script>|<\/script>$/g, ''))(context);
    assert.deepEqual(context.__CAWEB_STORYBOOK_OPTIONS__.iconCatalog, selectionIcons(catalog));
    assert.doesNotMatch(head, /"<\/script>/);
  }
  assert.match(managerHead('', { rootDir, iconSelection: filename }), /iconCatalog/);
  for (const iconSelection of ['', ' ', null, {}, 'https://example.com/selection.json']) {
    assert.throws(() => getConfigOptions({ caweb: { iconSelection } }, rootDir), /iconSelection/);
  }
  assert.equal(getConfigOptions({}, rootDir).iconSelection, undefined);
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(getConfigOptions({ iconSelection: './legacy.json' }, rootDir).iconSelection, './legacy.json');
  assert.match(warn.mock.calls[0].arguments[0], /caweb\.iconSelection/);
  assert.equal(getConfigOptions({ iconSelection: './legacy.json', ...config }, rootDir).iconSelection, config.caweb.iconSelection);
  assert.throws(() => getConfigOptions({ iconSelection: './legacy.json', caweb: { iconSelection: null } }, rootDir), /iconSelection/);
  assert.throws(() => managerHead('', { rootDir, iconSelection: './missing.json' }), /Unable to load iconSelection file/);
  fs.writeFileSync(filename, '{invalid');
  assert.throws(() => managerHead('', options), /Unable to load iconSelection file/);
  fs.writeFileSync(filename, '{}');
  assert.throws(() => managerHead('', options), /icons array/);
  assert.throws(() => getConfigOptions({ caweb: { iconSelection: '../outside.json' } }, rootDir), /escapes rootDir/);
  const outside = path.join(directory, 'outside.json');
  fs.writeFileSync(outside, JSON.stringify(catalog));
  fs.symlinkSync(outside, path.join(rootDir, 'linked.json'));
  assert.throws(() => managerHead('', { rootDir, iconSelection: './linked.json' }), /escapes rootDir/);
});

test('selection.json catalogs provide searchable names and safe SVG preview data', () => {
  const catalog = { icons: [{ properties: { name: 'home' }, icon: { paths: ['M0 0h10v10z'], tags: ['house'] } }] };
  assert.deepEqual(selectionIcons(catalog), [{ name: 'home', paths: ['M0 0h10v10z'], width: 1024, tags: ['house'] }]);
  assert.throws(() => selectionIcons({}), /icons array/);
  assert.throws(() => selectionIcons({ icons: [catalog.icons[0], catalog.icons[0]] }), /unique name/);
  assert.throws(() => selectionIcons({ icons: [{ properties: { name: 'bad' }, icon: { paths: [null] } }] }), /SVG paths/);
});

test('inline icon controls use the shared catalog and preserve native rows and callbacks', async (t) => {
  const previous = globalThis.__CAWEB_STORYBOOK_OPTIONS__;
  const icons = selectionIcons({ icons: [{ properties: { name: 'home' }, icon: { paths: ['M0 0z'] } }] });
  globalThis.__CAWEB_STORYBOOK_OPTIONS__ = { iconCatalog: icons };
  t.after(() => {
    if (previous === undefined) delete globalThis.__CAWEB_STORYBOOK_OPTIONS__;
    else globalThis.__CAWEB_STORYBOOK_OPTIONS__ = previous;
  });
  const rows = {
    later: { name: 'Later', priority: 4, control: 'text', table: { category: 'Body' } },
    following: { name: 'Following', priority: 4.5, control: 'text', table: { category: 'Body' } },
    early: { name: 'Early', priority: 1.5, control: 'text', table: { category: 'Body' } },
    icon: { name: 'Icon', priority: 2, control: 'icon', table: { category: 'Body' } },
    otherIcon: { name: 'Other Icon', priority: 5, control: { type: 'icon' }, table: { category: 'Body' } },
    hidden: { priority: 3, control: 'text', if: { arg: 'show', eq: true }, table: { category: 'Body' } },
    title: { priority: 1, control: 'text', table: { category: 'Header' } },
    subtitle: { priority: 1.2, control: 'text', table: { category: 'Header' } },
  };
  const updates = [];
  const resets = [];
  const args = { icon: 'home', title: 'Heading', show: false };
  const module = await loadControls({
    useArgs: () => [args, (update) => updates.push(update), (keys) => resets.push(keys), args],
    useArgTypes: () => rows, useGlobals: () => [{}], useParameter: () => ({}),
    useStorybookApi: () => ({ getCurrentStoryData: () => ({ type: 'story' }) }),
  });
  const groups = module.iconControlGroups(rows, args, {}, {});
  assert.deepEqual(groups.map((group) => group.entries.map(([key]) => key)),
    [['title', 'subtitle'], ['early', 'icon', 'later', 'following', 'otherIcon']]);
  assert.deepEqual(module.iconControlGroups(rows, args, {}, { include: /icon/ }).flatMap((group) => group.entries.map(([key]) => key)), ['icon']);
  const tree = module.default({ saveStory() {} });
  const pickers = find(tree, (node) => typeof node.type === 'function' && node.props.icons);
  assert.equal(pickers.length, 2);
  assert.ok(pickers.every((picker) => picker.props.icons === icons));
  const picker = pickers[0];
  const visualPicker = picker.type(picker.props);
  assert.equal(visualPicker.props.icons, icons);
  const svg = visualPicker.props.renderIcon(icons[0]);
  assert.equal(svg.type, 'svg');
  assert.equal(svg.props.children[0].props.d, 'M0 0z');
  assert.equal(picker.type({ ...picker.props, icons: undefined }).props.role, 'alert');
  picker.props.onChange('search');
  assert.deepEqual(updates, [{ icon: 'search' }]);
  assert.equal(picker.props.value, 'home');
  const nativeRows = find(tree, (node) => node.type === 'native-args-table');
  assert.deepEqual(nativeRows.map((node) => Object.keys(node.props.rows)), [['title', 'subtitle'], ['early'], ['later', 'following']]);
  assert.deepEqual(find(tree, (node) => typeof node.props.showHeader === 'boolean').map((node) => node.props.showHeader),
    [true, true, false]);
  find(tree, (node) => node.type === 'button' && React.Children.toArray(node.props.children).join('') === 'Reset Icon')[0].props.onClick();
  assert.deepEqual(resets, [['icon']]);
});

test('category disclosures hide all their subsections and preserve independent collapse state', async () => {
  const state = [];
  let hookIndex = 0;
  const rows = {
    first: { control: 'text', priority: 1, table: { category: '\u200BHeader', subcategory: 'Title' } },
    second: { control: 'text', priority: 2, table: { category: '\u200BHeader', subcategory: 'Design' } },
    body: { control: 'text', priority: 3, table: { category: 'Body' } },
  };
  const module = await loadControls({
    useArgs: () => [{}, () => {}, () => {}, {}], useArgTypes: () => rows,
    useGlobals: () => [{}], useParameter: () => ({}),
    useStorybookApi: () => ({ getCurrentStoryData: () => ({ type: 'story' }) }),
  }, undefined, {
    useState: (initial) => {
      const index = hookIndex++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (update) => { state[index] = typeof update === 'function' ? update(state[index]) : update; }];
    },
  });
  /** Render a new pass using retained hook state. */
  const render = () => {
    hookIndex = 0;
    return module.default({ saveStory() {} });
  };
  /** Find a disclosure by its accessible name. */
  const disclosure = (tree, label) => find(tree, (node) => node.props['aria-label'] === label)[0];
  /** Return controls currently mounted inside expanded sections. */
  const visibleKeys = (tree) => find(tree, (node) => node.type === 'native-args-table').flatMap((node) => Object.keys(node.props.rows));
  let tree = render();
  assert.equal(find(tree, (node) => node.props['aria-label'] === 'Hide Header items').length, 1);
  assert.deepEqual(visibleKeys(tree), ['first', 'second', 'body']);
  assert.deepEqual(find(tree, (node) => typeof node.props.showHeader === 'boolean').map((node) => node.props.showHeader),
    [true, false, true]);
  disclosure(tree, 'Hide Title items').props.onClick();
  tree = render();
  assert.deepEqual(visibleKeys(tree), ['second', 'body']);
  assert.deepEqual(find(tree, (node) => typeof node.props.showHeader === 'boolean').map((node) => node.props.showHeader),
    [true, true]);
  disclosure(tree, 'Hide Header items').props.onClick();
  tree = render();
  assert.equal(disclosure(tree, 'Show Header items').props['aria-expanded'], false);
  assert.equal(disclosure(tree, 'Hide Design items'), undefined);
  assert.deepEqual(visibleKeys(tree), ['body']);
  disclosure(tree, 'Show Header items').props.onClick();
  tree = render();
  assert.equal(disclosure(tree, 'Show Title items').props['aria-expanded'], false);
  assert.deepEqual(visibleKeys(tree), ['second', 'body']);
});

test('native story actions open the create dialog, retain errors, and disable editing while saving', async (t) => {
  const previous = globalThis.CONFIG_TYPE;
  globalThis.CONFIG_TYPE = 'DEVELOPMENT';
  t.after(() => {
    if (previous === undefined) delete globalThis.CONFIG_TYPE;
    else globalThis.CONFIG_TYPE = previous;
  });
  const state = [];
  let hookIndex = 0;
  const resets = [];
  const created = [];
  let failCreate = true;
  let finishSave;
  const module = await loadControls({
    useArgs: () => [{ title: 'Edited' }, () => {}, (keys) => resets.push(keys), { title: 'Initial' }],
    useArgTypes: () => ({ title: { control: 'text' } }), useGlobals: () => [{}], useParameter: () => ({}),
    useStorybookApi: () => ({ getCurrentStoryData: () => ({ type: 'story' }) }),
  }, undefined, {
    useState: (initial) => {
      const index = hookIndex++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (update) => { state[index] = typeof update === 'function' ? update(state[index]) : update; }];
    },
  });
  /** Render the controls using retained action state. */
  const render = () => {
    hookIndex = 0;
    return module.default({
      saveStory: () => new Promise((resolve) => { finishSave = resolve; }),
      createStory: (name) => {
        if (failCreate) throw new Error('Cannot create this story');
        created.push(name);
      },
    });
  };
  /** Find a native action button by its accessible label. */
  const action = (tree, label) => find(tree, (node) => node.props.ariaLabel === label)[0];
  /** Find the native create-story dialog and its submit action. */
  const dialog = (tree) => action(tree, 'Create new story');
  const create = (tree) => find(tree, (node) => node.props.type === 'submit')[0];
  const submit = (tree) => find(tree, (node) => node.props.id === 'create-new-story-form')[0]
    .props.onSubmit({ preventDefault() {} });
  let tree = render();
  action(tree, 'Reset changes').props.onClick();
  assert.deepEqual(resets, [undefined]);
  assert.equal(dialog(tree).props.open, false);
  action(tree, 'Create new story with these settings').props.onClick();
  tree = render();
  assert.equal(dialog(tree).props.open, true);
  assert.equal(create(tree).props.disabled, true);
  find(tree, (node) => node.props.placeholder === 'Story export name')[0].props.onChange({ target: { value: 'New story' } });
  tree = render();
  assert.equal(create(tree).props.disabled, false);
  await submit(tree);
  tree = render();
  assert.equal(dialog(tree).props.open, true);
  assert.equal(find(tree, (node) => node.type === 'modal-error')[0].props.children, 'Cannot create this story');
  failCreate = false;
  await submit(tree);
  tree = render();
  assert.deepEqual(created, ['NewStory']);
  assert.equal(dialog(tree).props.open, false);
  const saving = action(tree, 'Save changes to story').props.onClick();
  tree = render();
  for (const label of ['Reset changes', 'Saving changes to story', 'Create new story with these settings']) {
    assert.equal(action(tree, label).props.disabled, true);
  }
  finishSave();
  await saving;
  assert.equal(action(render(), 'Save changes to story').props.disabled, false);
});

test('story actions appear outside scrolling controls only for editable unsaved stories and disappear on reset', async (t) => {
  const previous = globalThis.CONFIG_TYPE;
  t.after(() => {
    if (previous === undefined) delete globalThis.CONFIG_TYPE;
    else globalThis.CONFIG_TYPE = previous;
  });
  let args = { icon: 'edited' };
  const initialArgs = { icon: 'initial' };
  let options = {};
  let story = { type: 'story' };
  let rows = { icon: { control: 'icon' } };
  const module = await loadControls({
    useArgs: () => [args, () => {}, () => { args = initialArgs; }, initialArgs],
    useArgTypes: () => rows, useGlobals: () => [{}], useParameter: () => options,
    useStorybookApi: () => ({ getCurrentStoryData: () => story }),
  });
  /** Render the panel for the current story and Controls settings. */
  const render = () => module.default({ saveStory() {}, createStory() {} });
  /** Find the story-level reset action without counting per-icon resets. */
  const actions = (tree) => find(tree, (node) => node.props.ariaLabel === 'Reset changes');
  globalThis.CONFIG_TYPE = 'DEVELOPMENT';
  const tree = render();
  assert.equal(actions(tree).length, 1);
  const [content, bar] = React.Children.toArray(tree.props.children).filter(React.isValidElement);
  assert.equal(actions(content).length, 0);
  assert.equal(actions(bar).length, 1);
  actions(tree)[0].props.onClick();
  assert.equal(actions(render()).length, 0);
  args = { icon: 'edited' };
  options = { disableSaveFromUI: true };
  assert.equal(actions(render()).length, 0);
  options = {};
  for (const current of [{ type: 'docs' }, { type: 'story', subtype: 'test' }]) {
    story = current;
    assert.equal(actions(render()).length, 0);
  }
  story = { type: 'story' };
  globalThis.CONFIG_TYPE = 'PRODUCTION';
  assert.equal(actions(render()).length, 0);
  globalThis.CONFIG_TYPE = 'DEVELOPMENT';
  rows = {};
  assert.equal(actions(render()).length, 0);
});

test('delete story requires confirmation, reports failures, and selects another story after success', async (t) => {
  const previous = { fetch: globalThis.fetch, CONFIG_TYPE: globalThis.CONFIG_TYPE };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  globalThis.CONFIG_TYPE = 'DEVELOPMENT';
  const state = [];
  let hookIndex = 0;
  const module = await loadControls({}, '../src/addons/attribute-builder/DeleteStory.jsx', {
    useState: (initial) => {
      const index = hookIndex++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (update) => { state[index] = typeof update === 'function' ? update(state[index]) : update; }];
    },
  });
  let current = { type: 'story', id: 'example--first', importPath: './src/example.stories.jsx', name: 'First' };
  const selected = [];
  const api = {
    getCurrentStoryData: () => current,
    getIndex: () => ({ entries: { first: current, second: { id: 'example--second', type: 'story' } } }),
    selectStory: (id) => selected.push(id),
  };
  /** Render the delete control with its retained dialog state. */
  const render = () => { hookIndex = 0; return module.default({ api }); };
  const dialog = (tree) => find(tree, (node) => node.type !== 'button' && node.props.ariaLabel === 'Delete story')[0];
  const button = (tree, label) => find(tree, (node) => node.type === 'button' && node.props.ariaLabel === label)[0];
  const confirm = (tree) => find(tree, (node) => node.type === 'button' && node.props.children === 'Delete')[0];
  assert.equal(module.canDeleteStory(current), true);
  assert.equal(module.canDeleteStory({ ...current, refId: 'external' }), false);
  assert.equal(module.canDeleteStory(current, { disableSaveFromUI: true }), false);
  globalThis.CONFIG_TYPE = 'PRODUCTION';
  assert.equal(module.canDeleteStory(current), false);
  globalThis.CONFIG_TYPE = 'DEVELOPMENT';
  let tree = render();
  assert.equal(dialog(tree).props.open, false);
  button(tree, 'Delete story').props.onClick();
  tree = render();
  assert.equal(dialog(tree).props.open, true);
  dialog(tree).props.onOpenChange(false);
  assert.equal(dialog(render()).props.open, false);
  button(render(), 'Delete story').props.onClick();
  let sent;
  globalThis.fetch = async (url, options) => {
    sent = { url, ...options };
    return new Response(JSON.stringify({ error: 'Cannot delete' }), { status: 409, headers: { 'Content-Type': 'application/json' } });
  };
  await confirm(render()).props.onClick();
  tree = render();
  assert.equal(dialog(tree).props.open, true);
  assert.equal(find(tree, (node) => node.type === 'modal-error')[0].props.children, 'Cannot delete');
  assert.deepEqual(JSON.parse(sent.body), { storyId: current.id, importPath: current.importPath });
  globalThis.fetch = async () => new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json' } });
  await confirm(tree).props.onClick();
  assert.equal(dialog(render()).props.open, false);
  assert.deepEqual(selected, ['example--second']);
  button(render(), 'Delete story').props.onClick();
  current = { ...current, id: 'example--second' };
  await confirm(render()).props.onClick();
  assert.match(find(render(), (node) => node.type === 'modal-error')[0].props.children, /selected story changed/);
});

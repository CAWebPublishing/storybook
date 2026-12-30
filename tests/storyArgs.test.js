import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseAsync, transformAsync } from '@babel/core';
import { STORY_ARGS_UPDATED, STORY_PREPARED } from 'storybook/internal/core-events';
import { includeConditionalArg } from 'storybook/internal/csf';
import { StoryIndexGenerator } from 'storybook/internal/core-server';
import { loadAllPresets } from 'storybook/internal/common';
import { fileURLToPath } from 'node:url';
import { applyPriorityOrder, buildArgs as buildSourceArgs, buildArgTypes as buildSourceArgTypes } from '../src/utils/buildArgTypes.js';
import { arrayConditionMirrorKey, includesMirrorKey, matchesArrayControlCondition, parseArrayConditionMirror, parseIncludesMirror } from '../src/utils/includesMirror.js';
import { previewHtml, previewJsx } from '@caweb/storybook/addons/element-builder/treeModel.js';
import { clearControlsPreview, refreshControlsPreview, saveControlsStory, sendControlsPreview, updateControlsPreview } from '@caweb/storybook/addons/attribute-builder/controlsPreview.js';
import { buildArgTypes } from '@caweb/storybook/utils/buildArgTypes.js';
import { ATTRIBUTES_UPDATED_EVENT, CONTROLS_PREVIEW_EVENT, CONTROLS_PREVIEW_READY_EVENT, LIVE_PREVIEW_EVENT, LIVE_PREVIEW_CLEAR_EVENT, LIVE_PREVIEW_READY_EVENT } from '@caweb/storybook/addons/shared/events.js';
import { NESTED_CONTROLS_EVENT, NESTED_CONTROLS_READY_EVENT, FRIENDLY_EDITOR_SAVE_EVENT, FRIENDLY_EDITOR_SAVE_RESULT_EVENT,
  PROJECT_VALUES_PERSISTED_EVENT, PROJECT_VALUES_PERSISTED_RESULT_EVENT } from '../src/addons/shared/events.js';
import { clearControlsPreview as clearSourceControlsPreview, sendControlsPreview as sendSourceControlsPreview, updateControlsPreview as updateSourceControlsPreview,
  saveControlsStory as saveSourceControlsStory } from '../src/addons/attribute-builder/controlsPreview.js';

/** Find the first Babel AST node matching a predicate. */
function findAstNode(node, predicate) {
  if (!node || typeof node !== 'object') return;
  if (predicate(node)) return node;
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      const found = findAstNode(child, predicate);
      if (found) return found;
    }
  }
}

test('Storybook indexes deprecated components last while retaining existing story sort rules', async (t) => {
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-story-sort-'));
  t.after(() => fs.rmSync(configDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(configDir, 'main.mjs'),
    'export const storySorts = (existing) => [...existing, (a, b) => b.title.localeCompare(a.title)];\n');
  const presets = await loadAllPresets({
    configDir, configType: 'DEVELOPMENT', isCritical: true,
    corePresets: [{ name: fileURLToPath(new URL('../src/preset.js', import.meta.url)), options: { docs: false } }],
  });
  const entries = [
    { id: 'old-docs', title: 'Components/Deprecated/Panel', name: 'Docs', type: 'docs' },
    { id: 'alpha', title: 'Components/Alpha', name: 'Default', type: 'story' },
    { id: 'old-story', title: 'Components/Deprecated/Panel', name: 'Default', type: 'story' },
    { id: 'zulu', title: 'Components/Zulu', name: 'Default', type: 'story' },
    { id: 'named-deprecated', title: 'Components/Deprecated', name: 'Default', type: 'story' },
    { id: 'semantic-old', title: 'Semantics/Footer/Deprecated/Widget', name: 'Default', type: 'story' },
    { id: 'semantic', title: 'Semantics/Footer/Links', name: 'Default', type: 'story' },
  ];
  const generator = new StoryIndexGenerator([], {
    workingDir: process.cwd(), configDir: process.cwd(), indexers: [], docs: {},
    storySorts: await presets.apply('storySorts', []),
  });
  const files = entries.map((entry) => ({
    absolutePath: `/${entry.id}.stories.js`,
    extracted: {
      type: 'stories',
      entries: [{ ...entry, importPath: `./${entry.id}.stories.js`, extra: { stats: {} } }],
    },
  }));
  const { storyIndex } = await generator.buildIndex(files, []);
  assert.deepEqual(Object.keys(storyIndex.entries), [
    'semantic', 'zulu', 'named-deprecated', 'alpha', 'semantic-old', 'old-docs', 'old-story',
  ]);
});

test('Controls keeps category and row priorities when conditional fields are toggled', async () => {
  const commonSource = fs.readFileSync(new URL('../node_modules/storybook/dist/core-server/presets/common-manager.js', import.meta.url), 'utf8');
  const commonAst = await parseAsync(commonSource, { babelrc: false, configFile: false });
  const grouping = findAstNode(commonAst, (node) => node.type === 'VariableDeclarator' && node.id.name === 'groupRows');
  assert.ok(grouping);
  const groupRows = Function('sortFns', `return (${commonSource.slice(grouping.init.start, grouping.init.end)});`)({ none: null });
  const source = fs.readFileSync(new URL('../src/preview.js', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const enhancer = findAstNode(ast, (node) => node.type === 'ObjectProperty' && node.key.name === 'argTypesEnhancers').value.elements[0];
  const enhance = Function('applyPriorityOrder', 'argTypesByStoryId',
    `return (${source.slice(enhancer.start, enhancer.end)});`)(applyPriorityOrder, new Map());
  const definitions = {
    detail: { type: 'string', priority: 5, category: 'Style' },
    heading: { type: 'string', priority: 2, category: 'Header' },
    layout: { type: 'string', priority: 1, category: 'Style', if: { arg: 'show', eq: true } },
    title: { type: 'string', priority: 6, category: 'Header', if: { arg: 'show', truthy: true } },
    image: { type: 'string', priority: 3, category: 'Style', if: { arg: 'show', eq: false } },
  };
  for (const argTypes of [
    buildSourceArgTypes(definitions),
    enhance({ argTypes: Object.fromEntries(Object.entries(buildSourceArgTypes(definitions)).reverse()) }),
  ]) {
    for (const show of [false, true, undefined, false]) {
      const visible = Object.fromEntries(Object.entries(argTypes)
        .filter(([, row]) => !row.table?.disable && includeConditionalArg(row, { show }, {})));
      const groups = groupRows(visible, 'none');
      assert.deepEqual(Object.keys(groups.sections), ['\u200BStyle', '\u200B\u200BHeader']);
      assert.deepEqual(groups.sections['\u200BStyle'].ungrouped.map((row) => row.key),
        show === true ? ['layout', 'detail'] : show === false ? ['image', 'detail'] : ['detail']);
      assert.deepEqual(groups.sections['\u200B\u200BHeader'].ungrouped.map((row) => row.key),
        show === true ? ['heading', 'title'] : ['heading']);
    }
  }
});

/** Extract the story-argument subscription helper for isolated behavior tests. */
async function loadStoryArgsObserver() {
  const source = fs.readFileSync(new URL('../src/addons/element-builder/index.jsx', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const declaration = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'observeStoryArgs');
  assert.ok(declaration, 'Element Builder must subscribe to story args');
  return Function('STORY_ARGS_UPDATED', 'STORY_PREPARED', `return (${source.slice(declaration.start, declaration.end)});`)(STORY_ARGS_UPDATED, STORY_PREPARED);
}

test('Controls updates refresh previews for the current story and stop after cleanup', async () => {
  const observeStoryArgs = await loadStoryArgsObserver();
  const channel = new EventEmitter();
  let story = { id: 'first', type: 'story', args: { show: false, title: 'Initial' } };
  const api = { getCurrentStoryData: () => story };
  const node = {
    tag: 'div',
    visibility: { attr: 'show', when: true },
    text: '{{title}}',
    attrs: { classnames: ['title-{{title}}'] },
    children: [],
  };
  let currentArgs;
  const stop = observeStoryArgs(channel, api, story.id, (args) => { currentArgs = args; });
  assert.equal(previewHtml([node], currentArgs), '');

  channel.emit(STORY_ARGS_UPDATED, { storyId: 'other', args: { show: true, title: 'Wrong' } });
  assert.equal(previewHtml([node], currentArgs), '');

  channel.emit(STORY_ARGS_UPDATED, { storyId: 'first', args: { show: true, title: 'Updated' } });
  assert.equal(previewHtml([node], currentArgs), '<div class="title-Updated">Updated</div>');
  assert.match(previewJsx('example', [node], {}, currentArgs), /"title":"Updated"/);

  channel.emit(STORY_ARGS_UPDATED, { storyId: 'first', args: { show: true } });
  assert.equal(previewHtml([node], currentArgs), '<div class="title-"></div>');
  stop();
  channel.emit(STORY_ARGS_UPDATED, { storyId: 'first', args: { show: false } });
  assert.equal(currentArgs.show, true);

  story = { id: 'second', type: 'story', args: { show: false } };
  const stopSecond = observeStoryArgs(channel, api, story.id, (args) => { currentArgs = args; });
  assert.equal(previewHtml([node], currentArgs), '');
  channel.emit(STORY_ARGS_UPDATED, { storyId: 'first', args: { show: true } });
  assert.equal(currentArgs.show, false);
  stopSecond();
});

test('prepared story arguments initialize interpolation after the builder mounts', async () => {
  const observeStoryArgs = await loadStoryArgsObserver();
  const channel = new EventEmitter();
  const api = { getCurrentStoryData: () => ({ id: 'first', type: 'story' }) };
  const node = {
    tag: 'div',
    text: '{{title}}',
    attrs: { classnames: ['style-{{layout}}'] },
    children: [],
  };
  let currentArgs;
  const stop = observeStoryArgs(channel, api, 'first', (args) => { currentArgs = args; });
  assert.equal(previewHtml([node], currentArgs), '<div class="style-"></div>');

  channel.emit(STORY_PREPARED, { id: 'other', args: { title: 'Wrong', layout: 'wrong' } });
  assert.equal(previewHtml([node], currentArgs), '<div class="style-"></div>');
  channel.emit(STORY_PREPARED, { id: 'first', args: { title: 'Heading', layout: 'wide' } });
  assert.equal(previewHtml([node], currentArgs), '<div class="style-wide">Heading</div>');

  stop();
  channel.emit(STORY_PREPARED, { id: 'first', args: { title: 'Late', layout: 'late' } });
  assert.equal(currentArgs.title, 'Heading');
});

test('preview decorators use Storybook hooks through rerenders and effect cleanup', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const storybook = await import('storybook/preview-api');
  const source = fs.readFileSync(new URL('../src/preview.js', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const declaration = (name) => {
    const node = ast.program.body.find((item) => item.type === 'VariableDeclaration' &&
      item.declarations.some((entry) => entry.id.name === name));
    assert.ok(node, `Missing ${name}`);
    return source.slice(node.start, node.end);
  };
  const hook = (name) => {
    const statement = ast.program.body.find((item) => item.type === 'ImportDeclaration' &&
      item.specifiers.some((specifier) => specifier.local.name === name));
    assert.ok(statement, `Missing ${name} import`);
    return statement.source.value === 'react' ? React[name] : storybook[name];
  };
  const factory = ast.program.body.find((item) => item.type === 'ExportNamedDeclaration' &&
    item.declaration?.id?.name === 'createValidationDecorator').declaration;
  const { code } = await transformAsync(
    `${declaration('syncIncludesDecorator')}\n${source.slice(factory.start, factory.end)}`,
    { babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]] }
  );
  const parent = { dispatchEvent() {} };
  let cleaned = false;
  const decorators = Function(
    'React', 'addons', 'useArgs', 'useEffect', 'useState', 'matchesArrayControlCondition', 'parseArrayConditionMirror',
    'observeControlsPreview', 'argTypesByStoryId', 'getValidationErrors', 'window', 'CustomEvent', 'validateHref',
    'NESTED_CONTROLS_EVENT', 'NESTED_CONTROLS_READY_EVENT',
    `${code}; return [syncIncludesDecorator, createValidationDecorator(validateHref)];`
  )(
    React, storybook.addons, hook('useArgs'), hook('useEffect'), hook('useState'),
    matchesArrayControlCondition, parseArrayConditionMirror,
    (_channel, _storyId, update) => { update({ title: { name: 'Title' } }); return () => { cleaned = true; }; },
    new Map(), (_args, types) => ({ hasDraft: Boolean(types.title), hasNested: Boolean(types.child) }),
    { parent }, class { constructor(type) { this.type = type; } }, () => ({ valid: true }),
    NESTED_CONTROLS_EVENT, NESTED_CONTROLS_READY_EVENT
  );
  const hooks = new storybook.HooksContext();
  const render = storybook.applyHooks(storybook.defaultDecorateStory)(
    () => React.createElement('span', null, 'Story'), decorators
  );
  const context = { id: 'preview-hooks', args: {}, globals: {}, parameters: {}, hooks };
  assert.match(renderToStaticMarkup(render(context)), /Story/);
  hooks.triggerEffects();
  assert.match(renderToStaticMarkup(render(context)), /Story/);
  hooks.triggerEffects();
  assert.deepEqual(parent.__CAWEB_CONTROL_ERRORS__, { hasDraft: true, hasNested: false });
  storybook.addons.getChannel().emit(NESTED_CONTROLS_EVENT, {
    storyId: context.id, argTypes: { child: { name: 'Child', validation: { type: 'url' } } },
  });
  assert.match(renderToStaticMarkup(render(context)), /Story/);
  hooks.triggerEffects();
  assert.deepEqual(parent.__CAWEB_CONTROL_ERRORS__, { hasDraft: true, hasNested: true });
  hooks.clean();
  assert.equal(cleaned, true);
});

test('includes preview synchronizes story-safe mirror names with special characters', async () => {
  const React = await import('react');
  const source = fs.readFileSync(new URL('../src/preview.js', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const declaration = ast.program.body.find((item) => item.type === 'VariableDeclaration' &&
    item.declarations.some((entry) => entry.id.name === 'syncIncludesDecorator'));
  const { code } = await transformAsync(source.slice(declaration.start, declaration.end), {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const key = includesMirrorKey('nestedv2_3_one_tags', 'web-link');
  const args = { nestedv2_3_one_tags: ['web-link'], [key]: false, tags: ['old'], __tags_includes_old: false };
  for (const rule of [
    { arg: 'choices', isEmpty: true }, { arg: 'choices', isNotEmpty: true },
    { arg: 'choices', includes: 0 }, { arg: 'choices', includes: false },
  ]) {
    args[arrayConditionMirrorKey(rule)] = !matchesArrayControlCondition(rule, [0, false]);
  }
  args.choices = [0, false];
  let updates;
  const decorator = Function('React', 'useArgs', 'useEffect', 'matchesArrayControlCondition', 'parseArrayConditionMirror',
    `${code}; return syncIncludesDecorator;`)(
    React, () => [args, (value) => { updates = value; }], (effect) => effect(),
    matchesArrayControlCondition, parseArrayConditionMirror,
  );
  decorator(() => null);
  assert.deepEqual(updates, {
    [key]: true, __tags_includes_old: true,
    [arrayConditionMirrorKey({ arg: 'choices', isEmpty: true })]: false,
    [arrayConditionMirrorKey({ arg: 'choices', isNotEmpty: true })]: true,
    [arrayConditionMirrorKey({ arg: 'choices', includes: 0 })]: true,
    [arrayConditionMirrorKey({ arg: 'choices', includes: false })]: true,
  });
  assert.deepEqual(parseIncludesMirror(includesMirrorKey('tags', 'x_includes_y')), ['tags', 'x_includes_y']);
  assert.deepEqual(parseIncludesMirror(includesMirrorKey('tags', '')), ['tags', '']);
});

test('array Control conditions match initial and project args with typed membership', () => {
  const cases = [
    [{ isEmpty: true }, [], true], [{ isEmpty: true }, null, false],
    [{ isNotEmpty: true }, [{}], true], [{ isNotEmpty: true }, '', false],
    [{ includes: 0 }, [0], true], [{ includes: 0 }, ['0'], false],
    [{ includes: false }, [false], true], [{ includes: false }, [0], false],
    [{ includes: '' }, [''], true], [{ includes: 'web' }, [{ platform: 'web' }], true],
  ];
  for (const [condition, value, expected] of cases) {
    const rule = { arg: 'choices', ...condition };
    const attributes = { title: { if: rule } };
    const key = arrayConditionMirrorKey(rule);
    assert.deepEqual(parseArrayConditionMirror(key), rule);
    const args = buildSourceArgs(attributes, { choices: value });
    assert.equal(args[key], expected);
    assert.equal(includeConditionalArg(buildSourceArgTypes(attributes).title, args, {}), expected);
    const projectTypes = buildSourceArgTypes({ title: {
      if: { arg: 'project.choices', source: 'project', ...condition },
    } }, {}, { choices: value });
    assert.equal(projectTypes.title.if.eq, expected);
  }
});

test('array condition draft previews refresh hidden args and restore them on discard', () => {
  const story = { id: 'array-condition-draft', type: 'story', args: { choices: [] }, argTypes: {} };
  const api = {
    getCurrentStoryData: () => story,
    getData: () => story,
    updateStory: (_id, update) => Object.assign(story, update),
    updateStoryArgs: (_story, update) => Object.assign(story.args, update),
    emit() {},
  };
  const owner = {};
  const attributes = { choices: { type: 'array' }, title: { type: 'string' } };
  for (const [condition, value, expected] of [
    [{ isEmpty: true }, [], true], [{ isNotEmpty: true }, [], false],
    [{ includes: false }, [false], true], [{ includes: 0 }, ['0'], false],
  ]) {
    story.args.choices = value;
    const rule = { arg: 'choices', ...condition };
    const key = arrayConditionMirrorKey(rule);
    updateSourceControlsPreview({
      api, storyId: story.id, owner, attributes, defaults: {}, selectedKey: 'title',
      payload: { key: 'title', definition: { type: 'string', if: rule } },
    });
    assert.equal(story.args[key], expected);
    assert.equal(includeConditionalArg(story.argTypes.title, story.args, {}), expected);
    clearSourceControlsPreview(api, story.id, owner);
    assert.equal(story.args[key], undefined);
    assert.deepEqual(story.argTypes, {});
  }
});

test('validation reports cross-origin restrictions without swallowing unexpected errors', async () => {
  const source = fs.readFileSync(new URL('../src/preview.js', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const factory = ast.program.body.find((item) => item.type === 'ExportNamedDeclaration' &&
    item.declaration?.id?.name === 'createValidationDecorator').declaration;
  const { code } = await transformAsync(source.slice(factory.start, factory.end), {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  for (const error of [new DOMException('Blocked frame', 'SecurityError'), new Error('Unexpected error')]) {
    const warnings = [];
    const parent = {};
    Object.defineProperty(parent, '__CAWEB_CONTROL_ERRORS__', { set() { throw error; } });
    const decorator = Function(
      'React', 'addons', 'useArgs', 'useEffect', 'useState', 'observeControlsPreview',
      'argTypesByStoryId', 'getValidationErrors', 'window', 'console',
      'NESTED_CONTROLS_EVENT', 'NESTED_CONTROLS_READY_EVENT',
      `${code}; return createValidationDecorator(() => {});`
    )(
      { createElement: () => 'Story' }, { getChannel: () => ({ on() {}, off() {}, emit() {} }) },
      () => [{}], (effect) => effect(), () => [null, () => {}], () => () => {},
      new Map(), () => ({}), { parent }, { warn: (...args) => warnings.push(args) },
      NESTED_CONTROLS_EVENT, NESTED_CONTROLS_READY_EVENT
    );
    if (error.name === 'SecurityError') {
      assert.equal(decorator(() => {}, { id: 'cross-origin' }), 'Story');
      assert.equal(warnings.length, 1);
      assert.equal(warnings[0][1], error);
    } else {
      assert.throws(() => decorator(() => {}, { id: 'unexpected' }), (thrown) => thrown === error);
      assert.equal(warnings.length, 0);
    }
  }
});

test('clean builder instances do not clear another instance’s unsaved preview', async () => {
  const source = fs.readFileSync(new URL('../src/addons/element-builder/index.jsx', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const getFunction = (name) => {
    const node = ast.program.body.find((item) => item.type === 'FunctionDeclaration' && item.id.name === name);
    assert.ok(node, `Missing ${name}`);
    return source.slice(node.start, node.end);
  };
  const events = {
    LIVE_PREVIEW_EVENT,
    LIVE_PREVIEW_CLEAR_EVENT,
    LIVE_PREVIEW_READY_EVENT,
  };
  const livePreviewOwners = new Map();
  const observeLivePreview = Function(
    ...Object.keys(events), 'livePreviewOwners',
    `${getFunction('clearLivePreview')}\n${getFunction('observeLivePreview')}\nreturn observeLivePreview;`
  )(...Object.values(events), livePreviewOwners);
  const channel = new EventEmitter();
  const emitted = [];
  channel.on(LIVE_PREVIEW_EVENT, (payload) => emitted.push(['preview', payload]));
  channel.on(LIVE_PREVIEW_CLEAR_EVENT, (payload) => emitted.push(['clear', payload]));
  const editing = { id: 'editing', storyId: null };
  const clean = { id: 'clean', storyId: null };
  const root = { tag: 'div', children: [{ tag: 'span', text: 'New element', children: [] }] };
  const draft = { active: true, isDirty: true, elements: [root], attributes: {}, args: {} };

  livePreviewOwners.set('story', editing.id);
  const stopEditing = observeLivePreview(channel, 'story', editing, draft);
  const stopClean = observeLivePreview(channel, 'story', clean, { ...draft, isDirty: false });
  channel.emit(LIVE_PREVIEW_READY_EVENT, { storyId: 'story' });
  assert.deepEqual(emitted.map(([event]) => event), ['preview', 'preview']);
  assert.equal(emitted[0][1].elements[0].children[0].text, 'New element');
  assert.equal(emitted[1][1].ownerId, 'editing');

  livePreviewOwners.set('story', clean.id);
  stopClean();
  const stopOtherDraft = observeLivePreview(channel, 'story', clean, draft);
  channel.emit(LIVE_PREVIEW_READY_EVENT, { storyId: 'story' });
  assert.deepEqual(emitted.slice(2).map(([, payload]) => payload.ownerId), ['clean', 'clean']);

  stopEditing();
  const stopDisabled = observeLivePreview(channel, 'story', editing, { ...draft, active: false });
  assert.deepEqual(emitted[4], ['clear', { storyId: 'story', ownerId: 'editing' }]);
  assert.equal(livePreviewOwners.get('story'), 'clean');
  stopDisabled();
  stopOtherDraft();
  const stopEmptyDraft = observeLivePreview(channel, 'story', clean, { ...draft, elements: [] });
  assert.deepEqual(emitted.at(-1), ['preview', {
    storyId: 'story', ownerId: 'clean', elements: [], attributes: {}, args: {},
    projectAttributes: undefined, references: undefined,
  }]);
  stopEmptyDraft();
});

test('attribute reordering synchronizes matching builder instances and defaults', async () => {
  const source = fs.readFileSync(new URL('../src/addons/attribute-builder/index.jsx', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const extract = (name) => {
    const node = ast.program.body.find((item) => item.type === 'FunctionDeclaration' && item.id.name === name);
    assert.ok(node, `Missing ${name}`);
    return source.slice(node.start, node.end);
  };
  const channel = new EventEmitter();
  const { emitAttributesUpdated, observeAttributeUpdates } = Function(
    'addons', 'ATTRIBUTES_UPDATED_EVENT',
    `${extract('emitAttributesUpdated')}\n${extract('observeAttributeUpdates')}\nreturn { emitAttributesUpdated, observeAttributeUpdates };`
  )({ getChannel: () => channel }, ATTRIBUTES_UPDATED_EVENT);
  const received = [];
  const stopFirst = observeAttributeUpdates(channel, 'src/components/card', (attributes, defaults, order) => received.push(['first', Object.keys(attributes), defaults, order]));
  const stopSecond = observeAttributeUpdates(channel, 'src/components/card', (attributes, defaults, order) => received.push(['second', Object.keys(attributes), defaults, order]));
  const stopOther = observeAttributeUpdates(channel, 'src/components/panel', () => received.push(['other']));
  const defaults = { beta: 'B', alpha: 'A' };

  emitAttributesUpdated('src/components/card', { beta: { priority: 1 }, alpha: { priority: 2 } }, defaults, ['beta', 'alpha']);
  assert.deepEqual(received, [
    ['first', ['beta', 'alpha'], defaults, ['beta', 'alpha']],
    ['second', ['beta', 'alpha'], defaults, ['beta', 'alpha']],
  ]);
  stopFirst();
  emitAttributesUpdated('src/components/card', { alpha: { priority: 1 }, beta: { priority: 2 } }, defaults, ['alpha', 'beta']);
  assert.deepEqual(received.at(-1), ['second', ['alpha', 'beta'], defaults, ['alpha', 'beta']]);
  stopSecond();
  stopOther();
});

test('attribute choices follow stored position independently of priority', async () => {
  const source = fs.readFileSync(new URL('../src/addons/attribute-builder/formModel.js', import.meta.url), 'utf8');
  const config = fs.readFileSync(new URL('../src/addons/attribute-builder/builder.json', import.meta.url), 'utf8');
  const moduleSource = source.replace("import builderConfig from './builder.json';", `const builderConfig = ${config};`)
    .replace("'../../utils/interpolation.js'", JSON.stringify(new URL('../src/utils/interpolation.js', import.meta.url).href));
  const model = await import(`data:text/javascript,${encodeURIComponent(moduleSource)}`);
  assert.equal(model.guessDirFromTitle('Components/Deprecated/Card'), 'src/components/card');
  assert.equal(model.guessDirFromTitle('Semantics/Header/Deprecated/Navigation'), 'src/semantics/header/navigation');
  assert.equal(model.guessDirFromTitle('Semantics/Header/Utility Header'), 'src/semantics/header/utility-header');
  assert.equal(model.guessDirFromTitle('Components/Alert Box/Notices/Status Tag'), 'src/components/alert-box/notices/status-tag');
  assert.equal(model.guessDirFromTitle('Components/Alert Box/Deprecated/Status Tag'), 'src/components/alert-box/status-tag');
  assert.equal(model.guessDirFromTitle('Components/FullwidthPanel'), 'src/components/fullwidth-panel');
  assert.equal(model.guessDirFromTitle('Components/Deprecated/FullwidthPanel'), 'src/components/fullwidth-panel');
  assert.equal(model.guessDirFromTitle('Semantics/Header/MobileControls'), 'src/semantics/header/mobile-controls');
  assert.equal(model.guessDirFromTitle('Components/HTMLPanel'), 'src/components/html-panel');
  const attributes = {
    1: { priority: 2 },
    2: { priority: 1 },
    attrs: { id: 'card' },
    title: { priority: 3 },
    other: {},
  };
  assert.deepEqual(model.getOrderedAttributeKeys(attributes, ['2', 'other', '1', 'title']), ['2', 'other', '1', 'title']);
  assert.deepEqual(model.getOrderedAttributeKeys(attributes, ['title', 'missing', 'title']), ['title', '1', '2', 'other']);
  const form = model.createNewAttributeForm('Content', {
    attrs: {}, newAttribute: { priority: 40 }, existing: { priority: 3 },
  });
  assert.equal(form.key, '');
  assert.equal(form.priority, '3');
});

test('attribute drafts update Controls and canvas args without losing existing story state', async () => {
  const attributes = {
    title: { label: 'Title', description: 'Original', type: 'string', priority: 1, category: 'Content' },
    extra: { label: 'Extra', type: 'string', priority: 2, category: 'Content' },
  };
  const defaults = { title: 'Default', extra: 'Extra' };
  const originalTypes = buildArgTypes(attributes, defaults);
  originalTypes.storyOnly = { name: 'Story only', control: { type: 'text' } };
  const story = {
    id: 'preview-story', type: 'story', args: { title: 'Story override', extra: 'Extra' },
    argTypes: originalTypes,
  };
  const argsUpdates = [];
  let canvasArgs = { ...story.args };
  const api = {
    emit() {},
    getCurrentStoryData: () => story,
    getData: () => story,
    updateStory: async (_id, update) => { Object.assign(story, update); },
    updateStoryArgs: (_story, updates) => {
      argsUpdates.push(updates);
      for (const [key, value] of Object.entries(updates)) {
        if (value === undefined) delete canvasArgs[key];
        else canvasArgs[key] = value;
      }
      story.args = { ...canvasArgs };
    },
  };
  const owner = {};
  const options = {
    api, storyId: story.id, owner, attributes, defaults, selectedKey: 'title',
    payload: { key: 'title', definition: { ...attributes.title, label: 'Draft title' }, defaultValue: 'Default' },
    previewDefault: false,
  };
  await updateControlsPreview(options);
  assert.equal(story.argTypes.title.name, 'Draft title');
  assert.deepEqual(story.argTypes.title.control, { type: 'text', disable: false });
  assert.equal(story.argTypes.storyOnly.name, 'Story only');
  assert.equal(canvasArgs.title, 'Story override');
  assert.equal(argsUpdates.length, 0);

  options.payload = { ...options.payload, defaultValue: 'Draft default' };
  options.previewDefault = true;
  await updateControlsPreview(options);
  assert.equal(canvasArgs.title, 'Draft default');
  api.updateStoryArgs(story, { title: 'Changed in Controls' });
  options.payload.definition = { ...options.payload.definition, description: 'Changed description' };
  await updateControlsPreview(options);
  assert.equal(canvasArgs.title, 'Changed in Controls');
  assert.equal(story.argTypes.title.description, 'Changed description');

  await clearControlsPreview(api, story.id, owner);
  assert.equal(story.argTypes.title.name, 'Title');
  assert.equal(canvasArgs.title, 'Story override');
  assert.equal(story.argTypes.storyOnly.name, 'Story only');
});

test('Controls preview publishes complete nested metadata and clears it without replacing current values', async () => {
  const attributes = { items: { label: 'Items', description: 'Menu items', type: 'array', control: 'object',
    fields: { title: { label: 'Title', description: 'Link title', type: 'string', control: 'text' } } } };
  const story = { id: 'nested-metadata--story', type: 'story', args: { items: [{ title: 'Current' }] },
    argTypes: buildSourceArgTypes(attributes) };
  const emitted = [];
  const api = {
    getCurrentStoryData: () => story, getData: () => story,
    updateStory: (_id, update) => Object.assign(story, update),
    updateStoryArgs: (_story, updates) => Object.assign(story.args, updates),
    emit: (event, payload) => emitted.push({ event, payload }),
  };
  const owner = {};
  const definition = { ...attributes.items, fields: { ...attributes.items.fields,
    title: { ...attributes.items.fields.title, control: 'radio', options: ['Current', 'Other'] } } };
  updateSourceControlsPreview({ api, storyId: story.id, owner, attributes, defaults: {}, selectedKey: 'items',
    payload: { key: 'items', definition, defaultValue: [] }, previewDefault: false });
  assert.deepEqual(emitted.at(-1).payload.attributes.items.fields, definition.fields);
  assert.deepEqual(story.args.items, [{ title: 'Current' }]);
  sendSourceControlsPreview(api, story.id, owner);
  assert.equal(emitted.at(-1).payload.attributes.items.fields.title.control, 'radio');
  clearSourceControlsPreview(api, story.id, owner);
  assert.equal(emitted.at(-1).payload.argTypes, null);
  assert.deepEqual(story.args.items, [{ title: 'Current' }]);
});

test('category drafts regroup Controls and clear categories through Storybook metadata merging', async () => {
  const { mergeServiceArgTypes } = await import('storybook/internal/docs-tools');
  const attributes = {
    first: { label: 'First', type: 'string', priority: 1, category: 'Content' },
    second: { label: 'Second', type: 'string', priority: 2, category: 'Content' },
  };
  const originalTypes = buildArgTypes(attributes);
  originalTypes.first.table.subcategory = 'Details';
  const story = { id: 'category-preview', type: 'story', args: { first: 'Keep' }, argTypes: originalTypes };
  const api = {
    emit() {},
    getCurrentStoryData: () => story,
    updateStory: async (_id, update) => { Object.assign(story, update); },
    updateStoryArgs() { assert.fail('Category edits must not change args'); },
  };
  const owner = {};
  const options = {
    api, storyId: story.id, owner, attributes, defaults: {}, selectedKey: 'first',
    payload: { key: 'first', definition: { ...attributes.first, category: 'Appearance' } },
    previewDefault: false,
  };
  const controlsRows = () => mergeServiceArgTypes({
    payload: { argTypes: originalTypes }, storyId: story.id,
    parameters: {}, initialArgs: story.args, customArgTypes: story.argTypes,
  });
  try {
    await updateControlsPreview(options);
    assert.equal(controlsRows().first.table.category, '\u200BAppearance');
    assert.equal(controlsRows().second.table.category, '\u200B\u200BContent');
    assert.equal(controlsRows().first.table.subcategory, 'Details');

    delete options.payload.definition.category;
    await updateControlsPreview(options);
    assert.equal(controlsRows().first.table.category, '');
    assert.equal(controlsRows().second.table.category, '\u200B\u200BContent');
    assert.equal(story.args.first, 'Keep');
  } finally {
    await clearControlsPreview(api, story.id, owner);
  }
  assert.equal(controlsRows().first.table.category, '\u200BContent');
  assert.equal(controlsRows().second.table.category, '\u200BContent');
});

test('Controls renders category and priority drafts even when the manager skips index notifications', async () => {
  const React = await import('react');
  const { Provider } = await import('storybook/manager-api');
  const source = fs.readFileSync(new URL(import.meta.resolve('storybook/manager-api')), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false });
  const update = findAstNode(ast, (node) => node.type === 'ObjectProperty' && node.key.name === 'updateStory');
  assert.ok(update, 'Storybook must expose updateStory');
  const commonSource = fs.readFileSync(new URL('../node_modules/storybook/dist/core-server/presets/common-manager.js', import.meta.url), 'utf8');
  const commonAst = await parseAsync(commonSource, { babelrc: false, configFile: false });
  const grouping = findAstNode(commonAst, (node) => node.type === 'VariableDeclarator' && node.id.name === 'groupRows');
  assert.ok(grouping, 'Controls must group rows');
  const groupRows = Function('sortFns', `return (${commonSource.slice(grouping.init.start, grouping.init.end)});`)({ none: null });
  const attributes = {
    first: { label: 'First', type: 'string', priority: 1, category: 'Content' },
    second: { label: 'Second', type: 'string', priority: 2, category: 'Content' },
  };
  const story = { id: 'controls-notification', type: 'story', args: {}, argTypes: buildArgTypes(attributes) };
  let state = { index: { [story.id]: story }, filteredIndex: { [story.id]: story } };
  let managerNotifications = 0;
  const store = {
    getState: () => state,
    setState: async (patch) => {
      const next = { ...state, ...patch };
      const provider = { props: { path: '/story' }, state };
      if (Provider.prototype.shouldComponentUpdate.call(provider, provider.props, next)) managerNotifications += 1;
      state = next;
    },
  };
  const channel = new EventEmitter();
  const api = {
    getCurrentStoryData: () => state.index[story.id],
    updateStory: Function('store2', 'fullAPI', `return (${source.slice(update.value.start, update.value.end)});`)(store, {}),
    updateStoryArgs() { assert.fail('Category and priority edits must not update args'); },
    emit: (...args) => channel.emit(...args),
  };
  let rendered;
  let needsRender = false;
  let cleanup;
  let version = 0;
  const mockReact = {
    ...React,
    useState: () => [version, (updater) => { version = updater(version); needsRender = true; }],
    useEffect: (effect) => { if (!cleanup) cleanup = effect(); },
  };
  const panelSource = fs.readFileSync(new URL('../src/addons/attribute-builder/controlsPreviewPanel.jsx', import.meta.url), 'utf8')
    .replace(/^import [\s\S]*?;\n/gm, '').replace(/^export /gm, '');
  const { code } = await transformAsync(panelSource, {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const renderPanel = () => { rendered = groupRows(api.getCurrentStoryData().argTypes, 'none'); return null; };
  const entry = { paramKey: 'controls', title: 'Controls', type: 'panel', render: renderPanel };
  let registered;
  const addons = {
    getChannel: () => channel,
    getElements: () => ({ 'addon-controls': entry }),
    add: (id, panel) => { assert.equal(id, 'addon-controls'); registered = panel; },
  };
  const { ControlsPreviewPanel, registerControlsPreviewPanel } = Function(
    'React', 'useEffect', 'useState', 'addons', 'types', 'useStorybookApi', 'CONTROLS_PREVIEW_EVENT', 'STORY_ARGS_UPDATED', 'saveControlsStory',
    'styled', 'Bar',
    `${code}; return { ControlsPreviewPanel, registerControlsPreviewPanel };`
  )(mockReact, mockReact.useEffect, mockReact.useState, addons, { PANEL: 'panel' }, () => api,
    CONTROLS_PREVIEW_EVENT, 'storyArgsUpdated', saveControlsStory, () => () => 'mock-delete-bar', 'mock-bar');
  registerControlsPreviewPanel();
  assert.equal(registered.title, 'Controls');
  const panel = registered.render({ active: true });
  assert.equal(panel.type, ControlsPreviewPanel);
  const render = () => { needsRender = false; ControlsPreviewPanel(panel.props); };
  render();
  assert.deepEqual(rendered.sections['\u200BContent'].ungrouped.map((row) => row.key), ['first', 'second']);
  const owner = {};
  const options = {
    api, storyId: story.id, owner, attributes, defaults: {}, selectedKey: 'first',
    payload: { key: 'first', definition: { ...attributes.first, priority: 4 } }, previewDefault: false,
  };
  try {
    await updateControlsPreview(options);
    assert.equal(managerNotifications, 0, 'The actual manager skips notifications for this update');
    assert.equal(needsRender, true, 'The preview subscription must independently schedule a Controls render');
    render();
    assert.deepEqual(rendered.sections['\u200B\u200BContent'].ungrouped.map((row) => row.key), ['second', 'first']);
    options.payload.definition.category = 'Appearance';
    await updateControlsPreview(options);
    assert.equal(needsRender, true);
    render();
    assert.deepEqual(rendered.sections['\u200B\u200BContent'].ungrouped.map((row) => row.key), ['second']);
    assert.deepEqual(rendered.sections['\u200B'.repeat(4) + 'Appearance'].ungrouped.map((row) => row.key), ['first']);
    channel.emit(CONTROLS_PREVIEW_EVENT, { storyId: 'other-story' });
    assert.equal(needsRender, false);
  } finally {
    await clearControlsPreview(api, story.id, owner);
  }
  assert.equal(needsRender, true);
  render();
  assert.deepEqual(rendered.sections['\u200BContent'].ungrouped.map((row) => row.key), ['first', 'second']);
  cleanup();
  channel.emit(CONTROLS_PREVIEW_EVENT, { storyId: story.id });
  assert.equal(needsRender, false);
});

test('Update story persists cleared colors instead of retaining old CSF overrides', async () => {
  const React = await import('react');
  const { loadCsf, printCsf } = await import('storybook/internal/csf-tools');
  const source = fs.readFileSync(new URL('../node_modules/storybook/dist/core-server/presets/common-manager.js', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false });
  const serializer = findAstNode(ast, (node) => node.type === 'VariableDeclarator' && node.id.name === 'stringifyArgs');
  const save = findAstNode(ast, (node) => node.type === 'VariableDeclarator' && node.id.name === 'saveStory' && node.init?.async);
  assert.ok(serializer && save, 'Controls must expose its serializer and save callback');
  const stringifyArgs = Function(`return (${source.slice(serializer.init.start, serializer.init.end)});`)();
  const story = {
    id: 'card--default', type: 'story', importPath: './card.stories.jsx',
    initialArgs: { titleColor: '#2e44d8', footerColor: '#123456', text: 'Keep', optional: 'Old' },
    args: { titleColor: undefined, text: 'Keep', optional: undefined },
    argTypes: { titleColor: { control: { type: 'color' } }, footerColor: { control: 'color' }, optional: { control: 'text' } },
  };
  const updates = [];
  let savedArgs;
  const api = {
    getCurrentStoryData: () => story,
    updateStory: async (_id, patch) => { Object.assign(story, patch); },
    updateStoryArgs: (_story, patch) => { updates.push(patch); },
    addNotification() {},
  };
  const saveStory = Function(
    'api', 'channel', 'experimental_requestResponse', 'SAVE_STORY_REQUEST', 'SAVE_STORY_RESPONSE',
    'stringifyArgs', 'dequal', 'React28', 'PassedIcon', 'FailedIcon', 'color',
    `return (${source.slice(save.init.start, save.init.end)});`
  )(
    api, {}, async (_channel, _request, _response, payload) => {
      savedArgs = JSON.parse(payload.args);
      return { sourceStoryName: 'Default' };
    }, 'save-request', 'save-response', stringifyArgs, Object.is, React, () => null, () => null, {}
  );
  await saveStory();
  assert.deepEqual(savedArgs, {}, 'Unmodified Storybook omits undefined color values');

  const panelSource = fs.readFileSync(new URL('../src/addons/attribute-builder/controlsPreviewPanel.jsx', import.meta.url), 'utf8');
  const panelAst = await parseAsync(panelSource, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const panelNode = findAstNode(panelAst, (node) => node.type === 'FunctionDeclaration' && node.id.name === 'ControlsPreviewPanel');
  const { code: panelCode } = await transformAsync(panelSource.slice(panelNode.start, panelNode.end), {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const Panel = Function('React', 'useEffect', 'useState', 'useStorybookApi', 'saveControlsStory', 'NativeControlsWithDelete', 'FriendlySaveBridge',
    `return (${panelCode});`)(
    React, () => {}, () => [0, () => {}], () => api, saveControlsStory, () => null, () => null
  );
  const wrapped = Panel({ active: true, renderPanel: () => React.createElement('div', null,
    React.createElement('controls', { saveStory })) });
  await wrapped.props.children.props.children.props.controls.props.saveStory();
  assert.deepEqual(savedArgs, { titleColor: '', footerColor: '' });
  assert.deepEqual(updates, [{ titleColor: '', footerColor: '' }]);
  assert.equal(story.args.text, 'Keep');
  assert.equal(story.args.optional, undefined);
  const csf = loadCsf(`export default { title: 'Card' };
export const Default = { args: { titleColor: '#2e44d8', footerColor: '#123456', text: 'Keep' } };`,
  { makeTitle: (title) => title }).parse();
  const target = csf.storyObject('Default');
  assert.equal(target.ok, true);
  csf.transaction(() => {
    for (const [key, value] of Object.entries(savedArgs)) assert.equal(target.object.set(['args', key], value).ok, true);
  });
  const output = printCsf(csf).code;
  assert.match(output, /titleColor:\s*['"]{2}/);
  assert.match(output, /footerColor:\s*['"]{2}/);
  assert.doesNotMatch(output, /#2e44d8|#123456/);
  assert.match(output, /text:\s*['"]Keep['"]/);
  updates.length = 0;
  await saveControlsStory(api, saveStory);
  assert.equal(updates.length, 0, 'Already-empty colors need no normalization');
});

test('friendly saves use existing component/project persistence, reject stale args, and acknowledge errors once', async (t) => {
  const previousFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = previousFetch; });
  const source = fs.readFileSync(new URL('../src/addons/attribute-builder/controlsPreviewPanel.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('function FriendlySaveBridge(');
  const end = source.indexOf('\nconst DeleteBar', start);
  for (const scope of ['component', 'project']) {
    const channel = new EventEmitter();
    const cleanups = [];
    const target = scope === 'component' ? { scope, componentDir: 'src/components/card' } : { scope, namespace: 'navigation' };
    const story = { id: 'friendly--default', type: 'story', args: { title: 'Changed' },
      initialArgs: { title: 'Original' }, argTypes: { title: { control: 'text' } },
      parameters: { caweb: { friendlyEditor: true, attributeTarget: target } } };
    if (scope === 'component') {
      story.initialArgs.color = '#123456';
      story.args.color = undefined;
      story.argTypes.color = { control: 'color' };
    }
    const api = { getCurrentStoryData: () => story,
      updateStory: async (_id, patch) => Object.assign(story, patch), updateStoryArgs() {} };
    let writes = 0;
    let synchronizations = 0;
    let fail = false;
    globalThis.fetch = async (_url, options) => {
      writes += 1;
      const body = JSON.parse(options.body);
      assert.deepEqual(body.target, target);
      return new Response(JSON.stringify(fail ? { error: 'Disk full' } : { ok: true, defaults: body.values }),
        { status: fail ? 500 : 200, headers: { 'Content-Type': 'application/json' } });
    };
    const Bridge = Function('useEffect', 'addons', 'saveControlsStory', 'pendingSaves',
      'FRIENDLY_EDITOR_SAVE_EVENT', 'FRIENDLY_EDITOR_SAVE_RESULT_EVENT',
      'PROJECT_VALUES_PERSISTED_EVENT', 'PROJECT_VALUES_PERSISTED_RESULT_EVENT', 'syncPersistedProjectValues',
      `${source.slice(start, end)}\nreturn FriendlySaveBridge;`)(
      (effect) => cleanups.push(effect()), { getChannel: () => channel }, saveSourceControlsStory, new Set(),
      FRIENDLY_EDITOR_SAVE_EVENT, FRIENDLY_EDITOR_SAVE_RESULT_EVENT,
      PROJECT_VALUES_PERSISTED_EVENT, PROJECT_VALUES_PERSISTED_RESULT_EVENT, async () => { synchronizations += 1; });
    /** Emulate the native component Save callback after its persistence response. */
    const saveStory = async () => { writes += 1; if (fail) throw new Error('Disk full'); };
    Bridge({ api, saveStory, children: null });
    Bridge({ api, saveStory, children: null });
    /** Await the correlated result without relying on timing or polling. */
    const request = (requestId, args, values) => new Promise((resolve) => {
      channel.once(FRIENDLY_EDITOR_SAVE_RESULT_EVENT, resolve);
      channel.emit(FRIENDLY_EDITOR_SAVE_EVENT, { storyId: story.id, requestId, args, values });
    });
    const saved = await request('valid', { ...story.args, __caweb_preview_only: true },
      Object.fromEntries(Object.entries(story.args).reverse()));
    assert.equal(saved.ok, true);
    assert.equal(writes, 1);
    assert.equal(saved.args.title, 'Changed');
    if (scope === 'component') assert.equal(saved.args.color, '');
    const stale = await request('stale', { title: 'Old' });
    assert.equal(stale.ok, false);
    assert.match(stale.error, /synchronizing/);
    assert.equal(writes, 1);
    fail = true;
    const failed = await request('failed', { ...story.args });
    assert.equal(failed.ok, false);
    assert.match(failed.error, /Disk full/);
    assert.equal(writes, 2);
    const synced = await new Promise((resolve) => {
      channel.once(PROJECT_VALUES_PERSISTED_RESULT_EVENT, resolve);
      channel.emit(PROJECT_VALUES_PERSISTED_EVENT, { storyId: story.id, requestId: 'external' });
    });
    assert.equal(synced.ok, true);
    assert.equal(synchronizations, 1);
    cleanups.forEach((cleanup) => cleanup());
    assert.equal(channel.listenerCount(FRIENDLY_EDITOR_SAVE_EVENT), 0);
    assert.equal(channel.listenerCount(PROJECT_VALUES_PERSISTED_EVENT), 0);
  }
});

test('switching draft owners restores the previous owner’s temporary default', async () => {
  const attributes = { title: { label: 'Title', type: 'string' } };
  const defaults = { title: 'Saved' };
  const story = { id: 'owners', type: 'story', args: { title: 'Original' }, argTypes: buildArgTypes(attributes, defaults) };
  const api = {
    emit() {},
    getCurrentStoryData: () => story,
    updateStory: async (_id, update) => { Object.assign(story, update); },
    updateStoryArgs: (_story, updates) => { Object.assign(story.args, updates); },
  };
  const first = {};
  const second = {};
  const options = {
    api, storyId: story.id, owner: first, attributes, defaults, selectedKey: 'title',
    payload: { key: 'title', definition: attributes.title, defaultValue: 'First draft' },
    previewDefault: true,
  };
  await updateControlsPreview(options);
  assert.equal(story.args.title, 'First draft');
  await updateControlsPreview({ ...options, owner: second, previewDefault: false });
  assert.equal(story.args.title, 'Original');
  await clearControlsPreview(api, story.id, first);
  assert.equal(story.argTypes.title.name, 'Title');
  await clearControlsPreview(api, story.id, second);
  assert.equal(story.args.title, 'Original');
});

test('new and renamed draft controls are unique, reversible, and owned by the active builder', async () => {
  const attributes = { title: { label: 'Title', type: 'string' } };
  const defaults = { title: 'Saved' };
  const story = { id: 'new-preview', type: 'story', args: { title: 'Saved' }, argTypes: buildArgTypes(attributes, defaults) };
  let current = story;
  const api = {
    emit() {},
    getCurrentStoryData: () => current,
    getData: (id) => id === story.id ? story : null,
    updateStory: async (_id, update) => { Object.assign(story, update); },
    updateStoryArgs: (_story, updates) => {
      for (const [key, value] of Object.entries(updates)) {
        if (value === undefined) delete story.args[key];
        else story.args[key] = value;
      }
    },
  };
  const first = {};
  const second = {};
  const options = {
    api, storyId: story.id, owner: first, attributes, defaults, selectedKey: '',
    payload: { key: 'newAttribute', definition: { label: '', type: 'string' }, defaultValue: 'Draft' },
    previewDefault: false,
  };
  await updateControlsPreview(options);
  assert.equal(story.argTypes.newAttribute.name, 'newAttribute');
  assert.equal(story.args.newAttribute, 'Draft');
  assert.throws(() => updateControlsPreview({ ...options, payload: { ...options.payload, key: 'title' } }), /already in use/);
  await updateControlsPreview({ ...options, owner: second, payload: { ...options.payload, key: 'another' } });
  assert.equal(story.argTypes.newAttribute, undefined);
  assert.equal(story.args.newAttribute, undefined);
  assert.equal(story.args.another, 'Draft');
  await clearControlsPreview(api, story.id, first);
  assert.ok(story.argTypes.another);

  const refreshed = buildArgTypes(attributes, defaults);
  refreshed.title.name = 'Refreshed title';
  refreshControlsPreview(story.id, second, refreshed);
  current = { id: 'other-story', type: 'story' };
  await clearControlsPreview(api, story.id, second);
  assert.equal(story.argTypes.title.name, 'Refreshed title');
  assert.equal(story.argTypes.another, undefined);
  assert.equal(story.args.another, undefined);
});

test('conditional target dropdown shows every attribute in order, even with a selected target', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const source = fs.readFileSync(new URL('../src/addons/attribute-builder/sections.jsx', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace(/^export /gm, '');
  const config = JSON.parse(fs.readFileSync(new URL('../src/addons/attribute-builder/builder.json', import.meta.url), 'utf8'));
  const { code } = await transformAsync(source, {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const Section = Function('React', 'builderConfig', 'isBooleanDefaultField', 'fieldStyle', 'inputStyle', 'fieldsetStyle', 'legendStyle',
    `${code}; return OptionsAndConditionSection;`)(React, config, () => false, {}, {}, {}, {});
  const form = { key: 'title', optionsText: '', labelsText: '', ifArg: 'beta', ifOperator: 'eq', ifValueText: '' };
  const markup = renderToStaticMarkup(React.createElement(React.Fragment, null,
    React.createElement(Section, { form, update() {}, attrKeys: ['beta', 'alpha'] }),
    React.createElement(Section, { form, update() {}, attrKeys: ['alpha', 'beta', 'gamma'] })));
  const lists = [...markup.matchAll(/Target arg(?:<\/span>)*<select[^>]*>(.*?)<\/select>/g)];
  assert.equal(lists.length, 2);
  assert.deepEqual(lists.map((match) => [...match[1].matchAll(/value="key:([^"]+)"/g)].map((option) => option[1])), [
    ['beta', 'alpha'],
    ['alpha', 'beta', 'gamma'],
  ]);
  const customMarkup = renderToStaticMarkup(React.createElement(Section, {
    form: { ...form, ifArg: 'external' }, update() {}, attrKeys: ['alpha', 'beta'],
  }));
  assert.match(customMarkup, /Custom target arg<input[^>]*value="external"/);
});

test('conditional target allows switching between custom and existing attributes', async () => {
  const React = await import('react');
  const source = fs.readFileSync(new URL('../src/addons/attribute-builder/sections.jsx', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const field = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'TargetArgField');
  const { code } = await transformAsync(source.slice(field.start, field.end), {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  let custom = false;
  const mockReact = {
    ...React,
    useState: () => [custom, (value) => { custom = value; }],
    useEffect: () => {},
  };
  const Field = Function('React', 'FieldHeading', 'fieldMeta', 'fieldStyle', 'inputStyle', `${code}; return TargetArgField;`)(
    mockReact, () => null, () => ({}), {}, {});
  const updates = [];
  const form = { key: 'title', ifArg: 'alpha' };
  const render = () => Field({ form, attrKeys: ['alpha', 'beta'], update: (key, value) => { updates.push([key, value]); form[key] = value; } });
  let tree = render();
  let select = tree.props.children[0].props.children[1];
  select.props.onChange({ target: { value: 'custom' } });
  assert.deepEqual(updates.at(-1), ['ifArg', '']);
  tree = render();
  const input = tree.props.children[1].props.children[1];
  input.props.onChange({ target: { value: 'external' } });
  assert.deepEqual(updates.at(-1), ['ifArg', 'external']);
  tree = render();
  select = tree.props.children[0].props.children[1];
  select.props.onChange({ target: { value: 'key:beta' } });
  assert.deepEqual(updates.at(-1), ['ifArg', 'beta']);
  assert.equal(custom, false);
});

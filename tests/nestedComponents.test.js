import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import Handlebars from 'handlebars';
import { build } from 'esbuild';
import { createServer } from 'vite';
import { STORY_ARGS_UPDATED, STORY_PREPARED } from 'storybook/internal/core-events';
import { loadCsf, printCsf } from 'storybook/internal/csf-tools';
import { encodeNestedKey, legacyNestedPrefix, nestedControls, nestedPrefix, nestedProjectValues, nestedProps } from '../src/utils/nestedComponents.js';
import { resolveNestedReferences } from '../src/utils/nestedComponentFiles.js';
import { registerElementsMiddleware, renderElementsToJsx, renderNodeToHtml } from '../src/utils/elementsApi.js';
import { registerAttributesMiddleware } from '../src/utils/attributesApi.js';
import { resolveProjectOptions } from '../src/options.js';
import { viteFinal } from '../src/vite.js';
import { buildArgs, buildArgTypes } from '../src/utils/buildArgTypes.js';
import { parseIncludesMirror } from '../src/utils/includesMirror.js';

/** Create isolated components and clean them up after the test. */
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-nested-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const component = (name, attributes, defaults, html) => {
    const dir = path.join(root, 'src/components', name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'attributes.json'), JSON.stringify(attributes));
    fs.writeFileSync(path.join(dir, 'default-attributes.json'), JSON.stringify(defaults));
    fs.writeFileSync(path.join(dir, `${name}.html`), html);
    fs.writeFileSync(path.join(dir, `${name}.jsx`), `export default function Component(props) { return <div>{props.title}</div>; }`);
    return dir;
  };
  const parent = component('parent', { heading: { type: 'string' } }, { heading: 'Parent' }, '<div></div>');
  const child = component('child', {
    title: { type: 'string', label: 'Title' },
    visible: { type: 'boolean', label: 'Visible' },
  }, { title: 'Child', visible: true }, '{{#if visible}}<span>{{title}}</span>{{/if}}');
  return { root, parent, child, paths: resolveProjectOptions({ rootDir: root }) };
}

/** Register middleware handlers in a minimal in-memory router. */
function router() {
  const routes = {};
  return {
    routes,
    app: Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
      [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])),
  };
}

/** Invoke a JSON middleware handler without starting a server. */
async function request(handler, body) {
  let payload;
  const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
  await handler(Readable.from([JSON.stringify(body)]), response);
  return { status: response.statusCode, payload };
}

test('instance props and Controls preserve bindings, defaults, and distinct nested names', () => {
  const one = { id: 'one', component: 'child', bindings: { title: 'heading' } };
  const two = { id: 'two', component: 'child', bindings: {} };
  const attributes = { title: { type: 'string' }, visible: { type: 'boolean', if: { arg: 'title', truthy: true } } };
  const first = nestedControls(one, attributes, { title: 'Default', visible: true });
  const second = nestedControls(two, attributes, { title: 'Default', visible: false });
  assert.equal(first.attributes[`${nestedPrefix('one')}visible`].if.arg, 'heading');
  assert.equal(first.defaults[`${nestedPrefix('one')}visible`], true);
  assert.equal(second.defaults[`${nestedPrefix('two')}title`], 'Default');
  assert.deepEqual(nestedProps({
    heading: 'Parent',
    [`${nestedPrefix('one')}title`]: 'Old',
    [`${nestedPrefix('one')}visible`]: false,
  }, 'one', one.bindings), { title: 'Parent', visible: false });
});

test('nested Control names are valid story args and preserve distinct IDs and child keys', () => {
  const attributes = Object.fromEntries(['contact', 'data-value', 'data_x2d_value', 'data_value', 'data__value', 'a.x', '😀'].map((key) =>
    [key, { type: 'string' }]));
  const defaults = Object.fromEntries(Object.keys(attributes).map((key) => [key, `Value ${key}`]));
  const one = { id: 'el-qm426tp', component: 'child' };
  const two = { id: 'el_qm426tp', component: 'child' };
  const controls = nestedControls(one, attributes, defaults);
  const other = nestedControls(two, attributes, defaults);
  const keys = [...Object.keys(controls.attributes), ...Object.keys(other.attributes)];
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) assert.match(key, /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u);
  assert.deepEqual(nestedProps(controls.defaults, one.id), defaults);
  assert.deepEqual(nestedProps(
    { [`${legacyNestedPrefix(one.id)}contact`]: 'Old', [`${nestedPrefix(one.id)}contact`]: 'New' }, one.id,
  ), { contact: 'New' });
});

test('Storybook writes generated nested args when updating and creating stories', async () => {
  const packageDir = path.dirname(createRequire(import.meta.url).resolve('storybook/package.json'));
  const presetPath = path.join(packageDir, 'dist/core-server/presets/common-preset.js');
  const source = fs.readFileSync(presetPath, 'utf8');
  const validatorImport = source.match(/import\s*\{\s*isValidIdentifier,\s*unwrapExpression\s*\}\s*from\s*"([^"]+)"/);
  assert.ok(validatorImport, 'Storybook identifier validator must be available');
  const { isValidIdentifier } = await import(new URL(validatorImport[1], pathToFileURL(presetPath)).href);
  const start = source.indexOf('var updateArgsInCsfFile = ');
  const end = source.indexOf('// src/core-server/utils/save-story/save-story.ts', start);
  assert.ok(start >= 0 && end > start, 'Storybook story writer must be available');
  const updateArgs = Function('isValidIdentifier', 'SaveStoryError', 'findStory', 'assertApplied',
    `${source.slice(start, end)}; return updateArgsInCsfFile;`)(
    isValidIdentifier, Error,
    (csf, name) => {
      const story = csf.storyObject(name);
      assert.equal(story.ok, true);
      return story.object;
    },
    (_name, result) => assert.equal(result.ok, true),
  );
  const nested = nestedControls({ id: 'el-qm426tp', component: 'child' }, {
    contact: { type: 'string' },
    tags: { type: 'array' },
    'label-text': { type: 'string', if: { arg: 'tags', includes: 'web-link' } },
  }, { contact: 'Contact', tags: ['web-link'], 'label-text': 'Label' });
  const args = buildArgs(nested.attributes, nested.defaults);
  const types = buildArgTypes(nested.attributes, nested.defaults);
  const mirror = types[`${nestedPrefix('el-qm426tp')}label_x2d_text`].if.arg;
  assert.deepEqual(parseIncludesMirror(mirror), [`${nestedPrefix('el-qm426tp')}tags`, 'web-link']);
  assert.equal(args[mirror], true);
  const csf = loadCsf("export default { title: 'Header' }; export const Default = {}; export const New = {};",
    { makeTitle: (title) => title }).parse();
  assert.throws(() => updateArgs(csf, 'Default', { 'nested_10_el-qm426tp_contact': 'Old' }), /Invalid arg name/);
  updateArgs(csf, 'Default', args);
  updateArgs(csf, 'New', args);
  const output = printCsf(csf).code;
  for (const key of Object.keys(args)) assert.equal(output.split(key).length - 1, 2);
});

test('builder resolves repeated and recursively nested references and rejects cycles', (t) => {
  const { root, parent, child, paths } = fixture(t);
  const grand = path.join(root, 'src/components/grand');
  fs.mkdirSync(grand, { recursive: true });
  fs.writeFileSync(path.join(grand, 'attributes.json'), '{"text":{"type":"string"}}');
  fs.writeFileSync(path.join(grand, 'default-attributes.json'), '{"text":"Grand"}');
  fs.writeFileSync(path.join(grand, 'grand.html'), '<b>{{text}}</b>');
  fs.writeFileSync(path.join(grand, 'grand.jsx'), 'export default function Grand(p) { return <b>{p.text}</b>; }');
  fs.writeFileSync(path.join(child, 'elements.json'), JSON.stringify([
    { tag: 'div', children: [{ id: 'inner', tag: 'div', component: 'src/components/grand', bindings: {}, children: [] }] },
  ]));
  const nodes = [{ tag: 'div', children: [
    { id: 'first', tag: 'div', component: 'src/components/child', bindings: { title: 'heading' }, children: [] },
    { id: 'second', tag: 'div', component: 'src/components/child', bindings: {}, children: [] },
  ] }];
  const resolved = resolveNestedReferences(parent, nodes, paths, { heading: {} }, { heading: 'Parent' });
  const grandKey = `${nestedPrefix('first')}${encodeNestedKey(`${nestedPrefix('inner')}text`)}`;
  assert.equal(resolved.defaults[grandKey], 'Grand');
  assert.equal(resolved.legacyKeys[grandKey], `${legacyNestedPrefix('first')}${legacyNestedPrefix('inner')}text`);
  assert.equal(nestedProps(nestedProps(resolved.defaults, 'first'), 'inner').text, 'Grand');
  assert.equal(resolved.references.length, 2);
  assert.notEqual(nestedPrefix('first'), nestedPrefix('second'));
  fs.writeFileSync(path.join(grand, 'elements.json'), JSON.stringify([
    { id: 'cycle', tag: 'div', component: 'src/components/parent', children: [] },
  ]));
  assert.throws(() => resolveNestedReferences(parent, nodes, paths, { heading: {} }), /Circular/);
});

test('nested preview module URLs load through Vite when its root differs from the project', async (t) => {
  const { root, parent } = fixture(t);
  const name = 'child one';
  const dir = path.join(root, 'src/components', name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'attributes.json'), '{}');
  fs.writeFileSync(path.join(dir, `${name}.html`), '<div></div>');
  fs.writeFileSync(path.join(dir, `${name}.jsx`), 'export default function Child() { return "Child"; }');
  const viteRoot = path.join(root, 'bridge');
  fs.mkdirSync(viteRoot);
  const server = await createServer({
    configFile: false,
    root: viteRoot,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: [root] } },
  });
  t.after(() => server.close());
  await server.listen();
  const { app, routes } = router();
  registerElementsMiddleware(app, { rootDir: root });
  const resolved = await request(routes['post /__caweb/nested-resolve'], {
    componentDir: parent,
    elements: [{ id: 'nested', tag: 'div', component: `src/components/${name}`, children: [] }],
  });
  assert.equal(resolved.status, 200);
  const response = await fetch(`http://127.0.0.1:${server.httpServer.address().port}${resolved.payload.references[0].moduleUrl}`);
  const body = await response.text();
  assert.equal(response.status, 200, body);
  assert.match(response.headers.get('content-type'), /javascript/);
  assert.match(body, /Child/);
});

test('references reject JSX import cycles and component paths outside the project', (t) => {
  const { root, parent, child, paths } = fixture(t);
  const node = { id: 'one', tag: 'div', component: 'src/components/child', bindings: {}, children: [] };
  fs.writeFileSync(path.join(child, 'child.jsx'), `import Parent from '../parent/parent.jsx';
export default function Child() { return <Parent />; }`);
  assert.throws(() => resolveNestedReferences(parent, [node], paths, {}), /Circular JSX/);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-outside-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.symlinkSync(outside, path.join(root, 'src/components/link'));
  assert.throws(() => resolveNestedReferences(parent, [{ ...node, component: 'src/components/link' }], paths, {}),
    /outside configured roots/);
});

test('generated references preserve HTML conditions and parent bindings', async (t) => {
  const { root, parent, paths } = fixture(t);
  const node = { id: 'one', tag: 'div', component: 'src/components/child', bindings: { title: 'heading' }, children: [] };
  const resolved = resolveNestedReferences(parent, [node], paths, { heading: {} });
  const ref = { ...resolved.references[0], jsxImport: '../child/child.jsx' };
  const html = renderNodeToHtml(node, 0, {}, {}, [ref]);
  const jsx = renderElementsToJsx('parent', [node], {}, {}, [ref]);
  assert.match(jsx, /import __CawebNested0 from "\.\.\/child\/child\.jsx"/);
  assert.match(jsx, /__cawebNestedProps\(values, "one", \{"title":"heading"\}\)/);
  const config = await viteFinal({}, { rootDir: root });
  const plugin = config.plugins.find((item) => item.name === 'caweb-storybook-source-modules');
  const transformed = plugin.transform.call({ addWatchFile() {} }, html, path.join(parent, 'parent.html'));
  const template = JSON.parse(transformed.slice('export default '.length, -1));
  assert.equal(Handlebars.compile(template)({ heading: 'Bound', [`${nestedPrefix('one')}visible`]: true }), '<span>Bound</span>');
  assert.equal(Handlebars.compile(template)({ heading: 'Bound', [`${nestedPrefix('one')}visible`]: false }), '');
});

test('nested project bindings preserve read-only snapshots, conditions, and component name collisions', async (t) => {
  const { root, parent, child, paths } = fixture(t);
  const project = { title: 'A & {{heading}}', visible: true };
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify(project));
  const node = {
    id: 'one', tag: 'div', component: 'src/components/child', children: [],
    bindings: {
      title: { source: 'project', attr: 'project.title' },
      visible: { source: 'project', attr: 'project.visible' },
    },
  };
  const attributes = { 'project.title': { type: 'string' } };
  const resolved = resolveNestedReferences(parent, [node], paths, attributes);
  const ref = { ...resolved.references[0], jsxImport: '../child/child.jsx' };
  const props = nestedProps({ 'project.title': 'Wrong' }, node.id, node.bindings, nestedProjectValues(node.bindings, project));
  assert.deepEqual(props, { title: 'A & {{heading}}', visible: true });
  assert.equal(Object.keys(resolved.attributes).some((key) => key.startsWith(nestedPrefix('one'))), false);
  const conditional = nestedControls(node, {
    title: { type: 'string' },
    label: { type: 'string', if: { arg: 'title', eq: 'A & {{heading}}' } },
  });
  assert.deepEqual(conditional.attributes[`${nestedPrefix('one')}label`].if, {
    arg: 'project.title', source: 'project', eq: 'A & {{heading}}',
  });
  const config = await viteFinal({}, { rootDir: root });
  const plugin = config.plugins.find((item) => item.name === 'caweb-storybook-source-modules');
  const transformed = plugin.transform.call({ addWatchFile() {} },
    renderNodeToHtml(node, 0, attributes, project, [ref]), path.join(parent, 'parent.html'));
  const template = JSON.parse(transformed.slice('export default '.length, -1));
  assert.equal(Handlebars.compile(template)({ heading: 'Wrong' }), '<span>A &amp; &#123;&#123;heading&#125;&#125;</span>');

  fs.writeFileSync(path.join(parent, 'styles.scss'), '');
  fs.writeFileSync(path.join(child, 'child.jsx'), 'export default function Child(p) { return p.visible && <span>{p.title}</span>; }');
  fs.writeFileSync(path.join(parent, 'parent.jsx'), renderElementsToJsx('parent', [node], attributes, project, [ref]));
  const bundled = await build({
    stdin: {
      contents: `import React from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
import Parent from './parent.jsx'; export const render = (props) => renderToStaticMarkup(React.createElement(Parent, props));`,
      resolveDir: parent, loader: 'jsx',
    },
    bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
    nodePaths: [path.resolve(import.meta.dirname, '../node_modules')],
    alias: { '@caweb/storybook/utils/nestedComponents.js': path.resolve(import.meta.dirname, '../src/utils/nestedComponents.js') },
    loader: { '.scss': 'empty' },
  });
  const bundlePath = path.join(root, 'project-render.cjs');
  fs.writeFileSync(bundlePath, bundled.outputFiles[0].text);
  assert.equal(createRequire(import.meta.url)(bundlePath).render({ 'project.title': 'Wrong' }), '<span>A &amp; {{heading}}</span>');
  assert.throws(() => resolveNestedReferences(parent, [{ ...node, bindings: {
    title: { source: 'project', attr: 'project.missing' },
  } }], paths, attributes), /Unknown project attribute/);
});

test('nested component references validate and resolve nested project bindings', (t) => {
  const { root, parent, paths } = fixture(t);
  const project = { google: { search: 'cx-id' } };
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify(project));
  const node = { id: 'one', tag: 'div', component: 'src/components/child', children: [],
    bindings: { title: { source: 'project', attr: 'project.google.search' } } };
  const resolved = resolveNestedReferences(parent, [node], paths, {});
  assert.equal(resolved.references.length, 1);
  assert.deepEqual(nestedProjectValues(node.bindings, project), { title: 'cx-id' });
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify({ google: {} }));
  assert.throws(() => resolveNestedReferences(parent, [node], paths, {}), /Unknown project attribute/);
});

test('generated JSX renders repeated child instances with independent values', async (t) => {
  const { root, parent, child, paths } = fixture(t);
  fs.writeFileSync(path.join(child, 'child.jsx'),
    'export default function Child(props) { return <section>{props.visible && <span>{props.title}</span>}</section>; }');
  fs.writeFileSync(path.join(parent, 'styles.scss'), '');
  const nodes = [{ id: 'root', tag: 'main', children: [
    { id: 'first', tag: 'div', component: 'src/components/child', bindings: { title: 'heading' }, children: [] },
    { id: 'second', tag: 'div', component: 'src/components/child', bindings: {}, children: [] },
  ] }];
  const result = resolveNestedReferences(parent, nodes, paths, { heading: { type: 'string' } });
  const refs = result.references.map((ref) => ({ ...ref, jsxImport: '../child/child.jsx' }));
  fs.writeFileSync(path.join(parent, 'parent.jsx'), renderElementsToJsx('parent', nodes, {}, {}, refs));
  const bundled = await build({
    stdin: {
      contents: `import React from 'react'; import { renderToStaticMarkup } from 'react-dom/server';
import Parent from './parent.jsx'; export const render = (props) => renderToStaticMarkup(React.createElement(Parent, props));`,
      resolveDir: parent, loader: 'jsx',
    },
    bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic', write: false,
    nodePaths: [path.resolve(import.meta.dirname, '../node_modules')],
    alias: { '@caweb/storybook/utils/nestedComponents.js': path.resolve(import.meta.dirname, '../src/utils/nestedComponents.js') },
    loader: { '.scss': 'empty' },
  });
  const bundlePath = path.join(root, 'render-test.cjs');
  fs.writeFileSync(bundlePath, bundled.outputFiles[0].text);
  const module = createRequire(import.meta.url)(bundlePath);
  const html = module.render({
    heading: 'Bound',
    [`${nestedPrefix('first')}visible`]: true,
    [`${nestedPrefix('second')}visible`]: true,
    [`${nestedPrefix('second')}title`]: 'Independent',
  });
  assert.equal(html, '<main class=""><section><span>Bound</span></section><section><span>Independent</span></section></main>');
});

test('HTML references compose bindings across component levels', async (t) => {
  const { root, parent, child, paths } = fixture(t);
  const grand = path.join(root, 'src/components/grand');
  fs.mkdirSync(grand, { recursive: true });
  fs.writeFileSync(path.join(grand, 'attributes.json'), '{"text":{"type":"string"}}');
  fs.writeFileSync(path.join(grand, 'grand.html'), '<b>{{text}}</b>');
  fs.writeFileSync(path.join(grand, 'grand.jsx'), 'export default function Grand(p) { return <b>{p.text}</b>; }');
  fs.writeFileSync(path.join(child, 'elements.json'), JSON.stringify([
    { id: 'inner', tag: 'div', component: 'src/components/grand', bindings: { text: 'title' }, children: [] },
  ]));
  fs.writeFileSync(path.join(child, 'child.html'), `<section><include src="components/grand/grand.html" caweb-prefix="${nestedPrefix('inner')}" caweb-bindings="{&quot;text&quot;:&quot;title&quot;}"></include></section>`);
  const node = { id: 'outer', tag: 'div', component: 'src/components/child', bindings: { title: 'heading' }, children: [] };
  const result = resolveNestedReferences(parent, [node], paths, { heading: {} });
  const html = renderNodeToHtml(node, 0, {}, {}, result.references);
  const config = await viteFinal({}, { rootDir: root });
  const plugin = config.plugins.find((item) => item.name === 'caweb-storybook-source-modules');
  const transformed = plugin.transform.call({ addWatchFile() {} }, html, path.join(parent, 'parent.html'));
  const template = JSON.parse(transformed.slice('export default '.length, -1));
  assert.equal(Handlebars.compile(template)({ heading: 'Nested' }), '<section><b>Nested</b></section>');
  const project = { title: '<Project> {{heading}}' };
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify(project));
  const projectNode = { ...node, bindings: { title: { source: 'project', attr: 'project.title' } } };
  const projectRefs = resolveNestedReferences(parent, [projectNode], paths, { heading: {} }).references;
  const projectHtml = renderNodeToHtml(projectNode, 0, {}, project, projectRefs);
  const projectTransformed = plugin.transform.call({ addWatchFile() {} }, projectHtml, path.join(parent, 'parent.html'));
  const projectTemplate = JSON.parse(projectTransformed.slice('export default '.length, -1));
  assert.equal(Handlebars.compile(projectTemplate)({ heading: 'Wrong' }),
    '<section><b>&lt;Project&gt; &#123;&#123;heading&#125;&#125;</b></section>');
  fs.writeFileSync(path.join(child, 'child.html'), `<section><include src="components/grand/grand.html" caweb-prefix="${legacyNestedPrefix('inner')}" caweb-bindings="{}"></include></section>`);
  const nestedKey = `${nestedPrefix('outer')}${encodeNestedKey(`${nestedPrefix('inner')}text`)}`;
  const unbound = plugin.transform.call({ addWatchFile() {} }, html, path.join(parent, 'parent.html'));
  const unboundTemplate = JSON.parse(unbound.slice('export default '.length, -1));
  assert.equal(Handlebars.compile(unboundTemplate)({ [nestedKey]: 'Nested value' }), '<section><b>Nested value</b></section>');
});

test('existing nested HTML includes use the new story-safe Controls without regeneration', async (t) => {
  const { root, parent } = fixture(t);
  const html = `<include src="components/child/child.html" caweb-prefix="nested_10_el-qm426tp_" caweb-bindings="{}"></include>`;
  const config = await viteFinal({}, { rootDir: root });
  const plugin = config.plugins.find((item) => item.name === 'caweb-storybook-source-modules');
  const transformed = plugin.transform.call({ addWatchFile() {} }, html, path.join(parent, 'parent.html'));
  const template = JSON.parse(transformed.slice('export default '.length, -1));
  assert.equal(Handlebars.compile(template)({
    [`${nestedPrefix('el-qm426tp')}title`]: 'Saved',
    [`${nestedPrefix('el-qm426tp')}visible`]: true,
  }), '<span>Saved</span>');
});

test('unsupported nested HTML blocks produce an explicit error before saving', (t) => {
  const { parent, child, paths } = fixture(t);
  fs.writeFileSync(path.join(child, 'child.html'), '{{#each items}}<b>{{this}}</b>{{/each}}');
  const node = { id: 'one', tag: 'div', component: 'src/components/child', bindings: {}, children: [] };
  assert.throws(() => resolveNestedReferences(parent, [node], paths, {}), /Unsupported nested HTML block "each"/);
});

test('nested Controls remain available after story preparation without repeated updates', async (t) => {
  const source = path.resolve(import.meta.dirname, '../src/addons/element-builder/nestedControlsManager.js');
  const bundle = await build({ entryPoints: [source], bundle: true, platform: 'node', format: 'esm', write: false });
  const module = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
  const channel = new EventEmitter();
  const key = `${nestedPrefix('one')}title`;
  const story = { id: 'parent--default', title: 'Components/Parent', type: 'story', args: {}, argTypes: {} };
  let updates = 0;
  const api = {
    getCurrentStoryData: () => story,
    updateStory: async (_id, data) => {
      updates += 1;
      story.argTypes = data.argTypes;
      channel.emit(STORY_PREPARED, { id: story.id });
    },
    updateStoryArgs: (_story, values) => Object.assign(story.args, values),
  };
  const savedFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = savedFetch; });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({
    attributes: {},
    nested: { attributes: { [key]: { type: 'string', label: 'Title' } }, defaults: { [key]: 'Default' } },
  }) });
  module.registerNestedControls(api, channel);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(updates, 1);
  assert.equal(story.args[key], 'Default');
  assert.equal(story.argTypes[key].name, 'Title');
  const reloaded = { ...story, args: { [key]: 'Saved' }, argTypes: { [key]: { name: key, control: 'text' } } };
  const reloadChannel = new EventEmitter();
  module.registerNestedControls({
    getCurrentStoryData: () => reloaded,
    updateStory: async (_id, data) => { reloaded.argTypes = data.argTypes; },
    updateStoryArgs: (_story, values) => Object.assign(reloaded.args, values),
  }, reloadChannel);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(reloaded.args[key], 'Saved');
  assert.equal(reloaded.argTypes[key].name, 'Title');
});

test('nested Controls migrate legacy story args and retain saved values on reset', async (t) => {
  const source = path.resolve(import.meta.dirname, '../src/addons/element-builder/nestedControlsManager.js');
  const bundle = await build({ entryPoints: [source], bundle: true, platform: 'node', format: 'esm', write: false });
  const module = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
  const channel = new EventEmitter();
  const id = 'el-qm426tp';
  const key = `${nestedPrefix(id)}contact`;
  const legacy = `${legacyNestedPrefix(id)}contact`;
  const collision = `${legacyNestedPrefix(id)}other`;
  const tags = `${nestedPrefix(id)}tags`;
  const legacyTags = `${legacyNestedPrefix(id)}tags`;
  const legacyMirror = `__${legacyTags}_includes_web-link`;
  const nested = nestedControls({ id, component: 'child' }, {
    contact: { type: 'string', label: 'Contact' },
    tags: { type: 'array' },
    label: { type: 'string', if: { arg: 'tags', includes: 'web-link' } },
  }, { contact: 'Default', tags: [], label: '' });
  const mirror = buildArgTypes(nested.attributes, nested.defaults)[`${nestedPrefix(id)}label`].if.arg;
  const story = {
    id: 'parent--default', title: 'Components/Parent', type: 'story',
    args: { [legacy]: 'Saved', [legacyTags]: ['web-link'], [legacyMirror]: true, [collision]: 'Parent' },
    argTypes: { [legacy]: {}, [legacyTags]: {}, [legacyMirror]: {}, [collision]: {} },
  };
  const savedFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = savedFetch; });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({
    attributes: { [collision]: { type: 'string' } },
    nested,
  }) });
  module.registerNestedControls({
    getCurrentStoryData: () => story,
    updateStory: async (_id, data) => Object.assign(story, data),
    updateStoryArgs: (_story, values) => {
      for (const [name, value] of Object.entries(values)) {
        if (value === undefined) delete story.args[name];
        else story.args[name] = value;
      }
    },
  }, channel);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(story.args[key], 'Saved');
  assert.equal(Object.hasOwn(story.args, legacy), false);
  assert.deepEqual(story.args[tags], ['web-link']);
  assert.equal(story.args[mirror], true);
  assert.equal(Object.hasOwn(story.args, legacyMirror), false);
  assert.equal(story.args[collision], 'Parent');
  assert.equal(Object.hasOwn(story.argTypes, legacy), false);
  story.args[legacy] = 'Restored';
  delete story.args[key];
  channel.emit(STORY_ARGS_UPDATED, { storyId: story.id, args: story.args });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(story.args[key], 'Restored');
  assert.equal(Object.hasOwn(story.args, legacy), false);
});

test('shared edits require confirmation and bound child attributes cannot be renamed', async (t) => {
  const { root, parent, child } = fixture(t);
  fs.writeFileSync(path.join(parent, 'elements.json'), JSON.stringify([
    { id: 'one', tag: 'div', component: 'src/components/child', bindings: { title: 'heading' }, children: [] },
  ]));
  const { app, routes } = router();
  registerAttributesMiddleware(app, { rootDir: root });
  const body = { componentDir: child, key: 'title', previousKey: 'title',
    definition: { label: 'Title', description: 'Title', type: 'string' }, defaultValue: 'Updated' };
  assert.equal((await request(routes['post /__caweb/attributes'], body)).status, 409);
  assert.equal((await request(routes['post /__caweb/attributes'], { ...body, confirmShared: true })).status, 200);
  const rename = await request(routes['post /__caweb/attributes'], {
    ...body, key: 'renamed', confirmShared: true,
  });
  assert.equal(rename.status, 409);
  assert.match(rename.payload.error, /Remove the "title" binding/);
});

test('element saves do not overwrite handwritten files without confirmation', async (t) => {
  const { root, parent } = fixture(t);
  const { app, routes } = router();
  registerElementsMiddleware(app, { rootDir: root });
  const body = { componentDir: parent, elements: [{ id: 'root', tag: 'div', children: [] }] };
  const original = fs.readFileSync(path.join(parent, 'parent.jsx'), 'utf8');
  assert.equal((await request(routes['post /__caweb/elements'], body)).status, 409);
  assert.equal(fs.readFileSync(path.join(parent, 'parent.jsx'), 'utf8'), original);
  assert.equal(fs.existsSync(path.join(parent, 'elements.json')), false);
  assert.equal((await request(routes['post /__caweb/elements'], { ...body, confirmOverwrite: true })).status, 200);
});

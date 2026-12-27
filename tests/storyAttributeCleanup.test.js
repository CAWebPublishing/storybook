import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import ts from 'typescript';
import { prepareStoryAttributeCleanup } from '@caweb/storybook/utils/storyAttributeCleanup.js';

/** Create isolated component and story roots for attribute-cleanup tests. */
function makeProject(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-story-delete-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const components = path.join(root, 'src/components');
  const semantics = path.join(root, 'src/semantics');
  fs.mkdirSync(components, { recursive: true });
  fs.mkdirSync(semantics, { recursive: true });
  return { root, components, semantics };
}

/** Create parent directories and write a fixture file. */
function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

test('removes only matching story args and argTypes, including shared and assigned overrides', (t) => {
  const { components, semantics } = makeProject(t);
  const dir = path.join(components, 'card');
  const file = path.join(dir, 'card.stories.tsx');
  const source = `import attributes from './attributes.json';
import defaults from './default-attributes.json';
import { buildArgs, buildArgTypes, applyPriorityOrder } from '@caweb/storybook/utils/buildArgTypes.js';
const { args, argTypes } = applyPriorityOrder(buildArgTypes(attributes, defaults), buildArgs(attributes, defaults));
const shared = { title: 'shared', other: { title: 'nested' } };
const meta = { args, argTypes };
export default meta;
export const Default = {
  args: buildArgs(attributes, { ...shared, title: 'override', keep: true }),
  argTypes: { title: { control: 'text' }, keep: { control: 'boolean' } },
  render: (args) => <div>{args.title}</div>,
};
export const Legacy = (args) => <div>{args.title}</div>;
Legacy.args = { title: 'legacy', keep: true };
Legacy['argTypes'] = { keep: {}, title: {} };
`;
  write(file, source);
  const changes = prepareStoryAttributeCleanup(dir, [components, semantics], 'title');
  assert.equal(changes.length, 1);
  assert.equal(changes[0].original, source);
  assert.equal(fs.readFileSync(file, 'utf8'), source);
  const output = changes[0].content;
  assert.doesNotMatch(output, /title: '(shared|override|legacy)'/);
  assert.doesNotMatch(output, /title: \{(?: control: 'text' )?\}/);
  assert.match(output, /other: \{ title: 'nested' \}/);
  assert.equal((output.match(/args\.title/g) || []).length, 2);
  assert.match(output, /keep: true/);
  assert.equal(ts.createSourceFile(file, output, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX).parseDiagnostics.length, 0);
});

test('cleans parent stories importing the component without touching unrelated stories', (t) => {
  const { root, components, semantics } = makeProject(t);
  const dir = path.join(semantics, 'header/navigation');
  const related = path.join(semantics, 'header/header.stories.jsx');
  const unrelated = path.join(components, 'other/other.stories.jsx');
  const pages = path.join(root, 'storybook-pages');
  const pageStory = path.join(pages, 'navigation.stories.jsx');
  write(path.join(semantics, 'header/branding/attributes.json'), '{"logo": {}}');
  write(related, `import attributes from './navigation/attributes.json';
import branding from './branding/attributes.json';
import buildArgTypes from '@caweb/storybook/utils/buildArgTypes.js';
const allAttributes = { ...attributes, ...branding };
export default { argTypes: buildArgTypes(allAttributes) };
export const Primary = { args: { menu: 'open', label: 'Keep' } };
`);
  write(pageStory, `import attributes from '../src/semantics/header/navigation/attributes.json';\nexport const Page = { args: { menu: 'open' } };\n`);
  const otherSource = `export const Primary = { args: { menu: 'unrelated' } };\n`;
  write(unrelated, otherSource);
  const changes = prepareStoryAttributeCleanup(dir, [components, semantics, pages], 'menu');
  assert.deepEqual(changes.map((change) => change.path), [related, pageStory]);
  assert.doesNotMatch(changes[0].content, /menu:/);
  assert.match(changes[0].content, /label: 'Keep'/);
  assert.doesNotMatch(changes[1].content, /menu:/);
  assert.equal(fs.readFileSync(unrelated, 'utf8'), otherSource);
});

test('preserves valid object syntax and comments when removing quoted and adjacent properties', (t) => {
  const { components, semantics } = makeProject(t);
  const dir = path.join(components, 'card');
  const file = path.join(dir, 'card.stories.jsx');
  write(file, `export const First = { args: { 'quoted"key': 1, keep: 2 } };
export const Middle = { args: { keep: 1, 'quoted"key': 2, other: 3 } };
export const Last = { args: { keep: 1, /* preserve this */ 'quoted"key': 2 } };
export const Consecutive = { args: { keep: 1, 'quoted"key': 2, ['quoted"key']: 3 } };
export const Trailing = { args: { keep: 1, 'quoted"key': 2, } };
`);
  const [change] = prepareStoryAttributeCleanup(dir, [components, semantics], 'quoted"key');
  assert.doesNotMatch(change.content, /quoted"key/);
  assert.match(change.content, /\/\* preserve this \*\//);
  assert.equal(ts.createSourceFile(file, change.content, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX).parseDiagnostics.length, 0);
});

test('rejects imported override maps containing the deleted key', (t) => {
  const { components, semantics } = makeProject(t);
  const dir = path.join(components, 'card');
  write(path.join(dir, 'shared.json'), '{"title": "Shared"}');
  write(path.join(dir, 'card.stories.jsx'), `import shared from './shared.json';\nexport const Default = { args: { ...shared } };\n`);
  assert.throws(() => prepareStoryAttributeCleanup(dir, [components, semantics], 'title'), /update the story manually/);
});

test('does not modify an override map shared with rendering or exported separately', (t) => {
  const { components, semantics } = makeProject(t);
  const dir = path.join(components, 'card');
  const file = path.join(dir, 'card.stories.jsx');
  write(file, `const shared = { title: 'Heading' };\nexport const Default = { args: shared, render: () => shared.title };\n`);
  assert.throws(() => prepareStoryAttributeCleanup(dir, [components, semantics], 'title'), /update the story manually/);
  write(file, `export const shared = { title: 'Heading' };\nexport const Default = { args: shared };\n`);
  assert.throws(() => prepareStoryAttributeCleanup(dir, [components, semantics], 'title'), /update the story manually/);
});

test('deletion updates stories and defaults, or leaves all files unchanged for dynamic args', async (t) => {
  const { root, components } = makeProject(t);
  const dir = path.join(components, 'card');
  const attrsPath = path.join(dir, 'attributes.json');
  const defaultsPath = path.join(dir, 'default-attributes.json');
  const storyPath = path.join(dir, 'card.stories.jsx');
  const story = `export const Default = { args: { title: 'Heading', keep: 'Value' }, render: (args) => args.title };\n`;
  write(attrsPath, JSON.stringify({
    title: { label: 'Title', description: 'Title text', priority: 8 },
    keep: { label: 'Keep', description: 'Keep text', priority: 3 },
  }));
  write(defaultsPath, JSON.stringify({ title: 'Default', keep: 'Value' }));
  write(storyPath, story);
  const before = [attrsPath, defaultsPath, storyPath].map((file) => fs.readFileSync(file, 'utf8'));
  const dynamicPath = path.join(dir, 'dynamic.stories.jsx');
  write(dynamicPath, `export const Dynamic = { args: { ...makeArgs() } };\n`);
  const previous = process.cwd();
  try {
    process.chdir(root);
    const { registerAttributesMiddleware } = await import(`@caweb/storybook/utils/attributesApi.js?stories=${Date.now()}`);
    const routes = {};
    const router = Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
      [method, (url, handler) => { routes[`${method} ${url}`] = handler; }]));
    registerAttributesMiddleware(router);
    const request = async (method, url, body) => {
      const req = Readable.from([JSON.stringify({ componentDir: dir, ...body })]);
      let payload;
      const res = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
      await routes[`${method} ${url}`](req, res);
      return { status: res.statusCode, payload };
    };
    const remove = () => request('delete', '/__caweb/attributes', { key: 'title' });
    const restore = (restoreToken) => request('post', '/__caweb/attributes/restore', { restoreToken });
    const blocked = await remove();
    assert.equal(blocked.status, 409);
    assert.match(blocked.payload.error, /dynamic args/);
    assert.deepEqual([attrsPath, defaultsPath, storyPath].map((file) => fs.readFileSync(file, 'utf8')), before);

    fs.unlinkSync(dynamicPath);
    const originalWrite = fs.writeFileSync;
    let fail = true;
    try {
      fs.writeFileSync = (file, ...args) => {
        if (file === defaultsPath && fail) {
          fail = false;
          throw new Error('Simulated write failure');
        }
        return originalWrite(file, ...args);
      };
      const failed = await remove();
      assert.equal(failed.status, 500);
      assert.match(failed.payload.error, /Simulated write failure/);
    } finally {
      fs.writeFileSync = originalWrite;
    }
    assert.deepEqual([attrsPath, defaultsPath, storyPath].map((file) => fs.readFileSync(file, 'utf8')), before);
    const result = await remove();
    assert.equal(result.status, 200);
    assert.deepEqual(result.payload.updatedStories, ['src/components/card/card.stories.jsx']);
    assert.equal(result.payload.attributes.keep.priority, 3);
    assert.equal(JSON.parse(fs.readFileSync(attrsPath, 'utf8')).title, undefined);
    assert.equal(JSON.parse(fs.readFileSync(defaultsPath, 'utf8')).title, undefined);
    const updated = fs.readFileSync(storyPath, 'utf8');
    assert.doesNotMatch(updated, /title: 'Heading'/);
    assert.match(updated, /render: \(args\) => args\.title/);
    assert.match(updated, /keep: 'Value'/);

    fs.writeFileSync(storyPath, `${updated}// later edit\n`);
    const conflict = await restore(result.payload.restoreToken);
    assert.equal(conflict.status, 409);
    assert.match(conflict.payload.error, /changed after deletion/);
    assert.equal(JSON.parse(fs.readFileSync(attrsPath, 'utf8')).title, undefined);
    assert.match(fs.readFileSync(storyPath, 'utf8'), /later edit/);
    fs.writeFileSync(storyPath, updated);
    const changed = await request('post', '/__caweb/attributes', {
      key: 'keep', previousKey: 'keep',
      definition: { label: 'Changed', description: 'Kept later edit', priority: 3 },
      defaultValue: 'Changed default',
    });
    assert.equal(changed.status, 200);
    const beforeRestore = [attrsPath, defaultsPath, storyPath].map((file) => fs.readFileSync(file, 'utf8'));
    let failRestore = true;
    try {
      fs.writeFileSync = (file, ...args) => {
        if (file === defaultsPath && failRestore) {
          failRestore = false;
          throw new Error('Simulated restore failure');
        }
        return originalWrite(file, ...args);
      };
      const failedRestore = await restore(result.payload.restoreToken);
      assert.equal(failedRestore.status, 500);
      assert.match(failedRestore.payload.error, /Simulated restore failure/);
    } finally {
      fs.writeFileSync = originalWrite;
    }
    assert.deepEqual([attrsPath, defaultsPath, storyPath].map((file) => fs.readFileSync(file, 'utf8')), beforeRestore);
    const restored = await restore(result.payload.restoreToken);
    assert.equal(restored.status, 200);
    assert.deepEqual(restored.payload.order, ['title', 'keep']);
    assert.equal(restored.payload.attributes.title.priority, 8);
    assert.equal(restored.payload.attributes.keep.label, 'Changed');
    assert.deepEqual(restored.payload.defaults, { title: 'Default', keep: 'Changed default' });
    assert.equal(fs.readFileSync(storyPath, 'utf8'), story);
    assert.equal((await restore(result.payload.restoreToken)).status, 404);

    assert.equal((await request('post', '/__caweb/attributes', { rootAttrs: { id: 'card' } })).status, 200);
    const rootDeleted = await request('delete', '/__caweb/attributes', { key: 'attrs' });
    assert.equal(rootDeleted.status, 200);
    assert.equal(rootDeleted.payload.attributes.attrs, undefined);
    assert.equal((await restore(rootDeleted.payload.restoreToken)).payload.attributes.attrs.id, 'card');
  } finally {
    process.chdir(previous);
  }
});

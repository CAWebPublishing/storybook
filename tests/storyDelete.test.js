import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { loadCsf } from 'storybook/internal/csf-tools';
import { removeStoryExport, registerStoryDeleteMiddleware } from '../src/utils/storyDeleteApi.js';
import { createMiddleware } from '../src/middleware.js';

/** Return the story export names that Storybook indexes from a source string. */
function stories(source) {
  return loadCsf(source, { fileName: 'example.stories.jsx', makeTitle: (title) => title }).parse().stories.map((story) => story.exportName);
}

test('deletes only the selected story and preserves declarations used by other stories', () => {
  const source = `export default { title: 'Example' };
export const First = { args: { label: 'first' } };
export const Shared = { args: { label: 'shared' } };
export const Next = { args: { ...Shared.args } };
`;
  const first = removeStoryExport(source, 'example.stories.jsx', 'example--first');
  assert.deepEqual(stories(first), ['Shared', 'Next']);
  assert.doesNotMatch(first, /const First/);
  const shared = removeStoryExport(source, 'example.stories.jsx', 'example--shared');
  assert.deepEqual(stories(shared), ['First', 'Next']);
  assert.match(shared, /const Shared =/);
  assert.match(shared, /\.\.\.Shared\.args/);
  assert.throws(() => removeStoryExport(source, 'example.stories.jsx', 'example--missing'), /not found/);
});

test('deletes named re-exports without touching adjacent exports', () => {
  const source = `export default { title: 'Example' };
const First = {}, Second = {}, Third = {};
export { First, Second as Middle, Third };
`;
  for (const [id, expected] of [['first', ['Middle', 'Third']], ['middle', ['First', 'Third']], ['third', ['First', 'Middle']]]) {
    assert.deepEqual(stories(removeStoryExport(source, 'example.stories.jsx', `example--${id}`)), expected);
  }
  const combined = `export default { title: 'Example' }; export const First = {}, /* keep */ Second = {}, Third = First;`;
  for (const [id, expected] of [['first', ['Second', 'Third']], ['second', ['First', 'Third']], ['third', ['First', 'Second']]]) {
    const result = removeStoryExport(combined, 'example.stories.jsx', `example--${id}`);
    assert.deepEqual(stories(result), expected);
    assert.match(result, /\/\* keep \*\//);
  }
});

test('preserves local references in TypeScript and CSF2 story assignments', () => {
  const source = `export default { title: 'Example' };
export const First: Story = (args) => <div>{args.label}</div>;
First.args = { label: 'first' };
export const Second = { render: First };
`;
  const result = removeStoryExport(source, 'example.stories.tsx', 'example--first');
  assert.match(result, /const First: Story/);
  assert.match(result, /First\.args/);
  const parsed = loadCsf(result, { fileName: 'example.stories.tsx', makeTitle: (title) => title }).parse();
  assert.deepEqual(parsed.stories.map((story) => story.exportName), ['Second']);
});

test('deletion endpoint confines writes to local story files and rejects stale or unsafe requests', async (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-delete-story-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const storiesDir = path.join(root, 'src');
  fs.mkdirSync(storiesDir);
  const file = path.join(storiesDir, 'example.stories.jsx');
  const source = `export default { title: 'Example' };\nexport const First = {};\nexport const Second = {};\n`;
  fs.writeFileSync(file, source);
  const outside = path.join(root, 'outside.stories.jsx');
  fs.writeFileSync(outside, source);
  fs.symlinkSync(outside, path.join(storiesDir, 'link.stories.jsx'));
  let handler;
  registerStoryDeleteMiddleware({ delete: (_route, callback) => { handler = callback; } }, { rootDir: root, storyRoots: [storiesDir] });
  /** Send a request to the registered middleware. */
  const request = async (input, origin = 'http://localhost:6006') => {
    const req = Readable.from([JSON.stringify(input)]);
    req.headers = { origin, host: 'localhost:6006' };
    const res = { statusCode: 200, setHeader() {}, end(data) { this.body = JSON.parse(data); } };
    await handler(req, res);
    return res;
  };
  const input = { storyId: 'example--first', importPath: './src/example.stories.jsx' };
  assert.equal((await request(input, 'http://other.example')).statusCode, 403);
  assert.equal((await request({ ...input, importPath: './outside.stories.jsx' })).statusCode, 403);
  assert.equal((await request({ ...input, importPath: './src/link.stories.jsx' })).statusCode, 403);
  assert.equal((await request({ ...input, importPath: './src/missing.stories.jsx' })).statusCode, 404);
  assert.equal((await request({ ...input, storyId: 'example--missing' })).statusCode, 404);
  assert.equal(fs.readFileSync(file, 'utf8'), source);
  assert.equal((await request(input)).statusCode, 200);
  assert.deepEqual(stories(fs.readFileSync(file, 'utf8')), ['Second']);
  assert.equal(fs.readFileSync(outside, 'utf8'), source);
  assert.equal((await request(input)).statusCode, 404);
});

test('story deletion middleware remains registered when builders are disabled', (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-delete-config-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const routes = [];
  createMiddleware({ rootDir: root, builders: { attributes: false, elements: false, scss: false } })({
    delete: (route) => routes.push(route),
  });
  assert.deepEqual(routes, ['/__caweb/story']);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { transform } from 'esbuild';
import { addons, managerEntries, managerHead, previewAnnotations, previewHead, viteFinal } from '@caweb/storybook';
import { createMiddleware } from '@caweb/storybook/middleware';
import { buildSchema } from '@caweb/storybook/schema';
import { loadPreset, loadAllPresets } from 'storybook/internal/common';
import { createConfigBridge, createMainConfig } from '@caweb/storybook/config';
import HtmlInclude from '@caweb/storybook/components/HtmlInclude';
import { createElement, createRef, forwardRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);

test('the public HtmlInclude export renders trusted partials with default and semantic wrappers', () => {
  const html = '<strong>Included markup</strong>';
  assert.equal(renderToStaticMarkup(createElement(HtmlInclude, { html })), `<div>${html}</div>`);
  assert.equal(renderToStaticMarkup(createElement(HtmlInclude, {
    html, as: 'header', className: 'global-header',
  })), `<header class="global-header">${html}</header>`);
});

test('the public HtmlInclude export forwards a ref and inline style to its wrapper', () => {
  const ref = createRef();
  let receivedRef;
  /** Capture the wrapper ref while rendering a custom element. */
  const Wrapper = forwardRef((props, forwardedRef) => {
    receivedRef = forwardedRef;
    return createElement('section', props);
  });
  const output = renderToStaticMarkup(createElement(HtmlInclude, {
    html: '<strong>Included markup</strong>', as: Wrapper, ref, style: { display: 'contents' },
  }));
  assert.equal(receivedRef, ref);
  assert.equal(output, '<section style="display:contents"><strong>Included markup</strong></section>');
});

test('Storybook discovers the preset and loads its docs addon', async (t) => {
  const rootDir = fixture(t);
  const loaded = await loadPreset({
    name: require.resolve('@caweb/storybook/preset'),
    options: { rootDir },
  }, 0, { configDir: rootDir, configType: 'DEVELOPMENT', isCritical: true });
  const names = loaded.map(({ name }) => name);
  assert.ok(names.includes(require.resolve('@storybook/addon-docs/preset')));
  assert.ok(names.includes(require.resolve('@caweb/storybook/preset')));
  assert.ok(!names.some((name) => name.includes('addon-webpack5-compiler-swc')));
  const disabled = await loadPreset({
    name: require.resolve('@caweb/storybook/preset'),
    options: { rootDir, docs: false },
  }, 0, { configDir: rootDir, isCritical: true });
  assert.equal(disabled.length, 1);
});

/** Create a temporary project root that is removed when the test finishes. */
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-storybook-test-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('a clean package retains the schema executable after its prepack build', (t) => {
  const project = fixture(t);
  const source = path.resolve(import.meta.dirname, '..');
  for (const entry of ['package.json', 'bin', 'src', 'webpack.config.js', 'GETSTARTED.md', 'tests/README.md']) {
    const target = path.join(project, entry);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(path.join(source, entry), target, { recursive: true });
  }
  const packageJson = path.join(project, 'package.json');
  const packageManifest = JSON.parse(fs.readFileSync(packageJson, 'utf8'));
  packageManifest.version = `0.0.0-test.${process.pid}.${Date.now()}`;
  fs.writeFileSync(packageJson, `${JSON.stringify(packageManifest, null, 2)}\n`);
  fs.symlinkSync(path.join(source, 'node_modules'), path.join(project, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir');
  const packed = spawnSync('npm', ['pack', '--json', '--pack-destination', project], {
    cwd: project, encoding: 'utf8', timeout: 120_000,
  });
  assert.ifError(packed.error);
  assert.equal(packed.status, 0, packed.stderr);
  const published = spawnSync('npm', [
    'publish', '--dry-run', '--ignore-scripts', '--offline', '--json', '--tag', 'test',
  ], {
    cwd: project, encoding: 'utf8', timeout: 120_000,
  });
  assert.ifError(published.error);
  assert.equal(published.status, 0, published.stderr);
  assert.doesNotMatch(published.stderr, /"bin\[caweb-schema\]".*invalid and removed/);
  const filesIn = (root) => fs.readdirSync(root, { recursive: true })
    .filter((name) => fs.statSync(path.join(root, name)).isFile()).sort();
  const generated = path.join(project, 'build');
  const committed = path.join(source, 'build');
  const files = filesIn(generated);
  assert.deepEqual(filesIn(committed), files, 'The checked-in build must match a clean build');
  for (const file of files) {
    assert.deepEqual(fs.readFileSync(path.join(committed, file)),
      fs.readFileSync(path.join(generated, file)), `Outdated build output: ${file}`);
  }
  const output = JSON.parse(packed.stdout);
  const artifact = Array.isArray(output) ? output[0] : Object.values(output)[0];
  const extract = spawnSync('tar', ['-xzf', path.join(project, artifact.filename), '-C', project], {
    encoding: 'utf8',
  });
  assert.ifError(extract.error);
  assert.equal(extract.status, 0, extract.stderr);
  const packageDir = path.join(project, 'package');
  const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
  assert.equal(manifest.bin['caweb-schema'], 'bin/caweb-schema.js');
  assert.ok(fs.existsSync(path.join(packageDir, 'GETSTARTED.md')));
  assert.ok(fs.existsSync(path.join(packageDir, 'tests/README.md')));
  const consumer = path.join(project, 'consumer');
  component(consumer, 'Title');
  const executable = path.join(packageDir, manifest.bin['caweb-schema']);
  const args = ['--root-dir', consumer, '--roots', 'components', '--schema-path', 'schemas/custom.json'];
  const result = process.platform === 'win32'
    ? spawnSync(process.execPath, [executable, ...args], { encoding: 'utf8' })
    : spawnSync(executable, args, { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.existsSync(path.join(consumer, 'schemas/custom.json')));
});

/** Write minimal component metadata into a consumer project's component tree. */
function component(root, title) {
  const directory = path.join(root, 'components/demo');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'attributes.json'), JSON.stringify({
    title: { label: title, description: 'Heading', type: 'string', control: 'text' },
  }));
}

/** Create a small route registry matching the middleware router interface. */
function router() {
  const routes = new Map();
  return {
    routes,
    get(route, handler) { routes.set(`GET ${route}`, handler); },
    post(route, handler) { routes.set(`POST ${route}`, handler); },
    put(route, handler) { routes.set(`PUT ${route}`, handler); },
    delete(route, handler) { routes.set(`DELETE ${route}`, handler); },
  };
}

/** Invoke a registered route with a minimal request and response pair. */
function call(router, route, url) {
  const result = {};
  router.routes.get(route)({ url }, {
    set statusCode(value) { result.status = value; },
    setHeader() {},
    end(body) { result.body = JSON.parse(body); },
  });
  return result;
}

test('the preset exposes compiled browser entries and omits filesystem builders from static builds', async () => {
  assert.ok(addons().every((entry) => fs.existsSync(entry)));
  const development = managerEntries();
  const production = managerEntries([], { configType: 'PRODUCTION' });
  assert.equal(production.length, 3);
  assert.ok(production.every((entry) => !/(attribute|element|scss)-builder/.test(entry)));
  for (const entry of [...development, ...previewAnnotations()]) {
    const code = fs.readFileSync(entry, 'utf8');
    assert.doesNotMatch(code, /@src\/|node:fs|semantics\/header/);
    await transform(code, { loader: 'js' });
  }
  const preview = fs.readFileSync(previewAnnotations()[0], 'utf8');
  assert.match(preview, /import \* as \w+ from ["']storybook\/preview-api["']/);
  assert.equal(managerEntries([], { builders: { attributes: false, elements: false, scss: false, split: false } }).length, 2);
  assert.match(managerHead('', {
    rootDir: process.cwd(), roots: ['components'], defaultDirs: { attributes: 'components/demo' },
  }), /"roots":\["components"\],"entry":"src\/styles\/index\.scss"/);
  assert.match(previewHead('', { rootDir: process.cwd() }), /"entry":"src\/styles\/index\.scss"/);
  const vite = await viteFinal({ resolve: { alias: { '@local': '/project/local' } } }, { rootDir: process.cwd() });
  assert.equal(vite.resolve.alias['@src'], path.join(process.cwd(), 'src'));
  assert.equal(vite.resolve.alias['@local'], '/project/local');
  assert.ok(vite.css.preprocessorOptions.scss.loadPaths.includes(path.join(process.cwd(), 'src', 'styles')));
});

test('the source plugin ignores virtual modules and transforms real HTML imports', async (t) => {
  const rootDir = fixture(t);
  const srcDir = path.join(rootDir, 'src');
  fs.mkdirSync(srcDir);
  const file = path.join(srcDir, 'page.html');
  fs.writeFileSync(file, '<include src="partial.html"/>');
  fs.writeFileSync(path.join(srcDir, 'partial.html'), '<p>Included</p>');
  const vite = await viteFinal({}, { rootDir });
  const plugin = vite.plugins.find(({ name }) => name === 'caweb-storybook-source-modules');
  assert.ok(plugin);
  const context = { addWatchFile() {} };
  assert.equal(plugin.transform.call(context, '<html></html>', '\0/iframe.html'), null);
  assert.equal(plugin.transform.call(context, '# Virtual', '\0/readme.md'), null);
  assert.equal(plugin.transform.call(context, fs.readFileSync(file, 'utf8'), file),
    'export default "<p>Included</p>";');
  assert.equal(plugin.transform.call(context, '<p>Raw</p>', `${file}?raw`), null);
});

test('middleware handles multiple consumer roots and schema generation without project scripts', (t) => {
  const first = fixture(t);
  const second = fixture(t);
  component(first, 'First');
  component(second, 'Second');
  const schemaFile = require.resolve('@caweb/storybook/schemas/attributes.schema.json');
  const canonical = fs.readFileSync(schemaFile, 'utf8');
  assert.deepEqual(JSON.parse(canonical), buildSchema());
  for (const [rootDir, label] of [[first, 'First'], [second, 'Second']]) {
    const app = router();
    createMiddleware({ rootDir, roots: ['components'], storyRoots: [], builders: { scss: false } })(app);
    const loaded = call(app, 'GET /__caweb/attributes', '/__caweb/attributes?componentDir=components/demo');
    assert.equal(loaded.status, 200);
    assert.equal(loaded.body.attributes.title.label, label);
    const rejected = call(app, 'GET /__caweb/attributes', '/__caweb/attributes?componentDir=../outside');
    assert.equal(rejected.status, 403);
    const generated = call(app, 'POST /__caweb/schema', '/__caweb/schema');
    assert.equal(generated.status, 200);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(rootDir, 'schemas/attributes.schema.json'), 'utf8')), buildSchema());
  }
  assert.equal(fs.readFileSync(schemaFile, 'utf8'), canonical);
  assert.throws(() => createMiddleware({ rootDir: first, roots: ['../outside'] }), /escapes rootDir/);
  assert.throws(() => createMiddleware({ rootDir: path.join(first, 'node_modules/package') }), /consuming project/);
});

test('the schema CLI reports validation failures and supports a custom project layout', (t) => {
  const root = fixture(t);
  component(root, 'Title');
  const cli = path.resolve(import.meta.dirname, '../build/schema/cli.js');
  const args = [cli, '--root-dir', root, '--roots', 'components', '--schema-path', 'schemas/custom.json'];
  const generated = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(generated.status, 0, generated.stderr);
  assert.ok(fs.existsSync(path.join(root, 'schemas/custom.json')));
  const checked = spawnSync(process.execPath, [...args, '--check'], { encoding: 'utf8' });
  assert.equal(checked.status, 0, checked.stderr);
  fs.writeFileSync(path.join(root, 'components/demo/attributes.json'), '{"title":{}}');
  const invalid = spawnSync(process.execPath, [...args, '--check'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /label|description/);
});

test('root adapters preserve hooks, preview references, portable paths, and shared middleware options', async (t) => {
  for (const label of ['First', 'Second']) {
    const rootDir = fixture(t);
    component(rootDir, label);
    fs.writeFileSync(path.join(rootDir, 'package.json'), '{"type":"module"}');
    fs.writeFileSync(path.join(rootDir, 'preview.js'),
      'if (typeof window === "undefined") throw new Error("Preview must not execute in Node");\nexport default {};');
    fs.writeFileSync(path.join(rootDir, 'extra-preset.js'), 'export const bridgeAddon = (_, options) => options.label;');
    fs.writeFileSync(path.join(rootDir, 'storybook.config.js'), `export default {
      main: {
        addons: [{ name: './extra-preset.js', options: { label: ${JSON.stringify(label)} } }],
        stories: ['./frontend/**/*.stories.jsx', { directory: './frontend', files: '*.stories.jsx', titlePrefix: 'Demo' }],
        staticDirs: ['./public', { from: './public', to: '/assets' }],
        viteFinal(config) { return { ...config, projectHook: ${JSON.stringify(label)} }; },
        extraAnnotations: [${JSON.stringify(path.join(rootDir, 'preview.js'))}],
        previewAnnotations(existing) { return [...existing, ...this.extraAnnotations]; },
      },
      caweb: { roots: ['components'], storyRoots: ['frontend'], docs: false, builders: { scss: false } },
      preview: './preview.js',
    };`);
    const bridge = createConfigBridge(path.join(rootDir, 'storybook.config.js'));
    t.after(bridge.cleanup);
    const presets = await loadAllPresets({ configDir: bridge.directory, configType: 'DEVELOPMENT', isCritical: true });
    assert.deepEqual(await presets.apply('stories', []), [
      '../../frontend/**/*.stories.jsx', { directory: '../../frontend', files: '*.stories.jsx', titlePrefix: 'Demo' },
    ]);
    assert.deepEqual(await presets.apply('staticDirs', []), ['../../public', { from: '../../public', to: '/assets' }]);
    const previews = await presets.apply('previewAnnotations', []);
    assert.equal(previews.filter((entry) => entry === path.join(rootDir, 'preview.js')).length, 1);
    assert.ok(previews.some((entry) => entry === require.resolve('@caweb/storybook/preview')));
    assert.equal(await presets.apply('bridgeAddon'), label);
    const built = await presets.apply('viteFinal', {});
    assert.equal(built.projectHook, label);
    assert.equal(built.resolve.alias['@src'], path.join(rootDir, 'src'));
    const middleware = (await import(pathToFileURL(path.join(bridge.directory, 'middleware.js')).href)).default;
    const app = router();
    middleware(app);
    assert.equal(call(app, 'GET /__caweb/attributes', '/__caweb/attributes?componentDir=components/demo').body.attributes.title.label, label);
    assert.ok(!app.routes.has('GET /__caweb/scss'));
    bridge.cleanup();
    assert.ok(!fs.existsSync(bridge.directory));
  }
});

test('generated ESM adapters support CommonJS projects and preserve Storybook lock bytes', async (t) => {
  const rootDir = fixture(t);
  fs.writeFileSync(path.join(rootDir, 'package.json'), '{"type":"commonjs"}');
  fs.writeFileSync(path.join(rootDir, 'storybook.config.js'), 'module.exports = { main: { stories: ["./stories/*.js"] } };');
  const lock = path.join(rootDir, 'storybook.lock');
  fs.writeFileSync(lock, 'Original Storybook record\n');
  const modified = fs.statSync(lock).mtimeMs;
  const bridge = createConfigBridge(path.join(rootDir, 'storybook.config.js'));
  t.after(bridge.cleanup);
  const main = (await import(pathToFileURL(path.join(bridge.directory, 'main.js')).href)).default;
  assert.deepEqual(main.stories, ['../../stories/*.js']);
  bridge.cleanup();
  assert.equal(fs.readFileSync(lock, 'utf8'), 'Original Storybook record\n');
  assert.equal(fs.statSync(lock).mtimeMs, modified);
  const updated = createConfigBridge(path.join(rootDir, 'storybook.config.js'));
  t.after(updated.cleanup);
  fs.writeFileSync(path.join(updated.directory, 'storybook.lock'), 'Updated by Storybook\n');
  updated.cleanup();
  assert.equal(fs.readFileSync(lock, 'utf8'), 'Updated by Storybook\n');
});

test('config bridges share a stable parent, isolate concurrent runs, and prune stale runs', (t) => {
  const rootDir = fixture(t);
  const configFile = path.join(rootDir, 'storybook.config.js');
  const bridgeRoot = path.join(rootDir, '.caweb-storybook');
  const staleDirectory = path.join(bridgeRoot, 'run-2147483647-stale');
  fs.writeFileSync(configFile, 'export default {};');
  fs.mkdirSync(staleDirectory, { recursive: true });
  fs.writeFileSync(path.join(staleDirectory, 'storybook.lock'), 'Saved from stale run\n');

  const first = createConfigBridge(configFile);
  t.after(first.cleanup);
  const second = createConfigBridge(configFile);
  t.after(second.cleanup);

  assert.equal(path.dirname(first.directory), bridgeRoot);
  assert.equal(path.dirname(second.directory), bridgeRoot);
  assert.notEqual(first.directory, second.directory);
  assert.ok(!fs.existsSync(staleDirectory));
  assert.equal(fs.readFileSync(path.join(rootDir, 'storybook.lock'), 'utf8'), 'Saved from stale run\n');
  assert.equal(fs.readFileSync(path.join(second.directory, 'storybook.lock'), 'utf8'), 'Saved from stale run\n');

  first.cleanup();
  second.cleanup();
  assert.deepEqual(fs.readdirSync(bridgeRoot), []);
});

test('invalid root settings report errors instead of silently using native configuration', (t) => {
  const rootDir = fixture(t);
  const context = { rootDir, configDir: path.join(rootDir, '.generated') };
  for (const config of [null, { main: { stories: 'invalid' } }, { preview: {} },
    { caweb: { roots: ['../outside'] } }, { caweb: { builders: { scss: 'false' } } },
    { caweb: { docs: 'false' } }, { caweb: { compiler: false } },
    { main: { addons: ['@caweb/storybook'] } }]) {
    assert.throws(() => createMainConfig(config, context));
  }
  assert.equal(createMainConfig({ main: { stories: [] } }, context).framework, '@storybook/react-vite');
  assert.throws(() => createConfigBridge(path.join(rootDir, 'missing.js')), /ENOENT/);
  assert.deepEqual(fs.readdirSync(rootDir), []);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import MinimizerPlugin from 'minimizer-webpack-plugin';
import webpack from 'webpack';
import { createLogger, createServer } from 'vite';
import config from '../webpack.config.js';

test('copied Node modules with top-level await are emitted and minified as ES modules', async () => {
  const assets = new Map();
  const compilation = {
    hooks: { processAssets: { tap(_options, callback) { callback(); } } },
    emitAsset(name, source, info) { assets.set(name, { source, info }); },
  };
  const compiler = {
    hooks: { thisCompilation: { tap(_name, callback) { callback(compilation); } } },
    webpack: {
      Compilation: { PROCESS_ASSETS_STAGE_ADDITIONAL: 0 },
      sources: { RawSource: class { constructor(value) { this.value = value; } } },
    },
  };
  config.plugins.find((plugin) => plugin.constructor.name === 'CopyNodeModulesPlugin').apply(compiler);
  assert.ok(assets.has('addons/divi/utils/attribute-mapper.js'));
  assert.ok(assets.has('addons/divi/templates/webpack.divi.config.js.tpl'));
  for (const name of ['addons/divi/storybook-to-divi.js', 'schema/cli.js']) {
    const asset = assets.get(name);
    assert.equal(asset.info.javascriptModule, true);
    const result = await MinimizerPlugin.terserMinify(
      { [name]: asset.source.value }, undefined, { module: asset.info.javascriptModule }
    );
    assert.ok(result.code);
  }
});

test('compiled preview retains the Vite annotation for nested component imports', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-preview-build-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.symlinkSync(path.resolve(import.meta.dirname, '../node_modules'), path.join(directory, 'node_modules'), 'dir');
  const compiler = webpack({
    ...config,
    entry: { preview: config.entry.preview },
    output: { ...config.output, path: directory, clean: false },
    plugins: [],
  });
  const stats = await new Promise((resolve, reject) => {
    compiler.run((error, result) => {
      compiler.close((closeError) => {
        if (error || closeError) reject(error || closeError);
        else resolve(result);
      });
    });
  });
  assert.equal(stats.hasErrors(), false, stats.toString({ all: false, errors: true }));
  const preview = fs.readFileSync(path.join(directory, 'preview.js'), 'utf8');
  assert.match(preview, /import\(\s*\/\*\s*@vite-ignore\s*\*\//);

  const warnings = [];
  const logger = createLogger('silent');
  logger.warn = (message) => warnings.push(message);
  const server = await createServer({
    configFile: false, root: directory, cacheDir: path.join(directory, '.vite'),
    server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true }, customLogger: logger,
  });
  try {
    assert.ok(await server.transformRequest('/preview.js'));
    assert.ok(!warnings.some((message) => message.includes('dynamic import cannot be analyzed')),
      warnings.join('\n'));
    fs.writeFileSync(path.join(directory, 'unannotated.js'),
      preview.replace(/\/\*\s*@vite-ignore\s*\*\//, ''));
    assert.ok(await server.transformRequest('/unannotated.js'));
    assert.ok(warnings.some((message) => message.includes('dynamic import cannot be analyzed')));
  } finally {
    await server.close();
  }
});

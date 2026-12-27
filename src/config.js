import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveProjectOptions } from './options.js';

function object(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${name} must be an object.`);
  }
  return value;
}

export function getConfigOptions(config, rootDir) {
  object(config, 'Storybook configuration');
  const options = object(config.caweb ?? {}, 'caweb');
  if (options.rootDir !== undefined) throw new Error('caweb.rootDir is determined by the location of storybook.config.js.');
  for (const name of ['docs']) {
    if (options[name] !== undefined && typeof options[name] !== 'boolean') {
      throw new Error(`caweb.${name} must be a boolean.`);
    }
  }
  if (options.compiler !== undefined) {
    throw new Error('caweb.compiler is no longer supported; configure the Vite React plugin in viteFinal instead.');
  }
  const result = { ...options, rootDir };
  resolveProjectOptions(result);
  if (options.builders !== undefined) {
    for (const [name, enabled] of Object.entries(object(options.builders, 'caweb.builders'))) {
      if (!['attributes', 'elements', 'scss', 'split'].includes(name) || typeof enabled !== 'boolean') {
        throw new Error(`Invalid caweb.builders option: ${name}`);
      }
    }
  }
  return result;
}

export function createMainConfig(config, { rootDir, configDir }) {
  const options = getConfigOptions(config, rootDir);
  const main = object(config.main ?? {}, 'main');
  const relative = (value) => {
    if (typeof value !== 'string' || !value.trim()) throw new Error('Configuration paths must be nonempty strings.');
    const result = path.relative(configDir, path.resolve(rootDir, value)).split(path.sep).join('/');
    return result.startsWith('.') ? result : `./${result}`;
  };
  const list = (value, name) => {
    if (!Array.isArray(value)) throw new Error(`${name} must be an array.`);
    return value;
  };
  const addons = list(main.addons ?? [], 'main.addons');
  const resolveName = (name) => {
    if (typeof name !== 'string' || !name.trim()) throw new Error('Framework and addon names must be nonempty strings.');
    return name.startsWith('.') ? path.resolve(rootDir, name) : name;
  };
  const framework = main.framework === undefined ? '@storybook/react-vite' : main.framework;
  if (addons.some((addon) => (typeof addon === 'string' ? addon : addon?.name) === '@caweb/storybook')) {
    throw new Error('@caweb/storybook is registered automatically; configure its options in caweb.');
  }
  let preview;
  if (config.preview !== undefined) {
    if (typeof config.preview !== 'string' || !config.preview.trim()) {
      throw new Error('preview must be a nonempty module path.');
    }
    preview = path.resolve(rootDir, config.preview);
  }
  if (preview && !fs.statSync(preview).isFile()) throw new Error(`Preview is not a file: ${preview}`);
  const annotation = main.previewAnnotations;
  if (annotation !== undefined && typeof annotation !== 'function' && !Array.isArray(annotation)) {
    throw new Error('main.previewAnnotations must be a function or an array.');
  }
  return {
    ...main,
    framework: typeof framework === 'string' ? resolveName(framework)
      : { ...object(framework, 'Framework'), name: resolveName(framework.name) },
    stories: list(main.stories ?? [], 'main.stories').map((story) =>
      typeof story === 'string' ? relative(story) : { ...object(story, 'Story entry'), directory: relative(story.directory) }),
    staticDirs: list(main.staticDirs ?? [], 'main.staticDirs').map((entry) =>
      typeof entry === 'string' ? relative(entry) : { ...object(entry, 'Static directory'), from: relative(entry.from) }),
    addons: [
      ...addons.map((addon) => {
        return typeof addon === 'string' ? resolveName(addon) : { ...object(addon, 'Addon'), name: resolveName(addon.name) };
      }),
      { name: fileURLToPath(new URL('./preset.js', import.meta.url)), options },
    ],
    async previewAnnotations(existing = [], storybookOptions) {
      const entries = typeof annotation === 'function'
        ? await annotation.call(this, existing, storybookOptions)
        : [...existing, ...(annotation ?? [])];
      return preview && !entries.includes(preview) ? [...entries, preview] : entries;
    },
  };
}

function isProcessRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    if (error.code === 'EPERM') return true;
    throw error;
  }
}

function preserveStorybookLock(directory, rootDir) {
  const generatedLock = path.join(directory, 'storybook.lock');
  const projectLock = path.join(rootDir, 'storybook.lock');
  if (!fs.existsSync(generatedLock)) return;

  const contents = fs.readFileSync(generatedLock);
  if (!fs.existsSync(projectLock) || !contents.equals(fs.readFileSync(projectLock))) {
    fs.copyFileSync(generatedLock, projectLock);
  }
}

function removeBridge(directory, rootDir) {
  try {
    preserveStorybookLock(directory, rootDir);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function removeStaleBridges(bridgeRoot, rootDir) {
  for (const entry of fs.readdirSync(bridgeRoot, { withFileTypes: true })) {
    const match = entry.isDirectory() && /^run-(\d+)-/.exec(entry.name);
    if (!match || isProcessRunning(Number(match[1]))) continue;
    removeBridge(path.join(bridgeRoot, entry.name), rootDir);
  }
}

export function createConfigBridge(configFile) {
  const filename = path.resolve(configFile);
  if (!fs.statSync(filename).isFile()) throw new Error(`Configuration is not a file: ${filename}`);
  const rootDir = path.dirname(filename);
  const bridgeRoot = path.join(rootDir, '.caweb-storybook');
  fs.mkdirSync(bridgeRoot, { recursive: true });
  removeStaleBridges(bridgeRoot, rootDir);
  const directory = fs.mkdtempSync(path.join(bridgeRoot, `run-${process.pid}-`));
  const cleanup = () => removeBridge(directory, rootDir);
  try {
    const configImport = `import config from ${JSON.stringify(pathToFileURL(filename).href)};\n`;
    fs.writeFileSync(path.join(directory, 'package.json'), '{"type":"module"}\n');
    fs.writeFileSync(path.join(directory, 'main.js'),
      `${configImport}import { createMainConfig } from ${JSON.stringify(import.meta.url)};\n` +
      `export default createMainConfig(config, ${JSON.stringify({ rootDir, configDir: directory })});\n`);
    fs.writeFileSync(path.join(directory, 'middleware.js'),
      `${configImport}import { getConfigOptions } from ${JSON.stringify(import.meta.url)};\n` +
      `import { createMiddleware } from ${JSON.stringify(new URL('./middleware.js', import.meta.url).href)};\n` +
      `export default createMiddleware(getConfigOptions(config, ${JSON.stringify(rootDir)}));\n`);
    const lock = path.join(rootDir, 'storybook.lock');
    if (fs.existsSync(lock)) fs.copyFileSync(lock, path.join(directory, 'storybook.lock'));
    return { directory, cleanup };
  } catch (error) {
    cleanup();
    throw error;
  }
}

import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolveProjectOptions } from './options.js';
import { viteFinal } from './vite.js';

const require = createRequire(import.meta.url);
const directory = path.dirname(fileURLToPath(import.meta.url));
/** Merge enabled builder flags with the defaults used by the shared preset. */
const builders = (options) => ({ attributes: true, elements: true, scss: true, split: true, ...options.builders });

export { viteFinal };

/** Return the Storybook docs preset unless documentation is explicitly disabled. */
export function addons(options = {}) {
  return options.docs === false ? [] : [require.resolve('@storybook/addon-docs/preset')];
}

/** Append the shared manager and each enabled builder's manager entry. */
export function managerEntries(existing = [], options = {}) {
  const enabled = builders(options);
  const editing = options.configType !== 'PRODUCTION';
  const entries = [path.join(directory, 'client/manager.js')];
  for (const [name, file] of Object.entries({
    attributes: 'attribute-builder', elements: 'element-builder', scss: 'scss-builder', split: 'panel-split',
  })) {
    if (enabled[name] && (editing || name === 'split')) entries.push(path.join(directory, `client/${file}.js`));
  }
  return [...existing, ...entries];
}

/** Inject consumer paths into the manager document as safely escaped JSON. */
export function managerHead(existing = '', options = {}) {
  const paths = resolveProjectOptions(options);
  const settings = {
    roots: paths.roots.map((root) => path.relative(paths.rootDir, root).split(path.sep).join('/')),
    entry: path.relative(paths.rootDir, paths.entry).split(path.sep).join('/'),
    defaultDirs: options.defaultDirs ?? {},
  };
  const json = JSON.stringify(settings).replace(/</g, '\\u003c');
  return `${existing}<script>globalThis.__CAWEB_STORYBOOK_OPTIONS__=${json};</script>`;
}

/** Inject the consumer's stylesheet entry into the preview document. */
export function previewHead(existing = '', options = {}) {
  const paths = resolveProjectOptions(options);
  const settings = {
    entry: path.relative(paths.rootDir, paths.entry).split(path.sep).join('/'),
  };
  const json = JSON.stringify(settings).replace(/</g, '\\u003c');
  return `${existing}<script>globalThis.__CAWEB_STORYBOOK_OPTIONS__=${json};</script>`;
}

/** Append the shared preview annotations module to Storybook's existing entries. */
export function previewAnnotations(existing = []) {
  return [...existing, path.join(directory, 'preview.js')];
}

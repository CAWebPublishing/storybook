import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolveProjectOptions } from './options.js';
import { viteFinal } from './vite.js';
import { selectionIcons } from './utils/iconCatalog.js';
import { readProjectAttributes } from './utils/projectAttributes.js';

const require = createRequire(import.meta.url);
const directory = path.dirname(fileURLToPath(import.meta.url));
/** Merge enabled builder flags with the defaults used by the shared preset. */
const builders = (options) => ({ attributes: true, elements: true, scss: true, split: true, ...options.builders });

export { viteFinal };

/** Place deprecated component entries after active entries while preserving other sort rules. */
export function storySorts(existing = []) {
  const deprecatedLast = (a, b) => {
    const deprecated = (entry) => entry.title.split('/').at(-2)?.trim() === 'Deprecated';
    return Number(deprecated(a)) - Number(deprecated(b));
  };
  return [deprecatedLast, ...existing];
}

/** Return the Storybook docs preset unless documentation is explicitly disabled. */
export function addons(options = {}) {
  return options.docs === false ? [] : [require.resolve('@storybook/addon-docs/preset')];
}

/** Append the shared manager and each enabled builder's manager entry. */
export function managerEntries(existing = [], options = {}) {
  const enabled = builders(options);
  const editing = options.configType !== 'PRODUCTION';
  const entries = [path.join(directory, 'client/manager.js'), path.join(directory, 'client/icon-controls.js')];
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
  let iconCatalog;
  if (paths.iconSelection !== undefined) {
    try {
      const filename = fs.realpathSync(paths.iconSelection);
      resolveProjectOptions({ rootDir: fs.realpathSync(paths.rootDir), iconSelection: filename });
      iconCatalog = selectionIcons(JSON.parse(fs.readFileSync(filename, 'utf8')));
    } catch (error) {
      throw new Error(`Unable to load iconSelection file "${paths.iconSelection}": ${error.message}`, { cause: error });
    }
  }
  const settings = {
    roots: paths.roots.map((root) => path.relative(paths.rootDir, root).split(path.sep).join('/')),
    entry: path.relative(paths.rootDir, paths.entry).split(path.sep).join('/'),
    defaultDirs: options.defaultDirs ?? {},
    builders: builders(options),
    divi: options.divi === true,
    iconCatalog,
    projectAttributes: readProjectAttributes(paths.rootDir),
  };
  const json = JSON.stringify(settings).replace(/</g, '\\u003c');
  return `${existing}<script>globalThis.__CAWEB_STORYBOOK_OPTIONS__=${json};</script>`;
}

/** Inject the consumer's stylesheet entry into the preview document. */
export function previewHead(existing = '', options = {}) {
  const paths = resolveProjectOptions(options);
  const settings = {
    entry: path.relative(paths.rootDir, paths.entry).split(path.sep).join('/'),
    projectAttributes: readProjectAttributes(paths.rootDir),
  };
  const json = JSON.stringify(settings).replace(/</g, '\\u003c');
  return `${existing}<script>globalThis.__CAWEB_STORYBOOK_OPTIONS__=${json};</script>`;
}

/** Append the shared preview annotations module to Storybook's existing entries. */
export function previewAnnotations(existing = []) {
  return [...existing, path.join(directory, 'preview.js')];
}

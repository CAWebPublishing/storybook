import path from 'node:path';

/** Check whether a resolved path remains inside its configured project root. */
const inside = (parent, child) => {
  const relative = path.relative(parent, child);
  return relative === '' || relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

/**
 * Resolve and validate paths used by the CAWeb Storybook tooling.
 * @param {object} [options={}] Consumer project options.
 * @returns {object} Absolute project, source, story, schema, and asset paths.
 */
export function resolveProjectOptions(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? process.cwd());
  if (rootDir.split(path.sep).includes('node_modules')) {
    throw new Error('rootDir must be a consuming project, not an installed package.');
  }
  const resolve = (value) => {
    const target = path.resolve(rootDir, value);
    if (!inside(rootDir, target)) throw new Error(`Project path escapes rootDir: ${value}`);
    return target;
  };
  const roots = options.roots ?? ['src/components', 'src/semantics'];
  const storyRoots = options.storyRoots ?? ['src', 'storybook-pages'];
  const scssPreviewRoots = options.scssPreviewRoots ?? [];
  if (!Array.isArray(roots) || !roots.length || !roots.every((root) => typeof root === 'string')) {
    throw new Error('roots must be a nonempty array of project directories.');
  }
  if (!Array.isArray(storyRoots) || !storyRoots.every((root) => typeof root === 'string')) {
    throw new Error('storyRoots must be an array of project directories.');
  }
  if (!Array.isArray(scssPreviewRoots) || !scssPreviewRoots.every((root) => typeof root === 'string' && root.trim())) {
    throw new Error('scssPreviewRoots must be an array of project directories.');
  }
  const srcDir = resolve(options.srcDir ?? 'src');
  if (options.iconSelection !== undefined &&
      (typeof options.iconSelection !== 'string' || !options.iconSelection.trim() ||
       /^[a-z][a-z\d+.-]*:\/\//i.test(options.iconSelection))) {
    throw new Error('iconSelection must be a nonempty local selection.json file path.');
  }
  return {
    rootDir,
    srcDir,
    roots: roots.map(resolve),
    storyRoots: storyRoots.map(resolve),
    entry: resolve(options.entry ?? path.join(srcDir, 'styles/index.scss')),
    scssPreviewRoots: scssPreviewRoots.map(resolve),
    schemaPath: resolve(options.schemaPath ?? 'schemas/attributes.schema.json'),
    iconSelection: options.iconSelection === undefined ? undefined : resolve(options.iconSelection),
    loadPaths: [path.join(srcDir, 'styles'), path.join(rootDir, 'node_modules'),
      ...(options.loadPaths ?? []).map(resolve)],
    assetRoots: [srcDir, path.join(rootDir, 'node_modules')],
  };
}

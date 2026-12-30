import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as sass from 'sass';
import postcss from 'postcss';
import { SourceMapConsumer } from 'source-map-js';

/** Check whether a resolved file is nested under a directory. */
const inside = (parent, child) => child.startsWith(`${parent}${path.sep}`);
/** Compute the content revision used to reject stale stylesheet saves. */
const revision = (source) => createHash('sha256').update(source).digest('hex');
const require = createRequire(import.meta.url);

/** Create an HTTP error carrying its response status. */
function error(status, message) {
  return Object.assign(new Error(message), { status });
}

/** Resolve a component stylesheet and enforce the configured directory boundaries. */
function resolveTarget(componentDir, roots) {
  if (typeof componentDir !== 'string' || !componentDir.trim()) throw error(400, 'componentDir is required.');
  const dir = path.resolve(componentDir);
  const root = roots.find((candidate) => inside(candidate, dir));
  if (!root) throw error(403, 'Target must be a component or semantic directory.');
  let realRoot;
  let realDir;
  try {
    realRoot = fs.realpathSync(root);
    realDir = fs.realpathSync(dir);
  } catch (err) {
    if (err.code === 'ENOENT') throw error(404, 'Component directory does not exist.');
    throw err;
  }
  if (!inside(realRoot, realDir) || !fs.statSync(realDir).isDirectory()) {
    throw error(403, 'Target directory resolves outside the allowed root.');
  }
  if (realDir !== path.join(realRoot, path.relative(root, dir))) {
    throw error(403, 'Component directories cannot contain symlinks.');
  }
  const file = path.join(realDir, 'styles.scss');
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch (err) {
    if (err.code === 'ENOENT') throw error(404, 'This component does not have a styles.scss file.');
    throw err;
  }
  if (!stat.isFile() || stat.isSymbolicLink()) throw error(403, 'styles.scss must be a regular file.');
  return file;
}

/** Return Sass partial, import, and index filenames to try for an import. */
function sassCandidates(base, fromImport) {
  const dir = path.dirname(base);
  const name = path.basename(base);
  const extension = path.extname(name);
  const suffixes = extension ? [''] : ['.scss', '.sass', '.css'];
  const candidates = [];
  for (const suffix of suffixes) {
    const stem = extension ? name.slice(0, -extension.length) : name;
    const ext = extension || suffix;
    if (fromImport) {
      candidates.push(path.join(dir, `_${stem}.import${ext}`), path.join(dir, `${stem}.import${ext}`));
    }
    candidates.push(path.join(dir, `_${stem}${ext}`), path.join(dir, `${stem}${ext}`));
  }
  if (!extension) {
    candidates.push(path.join(base, '_index.scss'), path.join(base, 'index.scss'),
      path.join(base, '_index.sass'), path.join(base, 'index.sass'));
  }
  return candidates;
}

/**
 * Compile a SCSS draft with project imports and rewrite local asset URLs for preview.
 * @param {{entry: string, target: string, source: string, loadPaths: string[], srcDir?: string}} options Compile inputs.
 * @returns {Promise<string>} Compiled CSS.
 */
export async function compilePreview({ entry, target, source, loadPaths, srcDir = path.dirname(path.dirname(entry)) }) {
  target = fs.realpathSync(target);
  const toVirtual = (file) => new URL(pathToFileURL(file).href.replace(/^file:/, 'caweb:'));
  const toPath = (url) => fileURLToPath(new URL(url.href.replace(/^caweb:/, 'file:')));
  const importer = {
    canonicalize(url, context) {
      if (/^(?:https?:|data:|sass:)/.test(url)) return null;
      const base = context.containingUrl ? path.dirname(toPath(context.containingUrl)) : path.dirname(entry);
      const aliases = { '@src': srcDir, '@components': path.join(srcDir, 'components'), '@styles': path.join(srcDir, 'styles') };
      const alias = Object.keys(aliases).find((key) => url === key || url.startsWith(`${key}/`));
      const requested = url.startsWith('caweb:') ? toPath(new URL(url))
        : alias ? path.join(aliases[alias], url.slice(alias.length)) : url.replace(/^~/, '');
      const bases = path.isAbsolute(requested)
        ? [requested]
        : [path.resolve(base, requested), ...loadPaths.map((dir) => path.resolve(dir, requested))];
      for (const candidateBase of bases) {
        for (const candidate of sassCandidates(candidateBase, context.fromImport)) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return toVirtual(fs.realpathSync(candidate));
          }
        }
      }
      if (!url.startsWith('.') && !url.startsWith('caweb:')) {
        try {
          return toVirtual(require.resolve(url, { paths: loadPaths }));
        } catch (err) {
          if (err.code !== 'MODULE_NOT_FOUND') throw err;
        }
      }
      return null;
    },
    load(url) {
      const file = toPath(url);
      return {
        contents: file === target ? source : fs.readFileSync(file, 'utf8'),
        syntax: file.endsWith('.sass') ? 'indented' : file.endsWith('.css') ? 'css' : 'scss',
        sourceMapUrl: new URL(url.href.replace(/^caweb:/, 'file:')),
      };
    },
  };
  const options = {
    url: toVirtual(entry),
    importers: [importer],
    quietDeps: true,
    silenceDeprecations: ['global-builtin', 'import', 'color-functions', 'if-function'],
    logger: sass.Logger.silent,
    sourceMap: true,
  };
  const main = fs.readFileSync(entry, 'utf8');
  let result = await sass.compileStringAsync(main, options);
  if (!result.loadedUrls.some((url) => url.protocol === 'caweb:' && toPath(url) === target)) {
    result = await sass.compileStringAsync(`${main}\n@import "${toVirtual(target).href}";\n`, options);
  }
  const css = postcss.parse(result.css);
  const map = new SourceMapConsumer(result.sourceMap);
  css.walkDecls((decl) => {
    decl.value = decl.value.replace(/url\((['"]?)([^'")]+)\1\)/gi, (whole, quote, url) => {
      if (/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(url)) return whole;
      const match = url.match(/^([^?#]+\.(?:woff2?|eot|ttf|otf|svg|bmp|png|jpe?g|gif|webp))([?#].*)?$/i);
      if (!match) return whole;
      const original = map.originalPositionFor({
        line: decl.source.start.line,
        column: decl.source.start.column - 1,
      });
      if (!original.source || !/^(?:caweb|file):/.test(original.source)) {
        throw new Error(`Could not resolve the source of asset ${url}.`);
      }
      const asset = path.resolve(path.dirname(toPath(new URL(original.source))), decodeURIComponent(match[1]));
      const fragment = match[2]?.includes('#') ? match[2].slice(match[2].indexOf('#')) : '';
      return `url(${quote}/__caweb/scss/asset?file=${encodeURIComponent(asset)}${fragment}${quote})`;
    });
  });
  return css.toString();
}

/** Parse a bounded request body as JSON, returning an HTTP error for invalid input. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      raw += chunk;
      if (raw.length > 2_000_000) {
        raw = '';
        tooLarge = true;
      }
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(error(413, 'Request is too large.'));
        return;
      }
      try { resolve(JSON.parse(raw)); } catch { reject(error(400, 'Invalid JSON body.')); }
    });
    req.on('error', reject);
  });
}

/** Send a JSON response without retaining editor data in caches. */
function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

/**
 * Register secure stylesheet read, preview, save, and asset endpoints.
 * @param {object} router Storybook middleware router.
 * @param {object} [options] Consumer paths used by Sass compilation and asset serving.
 */
export function registerScssMiddleware(router, {
  rootDir = process.cwd(),
  roots = [path.resolve('src/components'), path.resolve('src/semantics')],
  entry = path.resolve('src/styles/index.scss'),
  srcDir = path.dirname(path.dirname(entry)),
  scssPreviewRoots = [],
  loadPaths = [path.resolve('src/styles'), path.resolve('node_modules')],
  assetRoots = [path.resolve('src'), path.resolve('node_modules')],
} = {}) {
  router.get('/__caweb/scss/asset', async (req, res) => {
    try {
      const file = req.query?.file;
      if (typeof file !== 'string' || !/\.(?:woff2?|eot|ttf|otf|svg|bmp|png|jpe?g|gif|webp)$/i.test(file)) {
        throw error(400, 'A supported asset file is required.');
      }
      const resolved = fs.realpathSync(file);
      if (!assetRoots.some((root) => inside(fs.realpathSync(root), resolved))) {
        throw error(403, 'Asset is outside the allowed roots.');
      }
      if (!fs.statSync(resolved).isFile()) throw error(404, 'Asset not found.');
      const type = {
        woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
        eot: 'application/vnd.ms-fontobject', svg: 'image/svg+xml', bmp: 'image/bmp',
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
      }[path.extname(resolved).slice(1).toLowerCase()];
      res.statusCode = 200;
      res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.end(fs.readFileSync(resolved));
    } catch (err) {
      send(res, err.status || (err.code === 'ENOENT' ? 404 : 500), { error: err.message });
    }
  });
  router.get('/__caweb/scss', async (req, res) => {
    try {
      const componentDir = req.query?.componentDir;
      const file = resolveTarget(typeof componentDir === 'string' && componentDir.trim()
        ? path.resolve(rootDir, componentDir) : componentDir, roots);
      const source = fs.readFileSync(file, 'utf8');
      send(res, 200, { source, revision: revision(source) });
    } catch (err) {
      send(res, err.status || 500, { error: err.message });
    }
  });
  router.post('/__caweb/scss/preview', async (req, res) => {
    try {
      const body = await readBody(req);
      const target = resolveTarget(typeof body.componentDir === 'string' && body.componentDir.trim()
        ? path.resolve(rootDir, body.componentDir) : body.componentDir, roots);
      if (typeof body.source !== 'string') throw error(400, 'SCSS source is required.');
      let previewEntry = entry;
      if (body.entry !== undefined && body.entry !== null && body.entry !== '') {
        if (typeof body.entry !== 'string' || !body.entry.endsWith('.scss')) {
          throw error(400, 'A valid SCSS preview entry is required.');
        }
        const candidate = path.resolve(rootDir, body.entry);
        const root = scssPreviewRoots.find((directory) => path.dirname(candidate) === directory);
        if (!root) throw error(403, 'SCSS preview entry is outside the configured roots.');
        const realRoot = fs.realpathSync(root);
        const stat = fs.lstatSync(candidate);
        if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync(candidate) !== path.join(realRoot, path.basename(candidate))) {
          throw error(403, 'SCSS preview entry must be a regular file in the configured root.');
        }
        previewEntry = candidate;
      }
      const css = await compilePreview({ entry: previewEntry, target, source: body.source, loadPaths, srcDir });
      send(res, 200, { css, stylesheet: path.relative(rootDir, target).split(path.sep).join('/') });
    } catch (err) {
      send(res, err.status || (err instanceof sass.Exception ? 400 : 500), { error: err.message });
    }
  });
  router.put('/__caweb/scss', async (req, res) => {
    let temporary;
    try {
      const body = await readBody(req);
      const target = resolveTarget(typeof body.componentDir === 'string' && body.componentDir.trim()
        ? path.resolve(rootDir, body.componentDir) : body.componentDir, roots);
      if (typeof body.source !== 'string' || typeof body.revision !== 'string') {
        throw error(400, 'SCSS source and revision are required.');
      }
      if (revision(fs.readFileSync(target, 'utf8')) !== body.revision) {
        throw error(409, 'The stylesheet changed on disk. Reload it before saving.');
      }
      await compilePreview({ entry, target, source: body.source, loadPaths });
      if (revision(fs.readFileSync(target, 'utf8')) !== body.revision) {
        throw error(409, 'The stylesheet changed on disk. Reload it before saving.');
      }
      temporary = path.join(path.dirname(target), `.styles.scss.${randomUUID()}.tmp`);
      fs.writeFileSync(temporary, body.source, { flag: 'wx', mode: fs.statSync(target).mode });
      fs.renameSync(temporary, target);
      temporary = undefined;
      send(res, 200, { ok: true, revision: revision(body.source) });
    } catch (err) {
      send(res, err.status || (err instanceof sass.Exception ? 400 : 500), { error: err.message });
    } finally {
      if (temporary && fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  });
}

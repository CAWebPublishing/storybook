import fs from 'node:fs';
import path from 'node:path';
import Handlebars from 'handlebars';
import * as parse5 from 'parse5';
import { mergeConfig } from 'vite';
import { resolveProjectOptions } from './options.js';
import { mapNestedTemplate } from './utils/nestedHtml.js';
import { encodeNestedKey, normalizeNestedPrefix } from './utils/nestedComponents.js';

/**
 * Expand source-root-relative HTML includes and render optional Handlebars locals.
 *
 * @param {string} source HTML source.
 * @param {string} rootDir Consumer source root.
 * @param {Set<string>} activeFiles Real paths in the current include chain.
 * @param {(file: string) => void} addWatchFile Registers files for rebuilds.
 * @param {string} resourcePath Current HTML file path, used in diagnostics.
 * @returns {string} HTML with all nested includes expanded.
 * @throws {Error} If an include is malformed, missing, circular, or has invalid locals.
 */
function expandHtmlIncludes(source, rootDir, activeFiles, addWatchFile, resourcePath, mapKey = null, rewrite = true) {
  if (mapKey && rewrite) source = mapNestedTemplate(source, mapKey, resourcePath);
  const tree = parse5.parseFragment(source, { sourceCodeLocationInfo: true });
  const includes = [];

  /**
   * Collect outer include ranges; nested includes are handled during recursion.
   *
   * @param {import('parse5').DefaultTreeAdapterMap['node']} node Parsed HTML node.
   * @returns {void}
   */
  function collect(node) {
    if (node.tagName === 'include') {
      const location = node.sourceCodeLocation;
      const selfClosing = /\/\s*>$/.test(source.slice(location.startOffset, location.startTag.endOffset));
      if (!selfClosing && !location.endTag) {
        throw new Error(`Unclosed include in ${resourcePath}`);
      }
      includes.push({
        start: location.startOffset,
        end: selfClosing ? location.startTag.endOffset : location.endOffset,
        node,
      });
      if (!selfClosing) return;
    }
    for (const child of node.childNodes || []) collect(child);
    if (node.content) collect(node.content);
  }

  collect(tree);
  includes.sort((left, right) => left.start - right.start);

  let result = '';
  let previous = 0;
  for (const { node, start, end } of includes) {
    const attributes = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
    if (!attributes.src) throw new Error(`Include requires a src in ${resourcePath}.`);
    const file = path.resolve(rootDir, attributes.src);
    if (!fs.existsSync(file)) {
      // Watch missing includes so creating the file triggers another transform.
      addWatchFile(file);
      throw new Error(`Included file not found: ${file}`);
    }
    const realFile = fs.realpathSync(file);
    if (activeFiles.has(realFile)) throw new Error(`Circular HTML include: ${file}`);
    addWatchFile(file);
    let content = fs.readFileSync(file, 'utf8');
    const location = node.sourceCodeLocation;
    const body = location.endTag
      ? source.slice(location.startTag.endOffset, location.endTag.startOffset).trim()
      : '';
    const locals = attributes.locals || body;
    let childMap = mapKey;
    if (attributes['caweb-prefix']) {
      if (locals) throw new Error(`Nested include cannot also specify locals in ${resourcePath}`);
      let prefix;
      try { prefix = normalizeNestedPrefix(attributes['caweb-prefix']); }
      catch {
        throw new Error(`Invalid nested include prefix in ${resourcePath}`);
      }
      let bindings;
      try { bindings = JSON.parse(attributes['caweb-bindings'] || '{}'); }
      catch (error) { throw new Error(`Invalid nested include bindings in ${resourcePath}: ${error.message}`); }
      if (!bindings || typeof bindings !== 'object' || Array.isArray(bindings) ||
          Object.values(bindings).some((value) => !(typeof value === 'string' && value) &&
            !(value && typeof value === 'object' && !Array.isArray(value) &&
              Object.keys(value).length === 1 && Object.hasOwn(value, 'projectValue')))) {
        throw new Error(`Invalid nested include bindings in ${resourcePath}`);
      }
      childMap = (key) => {
        const parentKey = Object.hasOwn(bindings, key) ? bindings[key] : `${prefix}${encodeNestedKey(key)}`;
        return typeof parentKey === 'string' && mapKey ? mapKey(parentKey) : parentKey;
      };
    }
    if (locals) {
      let data;
      try {
        data = JSON.parse(locals);
      } catch (error) {
        throw new Error(`Invalid include locals for ${file}: ${error.message}`, { cause: error });
      }
      content = Handlebars.compile(content)(data);
    }
    // Track the active recursion path without preventing a file being included twice.
    const nextActive = new Set(activeFiles);
    nextActive.add(realFile);
    result += source.slice(previous, start) +
      expandHtmlIncludes(content, rootDir, nextActive, addWatchFile, file, childMap, !locals);
    previous = end;
  }
  return result + source.slice(previous);
}

/**
 * Create the Vite plugin that exposes HTML includes and Markdown as source modules.
 *
 * @param {string} rootDir Consumer source root used to resolve HTML includes.
 * @returns {import('vite').Plugin} Source module transform plugin.
 */
function createSourceModulePlugin(rootDir) {
  return {
    name: 'caweb-storybook-source-modules',
    enforce: 'pre',
    /**
     * Transform HTML and Markdown imports while leaving raw and other modules untouched.
     *
     * @param {string} source Module source.
     * @param {string} id Vite module identifier, potentially with a query string.
     * @returns {{code: string} | null} Transformed module or null when unhandled.
     */
    transform(source, id) {
      const [filename, query = ''] = id.split('?');
      // Vite virtual modules do not have a filesystem path.
      if (filename.startsWith('\0')) return null;
      if (/(?:^|&)raw(?:&|$)/.test(query)) return null;
      if (/\.html$/i.test(filename)) {
        const expanded = expandHtmlIncludes(
          source,
          rootDir,
          new Set([fs.realpathSync(filename)]),
          (dependency) => this.addWatchFile(dependency),
          filename,
        );
        return `export default ${JSON.stringify(expanded)};`;
      }
      if (/\.md$/i.test(filename)) return `export default ${JSON.stringify(source)};`;
      return null;
    },
  };
}

/**
 * Add CAWeb's Vite plugin, shared aliases, and Sass load paths to Storybook.
 *
 * @param {import('vite').UserConfig} config Existing Storybook Vite configuration.
 * @param {object} [options={}] Consumer project options.
 * @returns {Promise<import('vite').UserConfig>} Merged Vite configuration.
 */
export async function viteFinal(config, options = {}) {
  const paths = resolveProjectOptions(options);
  return mergeConfig(config, {
    plugins: [createSourceModulePlugin(paths.srcDir)],
    resolve: {
      alias: {
        '@src': paths.srcDir,
        '@components': path.join(paths.srcDir, 'components'),
        '@styles': path.join(paths.srcDir, 'styles'),
      },
      extensions: ['.js', '.jsx', '.json'],
    },
    css: {
      preprocessorOptions: {
        scss: { loadPaths: paths.loadPaths },
        sass: { loadPaths: paths.loadPaths },
      },
    },
  });
}

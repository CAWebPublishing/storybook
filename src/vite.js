import fs from 'node:fs';
import path from 'node:path';
import Handlebars from 'handlebars';
import parse5 from 'parse5';
import { mergeConfig } from 'vite';
import { resolveProjectOptions } from './options.js';

function expandHtmlIncludes(source, rootDir, activeFiles, addWatchFile, resourcePath) {
  const tree = parse5.parseFragment(source, { sourceCodeLocationInfo: true });
  const includes = [];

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
    if (locals) {
      let data;
      try {
        data = JSON.parse(locals);
      } catch (error) {
        throw new Error(`Invalid include locals for ${file}: ${error.message}`, { cause: error });
      }
      content = Handlebars.compile(content)(data);
    }
    const nextActive = new Set(activeFiles);
    nextActive.add(realFile);
    result += source.slice(previous, start) +
      expandHtmlIncludes(content, rootDir, nextActive, addWatchFile, file);
    previous = end;
  }
  return result + source.slice(previous);
}

function createSourceModulePlugin(rootDir) {
  return {
    name: 'caweb-storybook-source-modules',
    enforce: 'pre',
    transform(source, id) {
      const [filename, query = ''] = id.split('?');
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

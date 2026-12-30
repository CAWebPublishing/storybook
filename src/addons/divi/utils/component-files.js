import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import scss from 'postcss-scss';
import { richTextChildren } from './rich-text.js';

/** Resolve a component or Sass dependency using supported file extensions. */
function resolveDependency(from, request) {
  const base = path.resolve(path.dirname(from), request);
  const candidates = [base, ...['.js', '.jsx', '.json', '.scss', '.css'].map((extension) => `${base}${extension}`),
    ...['index.js', 'index.jsx', 'index.json', 'index.scss', '_index.scss'].map((name) => path.join(base, name)),
    path.join(path.dirname(base), `_${path.basename(base)}.scss`)];
  return candidates.find((file) => fs.existsSync(file) && fs.statSync(file).isFile());
}

/** Copy a component and its local dependencies into a staged Divi module. */
export function copyComponentFiles(componentDir, outputDir, jsxFile, {
  sharedStylesRoot, sharedStyles = new Map(), richTextKeys = [], componentRoots = [componentDir],
} = {}) {
  const root = fs.realpathSync(componentDir);
  const roots = componentRoots.filter((directory) => fs.existsSync(directory)).map((directory) => fs.realpathSync(directory));
  const stylesRoot = sharedStylesRoot && fs.existsSync(sharedStylesRoot) ? fs.realpathSync(sharedStylesRoot) : null;
  const copied = new Map();
  const destinations = new Map();
  /** Record a shared Sass file and recursively collect its dependencies. */
  const copySharedStyle = (input) => {
    const file = fs.realpathSync(input);
    const relative = path.relative(stylesRoot, file).split(path.sep).join('/');
    if (!relative || relative === '..' || relative.startsWith('../') || path.isAbsolute(relative)) {
      throw new Error(`Shared Sass dependency must stay inside ${stylesRoot}: ${file}`);
    }
    if (sharedStyles.has(relative)) return;
    const content = fs.readFileSync(file);
    sharedStyles.set(relative, content);
    if (['.scss', '.css'].includes(path.extname(file))) {
      copyStyleDependencies(file, content.toString('utf8'), copySharedStyle);
    }
  };
  /** Follow local Sass imports and assets, including shared style dependencies. */
  const copyStyleDependencies = (file, source, copyDependency) => {
    const tree = scss.parse(source);
    tree.walkAtRules(/^(import|use|forward)$/, (rule) => {
      for (const match of rule.params.matchAll(/['"]([^'"]+)['"]/g)) {
        const request = match[1];
        if (/^(?:https?:|data:|\/\/|sass:)/.test(request)) continue;
        const dependency = resolveDependency(file, request);
        if (dependency) copyDependency(dependency);
        else if (request.startsWith('.')) throw new Error(`Missing Sass dependency "${request}" in ${file}`);
        else if (stylesRoot) {
          const shared = resolveDependency(path.join(stylesRoot, 'index.scss'), request);
          if (shared) copySharedStyle(shared);
        }
      }
    });
    for (const match of source.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
      const request = match[1].trim();
      if (/^(?:[a-z]+:|\/|#)/i.test(request) || /[$#]\{?/.test(request)) continue;
      const dependency = resolveDependency(file, decodeURIComponent(request.split(/[?#]/)[0]));
      if (!dependency) throw new Error(`Missing stylesheet asset "${request}" in ${file}`);
      copyDependency(dependency);
    }
  };
  /** Resolve a component dependency's output path and reject reserved targets. */
  const destination = (file) => {
    let relative = path.relative(root, file);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      const index = roots.findIndex((directory) => {
        const candidate = path.relative(directory, file);
        return candidate && candidate !== '..' && !candidate.startsWith(`..${path.sep}`) && !path.isAbsolute(candidate);
      });
      if (index < 0) throw new Error(`Component dependency must stay inside configured roots: ${file}`);
      relative = path.join('__caweb_components', String(index), path.relative(roots[index], file));
    }
    if (['index.js', 'edit.jsx', 'module.json', 'module-default-render-attributes.json', 'conversion-outline.json',
      `${path.basename(outputDir)}.php`].includes(relative) ||
        /^(ModuleTrait|Settings)[\\/]/.test(relative)) {
      throw new Error(`Component dependency conflicts with a generated Divi file: ${relative}`);
    }
    return path.join(outputDir, relative === 'styles.scss' ? 'style.scss' : relative);
  };
  /** Copy one dependency and rewrite its local imports to exported paths. */
  const copy = (input, isComponent = false) => {
    const file = fs.realpathSync(input);
    const target = destination(file);
    if (destinations.has(target) && destinations.get(target) !== file) {
      throw new Error(`Component dependencies collide at ${target}`);
    }
    destinations.set(target, file);
    if (copied.has(file) && (copied.get(file) || !isComponent)) return target;
    copied.set(file, isComponent);
    const extension = path.extname(file);
    let content = fs.readFileSync(file);
    if (['.js', '.jsx', '.mjs'].includes(extension)) {
      const source = content.toString('utf8');
      const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
      const requests = [];
      const jsxNames = new Set();
      let needsReact = false;
      /** Collect import requests and detect whether JSX needs a React binding. */
      const visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'JSXElement' || node.type === 'JSXFragment' ||
            node.type === 'MemberExpression' && node.object.name === 'React') needsReact = true;
        if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier') jsxNames.add(node.name.name);
        if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) && node.source) requests.push(node.source);
        if (node.type === 'ImportExpression') {
          if (node.source.type !== 'StringLiteral') throw new Error(`Dynamic component import requires a literal path: ${file}`);
          requests.push(node.source);
        }
        if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'require') {
          if (node.arguments[0]?.type !== 'StringLiteral') throw new Error(`Component require needs a literal path: ${file}`);
          requests.push(node.arguments[0]);
        }
        for (const value of Object.values(node)) {
          if (Array.isArray(value)) value.forEach(visit);
          else if (value?.type) visit(value);
        }
      };
      visit(ast.program);
      const edits = [];
      const metadataPath = path.join(path.dirname(file), 'attributes.json');
      const componentMetadata = file !== path.join(root, jsxFile) && isComponent && fs.existsSync(metadataPath)
        ? JSON.parse(fs.readFileSync(metadataPath, 'utf8')) : {};
      const fileRichTextKeys = file === path.join(root, jsxFile) ? richTextKeys
        : Object.keys(componentMetadata).filter((key) => componentMetadata[key]?.divi?.type === 'richtext');
      const richChildren = fileRichTextKeys.length
        ? richTextChildren(ast, fileRichTextKeys, path.basename(file)) : new Map();
      if (richChildren.size) {
        if (/\b__cawebRichText\b|\b__cawebPurify\b|\b__cawebParseHtml\b/.test(source)) {
          throw new Error(`Rich-text helper binding conflicts with component source: ${file}`);
        }
        for (const expression of richChildren.values()) {
          edits.push({ start: expression.start, end: expression.end,
            value: `__cawebRichText(${source.slice(expression.start, expression.end)})` });
        }
      }
      for (const request of requests) {
        if (!request.value.startsWith('.')) continue;
        const dependency = resolveDependency(file, request.value);
        if (!dependency) throw new Error(`Missing component dependency "${request.value}" imported by ${file}`);
        const componentImport = ast.program.body.some((statement) =>
          statement.type === 'ImportDeclaration' && statement.source === request &&
          statement.specifiers.some((specifier) => jsxNames.has(specifier.local.name)));
        const output = copy(dependency, componentImport);
        let relative = path.relative(path.dirname(target), output).split(path.sep).join('/');
        if (!relative.startsWith('.')) relative = `./${relative}`;
        edits.push({ start: request.start, end: request.end, value: JSON.stringify(relative) });
      }
      content = edits.sort((left, right) => right.start - left.start)
        .reduce((result, edit) => result.slice(0, edit.start) + edit.value + result.slice(edit.end), source);
      const hasReactBinding = ast.program.body.some((node) =>
        node.type === 'ImportDeclaration' && node.specifiers.some((specifier) => specifier.local.name === 'React') ||
        node.type === 'VariableDeclaration' && node.declarations.some((declaration) => declaration.id.name === 'React'));
      if (needsReact && !hasReactBinding) content = `import React from 'react';\n${content}`;
      if (richChildren.size) {
        content = `import __cawebPurify from 'dompurify';\nimport __cawebParseHtml from 'html-react-parser';\n` +
          `/** Sanitize rich text before converting it to React elements. */\n` +
          `const __cawebRichText = (value) => __cawebParseHtml(__cawebPurify.sanitize(String(value ?? '')));\n${content}`;
      }
    } else if (['.scss', '.css'].includes(extension)) {
      copyStyleDependencies(file, content.toString('utf8'), copy);
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    return target;
  };
  copy(path.join(root, jsxFile), true);
  for (const name of ['module-classnames.js', 'module-styles.jsx', 'module-script-data.jsx']) {
    const override = path.join(root, name);
    if (fs.existsSync(override)) copy(override);
  }
  const stylesheet = path.join(root, 'styles.scss');
  if (fs.existsSync(stylesheet)) copy(stylesheet);
}

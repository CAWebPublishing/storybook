import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';
import { nestedControls, nestedPrefix } from './nestedComponents.js';
import { resolveComponentImport } from './componentImports.js';
import { mapNestedTemplate } from './nestedHtml.js';
import { readProjectAttributes } from './projectAttributes.js';
import { findProjectValue } from './projectValues.js';

/** Check path containment after resolving symbolic links. */
function inside(root, target) {
  const relative = path.relative(root, target);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Check component-root containment even for paths that do not yet exist. */
export function isInsideComponentRoots(target, roots) {
  const resolved = path.resolve(target);
  let ancestor = resolved;
  while (!fs.existsSync(ancestor)) {
    const parent = path.dirname(ancestor);
    if (parent === ancestor) return false;
    ancestor = parent;
  }
  const realTarget = path.resolve(fs.realpathSync(ancestor), path.relative(ancestor, resolved));
  return roots.some((root) => {
    const resolvedRoot = path.resolve(root);
    let existing = resolvedRoot;
    while (!fs.existsSync(existing)) {
      const parent = path.dirname(existing);
      if (parent === existing) return false;
      existing = parent;
    }
    const realRoot = path.resolve(fs.realpathSync(existing), path.relative(existing, resolvedRoot));
    return inside(realRoot, realTarget);
  });
}

/** Reject existing component files whose symlinks leave their component directory. */
export function assertLocalComponentFiles(dir, names) {
  if (!fs.existsSync(dir)) return;
  const root = fs.realpathSync(dir);
  for (const name of names) {
    const file = path.join(dir, name);
    try { fs.lstatSync(file); }
    catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (!inside(root, fs.realpathSync(file))) {
      throw new Error(`Component file escapes its directory: ${file}`);
    }
  }
}

/** Read an object-valued component metadata file. */
function readObject(file, optional = false) {
  if (optional && !fs.existsSync(file)) return {};
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${file} must contain a JSON object.`);
  }
  return value;
}

/** Resolve a component and its files inside the configured component roots. */
export function readNestedComponent(component, { rootDir, srcDir, roots }) {
  if (typeof component !== 'string' || !component.trim()) throw new Error('A component directory is required.');
  const dir = fs.realpathSync(path.resolve(rootDir, component));
  if (!inside(fs.realpathSync(rootDir), dir) ||
      !roots.filter((root) => fs.existsSync(root)).some((root) => inside(fs.realpathSync(root), dir))) {
    throw new Error(`Component is outside configured roots: ${component}`);
  }
  const slug = path.basename(dir);
  const file = (name, optional = false) => {
    const target = path.join(dir, name);
    if (optional && !fs.existsSync(target)) return target;
    if (!fs.existsSync(target)) throw new Error(`Missing component file: ${target}`);
    const real = fs.realpathSync(target);
    if (!inside(dir, real)) throw new Error(`Component file escapes its directory: ${target}`);
    return real;
  };
  const attributesPath = file('attributes.json');
  const defaultsPath = file('default-attributes.json', true);
  const htmlPath = file(`${slug}.html`);
  const jsxPath = file(`${slug}.jsx`);
  const html = fs.readFileSync(htmlPath, 'utf8');
  mapNestedTemplate(html, (key) => key, htmlPath);
  return {
    dir,
    component: path.relative(rootDir, dir).split(path.sep).join('/'),
    attributes: readObject(attributesPath),
    defaults: readObject(defaultsPath, true),
    html,
    htmlPath: path.relative(srcDir, htmlPath).split(path.sep).join('/'),
    jsxPath,
    moduleUrl: `/@fs${pathToFileURL(jsxPath).pathname}`,
  };
}

/** Collect referenced nodes from one component's element tree. */
export function componentNodes(nodes) {
  return nodes.flatMap((node) => [
    ...(node.component ? [node] : []),
    ...componentNodes(Array.isArray(node.children) ? node.children : []),
  ]);
}

/** List candidate components without following directory symlinks. */
export function listNestedComponents({ rootDir, roots }) {
  const components = new Set();
  /** Visit each configured component directory. */
  const visit = (dir) => {
    const slug = path.basename(dir);
    if (['attributes.json', `${slug}.jsx`, `${slug}.html`]
      .every((name) => fs.existsSync(path.join(dir, name)))) {
      components.add(path.relative(rootDir, dir).split(path.sep).join('/'));
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        visit(path.join(dir, entry.name));
      }
    }
  };
  for (const root of roots) if (fs.existsSync(root)) visit(root);
  return [...components].sort();
}

/** Reject cycles among statically imported JSX components, including handwritten children. */
function assertNoJsxCycle(parentDir, childFile, roots) {
  const parentFile = path.join(parentDir, `${path.basename(parentDir)}.jsx`);
  const active = new Set([fs.existsSync(parentFile) ? fs.realpathSync(parentFile) : parentFile]);
  const checked = new Map();
  /** Follow only imports actually used as JSX component tags. */
  const visit = (file, requireDefault = false) => {
    const real = fs.realpathSync(file);
    if (active.has(real)) throw new Error(`Circular JSX component reference: ${real}`);
    if (checked.has(real) && (!requireDefault || checked.get(real))) return;
    active.add(real);
    const ast = parse(fs.readFileSync(real, 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
    if (requireDefault && !ast.program.body.some((statement) => statement.type === 'ExportDefaultDeclaration')) {
      throw new Error(`Referenced JSX component must have a default export: ${real}`);
    }
    const imports = new Map();
    for (const statement of ast.program.body) {
      if (statement.type !== 'ImportDeclaration' || !statement.source.value.startsWith('.')) continue;
      for (const specifier of statement.specifiers) imports.set(specifier.local.name, {
        request: statement.source.value, requireDefault: specifier.type === 'ImportDefaultSpecifier',
      });
    }
    const names = new Set();
    /** Collect imported component names used by JSX or React.createElement. */
    const collect = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'JSXOpeningElement' && node.name.type === 'JSXIdentifier') names.add(node.name.name);
      if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' &&
          node.callee.object.name === 'React' && node.callee.property.name === 'createElement' &&
          node.arguments[0]?.type === 'Identifier') names.add(node.arguments[0].name);
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(collect);
        else if (value?.type) collect(value);
      }
    };
    collect(ast.program);
    for (const name of names) {
      if (imports.has(name)) {
        const dependency = imports.get(name);
        visit(resolveComponentImport(real, dependency.request, roots), dependency.requireDefault);
      }
    }
    active.delete(real);
    checked.set(real, requireDefault || checked.get(real) || false);
  };
  visit(childFile, true);
}

/** Resolve recursive references, validating cycles and namespaced control collisions. */
export function resolveNestedReferences(parentDir, elements, options, parentAttributes = {}, parentDefaults = {}) {
  const root = fs.existsSync(parentDir) ? fs.realpathSync(parentDir) : path.resolve(parentDir);
  const project = readProjectAttributes(options.rootDir);
  const active = new Set([root]);
  /** Resolve one component's nested metadata without mutating its own definitions. */
  const visit = (dir, nodes, originalAttrs, originalDefaults) => {
    const attributes = { ...originalAttrs };
    const defaults = { ...originalDefaults };
    const references = [];
    const legacyKeys = {};
    const ids = new Set();
    for (const node of componentNodes(nodes)) {
      nestedPrefix(node.id);
      if (ids.has(node.id)) throw new Error(`Duplicate nested component id: ${node.id}`);
      ids.add(node.id);
      const child = readNestedComponent(node.component, options);
      if (active.has(child.dir)) throw new Error(`Circular nested component reference: ${node.component}`);
      assertNoJsxCycle(dir, child.jsxPath, options.roots);
      const childElementsPath = path.join(child.dir, 'elements.json');
      let childElements = [];
      if (fs.existsSync(childElementsPath)) {
        if (!inside(child.dir, fs.realpathSync(childElementsPath))) {
          throw new Error(`Component file escapes its directory: ${childElementsPath}`);
        }
        childElements = JSON.parse(fs.readFileSync(childElementsPath, 'utf8'));
        if (!Array.isArray(childElements)) throw new Error(`${childElementsPath} must contain an array.`);
      }
      active.add(child.dir);
      const nested = visit(child.dir, childElements, child.attributes, child.defaults);
      active.delete(child.dir);
      for (const [key, parentKey] of Object.entries(node.bindings || {})) {
        if (!Object.hasOwn(nested.attributes, key) || key === 'attrs') {
          throw new Error(`Unknown child attribute "${key}" in ${node.component}.`);
        }
        if (parentKey && typeof parentKey === 'object' && parentKey.source === 'project') {
          if (typeof parentKey.attr !== 'string' || !parentKey.attr.startsWith('project.') ||
              !findProjectValue(project, parentKey.attr).found) {
            throw new Error(`Unknown project attribute "${parentKey.attr}" in ${dir}.`);
          }
        } else if (typeof parentKey !== 'string' || !Object.hasOwn(originalAttrs, parentKey) || parentKey === 'attrs') {
          throw new Error(`Unknown parent attribute "${parentKey}" in ${dir}.`);
        }
      }
      const controls = nestedControls(node, nested.attributes, nested.defaults, nested.legacyKeys);
      for (const [key, value] of Object.entries(controls.attributes)) {
        if (Object.hasOwn(attributes, key) || Object.hasOwn(defaults, key)) {
          throw new Error(`Nested control conflicts with an existing attribute or default "${key}".`);
        }
        Object.defineProperty(attributes, key, { value, enumerable: true, configurable: true, writable: true });
      }
      for (const [key, value] of Object.entries(controls.defaults)) {
        Object.defineProperty(defaults, key, { value, enumerable: true, configurable: true, writable: true });
      }
      Object.assign(legacyKeys, controls.legacyKeys);
      references.push({ id: node.id, ...child, bindings: node.bindings || {}, attributes: nested.attributes, defaults: nested.defaults });
    }
    return { attributes, defaults, references, legacyKeys };
  };
  return visit(root, elements, parentAttributes, parentDefaults);
}

/** Find builder-managed component trees that directly reference a shared component. */
export function findNestedConsumers(componentDir, { rootDir, roots }) {
  const target = fs.existsSync(componentDir) ? fs.realpathSync(componentDir) : path.resolve(componentDir);
  const consumers = [];
  /** Traverse component roots without following directory symlinks. */
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') visit(path.join(dir, entry.name));
      else if (entry.name === 'elements.json' && (entry.isFile() || entry.isSymbolicLink())) {
        assertLocalComponentFiles(dir, ['elements.json']);
        const file = path.join(dir, entry.name);
        const nodes = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!Array.isArray(nodes)) throw new Error(`${file} must contain an array.`);
        if (componentNodes(nodes).some((node) => {
          const candidate = path.resolve(rootDir, node.component);
          return fs.existsSync(candidate) && fs.realpathSync(candidate) === target;
        })) consumers.push(path.relative(rootDir, dir).split(path.sep).join('/'));
      }
    }
  };
  for (const root of roots) if (fs.existsSync(root)) visit(root);
  return [...new Set(consumers)];
}

// .storybook/utils/elementsApi.js
import fs from 'node:fs';
import path from 'node:path';
import { resolveProjectOptions } from '../options.js';
import { collectClassnameExpressions, evaluateClassnames } from './classnameRules.js';
import { EMPTY_STYLE_REF_EXPRESSION, INTERPOLATION_RE, SINGLE_INTERPOLATION_RE, bindingExpression, interpolatedTextExpression, projectAttribute, resolveStyleObject, styleObjectExpression } from './interpolation.js';
import { readProjectAttributes } from './projectAttributes.js';
import { isProjectCondition, matchesVisibility, visibilityExpression } from './conditions.js';
import { boundTagExpression, getMetadataBindingKey, resolveTagName, validateHtmlAttrName, validateNode } from '../addons/element-builder/enforcement.js';
import { flattenTree, previewHtml } from '../addons/element-builder/treeModel.js';
import { withInnerText } from './elementContent.js';
import { nestedHtmlBindings, nestedPrefix, nestedProjectValues } from './nestedComponents.js';
import { itemField, repeatItems, repeatProjectItems } from './itemBindings.js';
import { assertLocalComponentFiles, isInsideComponentRoots, listNestedComponents, readNestedComponent, resolveNestedReferences } from './nestedComponentFiles.js';
import { applyFileChanges } from './attributesApi.js';

export { validateNode };

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const BOOLEAN_HTML_ATTRS = new Set([
  'checked',
  'disabled',
  'hidden',
  'multiple',
  'muted',
  'open',
  'readonly',
  'required',
  'selected',
]);

const REACT_ATTR_MAP = {
  for: 'htmlFor',
  tabindex: 'tabIndex',
  readonly: 'readOnly',
  maxlength: 'maxLength',
  minlength: 'minLength',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  autocomplete: 'autoComplete',
  autofocus: 'autoFocus',
  contenteditable: 'contentEditable',
  crossorigin: 'crossOrigin',
  datetime: 'dateTime',
  enctype: 'encType',
  formaction: 'formAction',
  inputmode: 'inputMode',
  novalidate: 'noValidate',
  spellcheck: 'spellCheck',
  srcdoc: 'srcDoc',
  srcset: 'srcSet',
  usemap: 'useMap',
};

/** Check whether a target directory is inside a configured component root. */
function isInsideAllowedRoot(targetDir, roots) {
  return isInsideComponentRoots(targetDir, roots);
}

/** Send a JSON response without allowing caches to retain editor state. */
function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

/** Parse a request body as JSON. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

/** Read a JSON file, treating a missing file as empty metadata. */
function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/** Return metadata keys without the special root `attrs` entry. */
function getAttributeKeys(attributes = {}) {
  if (!attributes || typeof attributes !== 'object' || Array.isArray(attributes)) {
    return [];
  }
  return Object.keys(attributes).filter((key) => key !== 'attrs');
}

/** Convert a component directory slug into a JSX component name. */
function toPascalCase(slug = '') {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/** Escape text content for safe inclusion in generated HTML. */
function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Escape text and quotes for safe inclusion in a quoted HTML attribute. */
function escapeAttr(value = '') {
  return escapeHtml(value).replace(/"/g, '&quot;');
}

/** Map an HTML attribute name to its React DOM property spelling. */
function toReactAttrName(name) {
  const lower = name.trim().toLowerCase();
  return REACT_ATTR_MAP[lower] || name.trim();
}

/** Serialize a style object as a CSS declaration list. */
function formatStyleObject(styleObj) {
  return Object.entries(styleObj)
    .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
    .map(([prop, val]) => {
      const kebab = prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      return `${kebab}: ${String(val).trim()}`;
    })
    .join('; ');
}

/** Format one custom attribute for generated HTML, handling boolean attributes. */
function formatHtmlAttrPart(rawName, rawVal, project, defaults) {
  const name = rawName.trim();
  const lower = name.toLowerCase();
  if (!name || validateHtmlAttrName(name)) return null;
  if (rawVal && typeof rawVal === 'object') {
    if (!matchesVisibility(rawVal, defaults, project)) return null;
    rawVal = rawVal.value;
  }

  if (BOOLEAN_HTML_ATTRS.has(lower)) {
    const single = typeof rawVal === 'string' && rawVal.trim().match(SINGLE_INTERPOLATION_RE);
    if (single && single[1].startsWith('project.')) rawVal = Boolean(projectAttribute(single[1], project));
    const normalized = String(rawVal ?? '').trim().toLowerCase();
    if (rawVal === false || normalized === 'false') return null;
    if (rawVal === true || normalized === '' || normalized === 'true') {
      return name;
    }
  }

  return `${name}="${escapeAttr(String(rawVal ?? ''))}"`;
}

/** Format one custom attribute as JSX source with value interpolation. */
function formatJsxHtmlAttr(rawName, rawVal, project) {
  const name = rawName.trim();
  const lower = name.toLowerCase();
  if (!name || validateHtmlAttrName(name)) return null;
  const jsxName = toReactAttrName(name);
  if (rawVal && typeof rawVal === 'object') {
    const formatted = formatJsxHtmlAttr(name, rawVal.value, project);
    if (!formatted) return null;
    const value = formatted.slice(formatted.indexOf('=') + 1);
    const expression = value.startsWith('{') ? value.slice(1, -1) : value;
    return `${jsxName}={${visibilityExpression(rawVal, project)} ? ${expression} : undefined}`;
  }

  if (BOOLEAN_HTML_ATTRS.has(lower)) {
    if (rawVal === true) return `${jsxName}={true}`;
    if (rawVal === false) return `${jsxName}={false}`;
    const trimmed = String(rawVal ?? '').trim();
    const singleMatch = trimmed.match(SINGLE_INTERPOLATION_RE);
    if (singleMatch) {
      return `${jsxName}={Boolean(${bindingExpression(singleMatch[1], project)})}`;
    }
    if (trimmed === '' || trimmed.toLowerCase() === 'true') {
      return `${jsxName}={true}`;
    }
    if (trimmed.toLowerCase() === 'false') {
      return `${jsxName}={false}`;
    }
  }

  const strVal = String(rawVal ?? '');
  const singleMatch = strVal.trim().match(SINGLE_INTERPOLATION_RE);
  if (singleMatch) {
    return `${jsxName}={${bindingExpression(singleMatch[1], project)}}`;
  }
  if (INTERPOLATION_RE.test(strVal)) {
    INTERPOLATION_RE.lastIndex = 0;
    return `${jsxName}={${interpolatedTextExpression(strVal, project)}}`;
  }
  return `${jsxName}=${JSON.stringify(strVal)}`;
}

/** Render one element node and its descendants as formatted HTML. */
export function renderNodeToHtml(node, depth = 0, attributes = {}, project = {}, references = [], defaults = {}) {
  const indent = '  '.repeat(depth);
  if (node.visibility && isProjectCondition(node.visibility) && !matchesVisibility(node.visibility, defaults, project)) return '';
  if (node.repeat) {
    const { repeat, ...template } = node;
    const items = node.repeatSource === 'project' ? repeatProjectItems(project, repeat) : repeatItems(defaults, repeat);
    return items.map((item) =>
      previewHtml([template], { ...defaults, item }, depth, attributes, false, project, references)
        .replace(/\{/g, '&#123;').replace(/\}/g, '&#125;'))
      .filter(Boolean).join('\n');
  }
  if (node.component) {
    const ref = references.find((item) => item.id === node.id);
    if (!ref) throw new Error(`Missing nested component reference: ${node.component}`);
    let bindings = escapeAttr(JSON.stringify(nestedHtmlBindings(node.bindings, project)));
    if (Object.values(node.bindings || {}).some((binding) => typeof binding === 'object')) {
      bindings = bindings.replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
    }
    return `${indent}<include src="${escapeAttr(ref.htmlPath)}" caweb-prefix="${escapeAttr(nestedPrefix(node.id))}" caweb-bindings="${bindings}"></include>`;
  }
  const tag = node.tagBindSource === 'project'
    ? resolveTagName(node.tag, projectAttribute(node.tagBind, project)) : node.tag.trim().toLowerCase();
  const attrs = node.attrs || {};
  const inheritedAttrs = attributes[getMetadataBindingKey(node)]?.attrs || {};
  const attrParts = [];

  const projectClasses = (classnames, attributeKey, defaultSource) =>
    (Array.isArray(classnames) ? classnames : []).flatMap((rule) =>
      typeof rule === 'object' && rule && (rule.source === 'project' || (!rule.attr && defaultSource === 'project'))
        ? evaluateClassnames([rule], defaults, attributeKey, { project, defaultSource }) : []);
  const classList = [attrs.classnames, inheritedAttrs.classnames].flatMap((classnames) =>
    Array.isArray(classnames) ? classnames.filter((c) => typeof c === 'string' && c.trim())
      : typeof classnames === 'string' && classnames.trim() ? [classnames.trim()] : []);
  const projectClassList = [
    ...projectClasses(attrs.classnames, node.classBind || node.bind, node.classBind ? node.classBindSource : node.bindSource),
    ...projectClasses(inheritedAttrs.classnames, getMetadataBindingKey(node)),
    ...(depth === 0 ? projectClasses(attributes.attrs?.classnames) : []),
  ];

  if (classList.length > 0 || projectClassList.length > 0) {
    const classes = [
      ...classList.map(escapeAttr),
      ...projectClassList.map((value) => escapeAttr(value).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;')),
    ];
    attrParts.push(`class="${classes.join(' ')}"`);
  }
  const resolvedId = inheritedAttrs.id || attrs.id;
  if (typeof resolvedId === 'string' && resolvedId.trim()) {
    attrParts.push(`id="${escapeAttr(resolvedId.trim())}"`);
  }
  const mergedStyle = { ...(inheritedAttrs.style || {}), ...(attrs.style || {}) };
  if (Object.keys(mergedStyle).length > 0) {
    const inlineStyle = formatStyleObject(resolveStyleObject(mergedStyle, undefined, project));
    if (inlineStyle) {
      attrParts.push(`style="${escapeAttr(inlineStyle)}"`);
    }
  }
  if (node.htmlAttrs && typeof node.htmlAttrs === 'object') {
    for (const [attrName, attrVal] of Object.entries(node.htmlAttrs)) {
      const formatted = formatHtmlAttrPart(attrName, attrVal, project, defaults);
      if (formatted) attrParts.push(formatted);
    }
  }
  const openTag = attrParts.length > 0 ? `<${tag} ${attrParts.join(' ')}>` : `<${tag}>`;

  if (VOID_TAGS.has(tag)) {
    return `${indent}${openTag}`;
  }

  const children = Array.isArray(node.children) ? node.children : [];
  const fallbackText = typeof node.text === 'string' ? node.text : '';
  const projectText = node.bindSource === 'project' ? String(projectAttribute(node.bind, project)) : '';
  const text = projectText || fallbackText;
  const safeText = projectText
    ? escapeHtml(text).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;') : escapeHtml(text);

  if (children.length === 0) {
    return `${indent}${openTag}${safeText}</${tag}>`;
  }

  const lines = [`${indent}${openTag}`];
  lines.push(...withInnerText(node, children.map((child) => renderNodeToHtml(child, depth + 1, attributes, project, references, defaults)),
    text.trim() ? `${indent}  ${safeText}` : undefined).filter(Boolean));
  lines.push(`${indent}</${tag}>`);
  return lines.join('\n');
}

/** Embed project values in HTML without interpreting their contents as template tokens. */
export function embedProjectHtml(html, project = {}) {
  return html.replace(INTERPOLATION_RE, (token, key) => key.startsWith('project.')
    ? escapeAttr(projectAttribute(key, project)).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;')
    : token);
}

/** Render one element node and its descendants as JSX source. */
function renderNodeToJsx(
  node,
  attributes = {},
  depth = 2,
  isRoot = false,
  tagBindings = [],
  project = {},
  references = []
) {
  const indent = '  '.repeat(depth);
  if (node.repeat) {
    const { repeat, ...template } = node;
    const repeatValues = node.repeatSource === 'project'
      ? `{ [${JSON.stringify(repeat)}]: JSON.parse(${JSON.stringify(JSON.stringify(repeatProjectItems(project, repeat)))}) }` : 'values';
    return `${indent}{__cawebRepeatItems(${repeatValues}, ${JSON.stringify(repeat)}).map((item, index) => (\n` +
      `${indent}  <__CawebRepeatFragment key={index}>\n` +
      `${indent}    {((values) => <>\n${renderNodeToJsx(template, attributes, depth + 3, isRoot, tagBindings, project, references)}\n` +
      `${indent}    </>)({ ...values, item })}\n${indent}  </__CawebRepeatFragment>\n${indent}))}`;
  }
  if (node.visibility) {
    const { visibility, ...unconditionalNode } = node;
    return `${indent}{${visibilityExpression(visibility, project)} && (\n${renderNodeToJsx(unconditionalNode, attributes, depth + 1, isRoot, tagBindings, project, references)}\n${indent})}`;
  }
  if (node.component) {
    const index = references.findIndex((ref) => ref.id === node.id);
    if (index < 0) throw new Error(`Missing nested component reference: ${node.component}`);
    const projectValues = nestedProjectValues(node.bindings, project);
    const snapshot = Object.keys(projectValues).length ? `, JSON.parse(${JSON.stringify(JSON.stringify(projectValues))})` : '';
    const bindings = JSON.stringify(node.bindings || {});
    const bindingExpression = snapshot ? `JSON.parse(${JSON.stringify(bindings)})` : bindings;
    return `${indent}<__CawebNested${index} {...__cawebNestedProps(values, ${JSON.stringify(node.id)}, ${bindingExpression}${snapshot})} />`;
  }
  const fallbackTag = node.tag.trim().toLowerCase();
  const tagBindKey =
    typeof node.tagBind === 'string' && node.tagBind.trim()
      ? node.tagBind.trim()
      : '';
  let jsxTag = fallbackTag;

  if (tagBindKey && !VOID_TAGS.has(fallbackTag)) {
    jsxTag = `Tag${tagBindings.length}`;
    tagBindings.push(
      `const ${jsxTag} = ${boundTagExpression(fallbackTag, tagBindKey, node.tagBindSource, project)};`
    );
  }

  const attrs = node.attrs || {};
  const bindKey = typeof node.bind === 'string' && node.bind.trim() ? node.bind.trim() : '';
  const binding = node.bindSource === 'project'
    ? JSON.stringify(String(projectAttribute(bindKey, project))) : `values.${bindKey}`;
  const metadataKey = getMetadataBindingKey(node);
  const boundDef = metadataKey && attributes[metadataKey] ? attributes[metadataKey] : null;
  const rootAttrs = isRoot && attributes.attrs && typeof attributes.attrs === 'object'
    ? attributes.attrs
    : null;

  const classExprs = [
    ...collectClassnameExpressions(rootAttrs?.classnames, null, { project }),
    ...collectClassnameExpressions(attrs.classnames, node.classBind?.trim() || bindKey || null, {
      project, defaultSource: node.classBind?.trim() ? node.classBindSource : node.bindSource,
    }),
    ...collectClassnameExpressions(boundDef?.attrs?.classnames, metadataKey || null, { project }),
  ];

  if (isRoot) {
    classExprs.push('values.className');
  }

  const jsxProps = [];
  if (classExprs.length > 0) {
    jsxProps.push(`className={[${classExprs.join(', ')}].filter(Boolean).join(' ')}`);
  }

  const resolvedId = boundDef?.attrs?.id || attrs.id || rootAttrs?.id || '';
  if (resolvedId) {
    const idExpression = typeof resolvedId === 'string' ? interpolatedTextExpression(resolvedId, project) : null;
    jsxProps.push(`id={${idExpression ?? JSON.stringify(resolvedId)}}`);
  }

  const mergedStyle = {
    ...(rootAttrs?.style || {}),
    ...(boundDef?.attrs?.style || {}),
    ...(attrs.style || {}),
  };
  if (Object.keys(mergedStyle).length > 0) {
    const style = styleObjectExpression(mergedStyle, project);
    if (style !== '{}') jsxProps.push(`style={${style}}`, `ref={${EMPTY_STYLE_REF_EXPRESSION}}`);
  }

  if (node.htmlAttrs && typeof node.htmlAttrs === 'object') {
    for (const [attrName, attrVal] of Object.entries(node.htmlAttrs)) {
      const formatted = formatJsxHtmlAttr(attrName, attrVal, project);
      if (formatted) jsxProps.push(formatted);
    }
  }

  const openTag = jsxProps.length > 0 ? `<${jsxTag} ${jsxProps.join(' ')}>` : `<${jsxTag}>`;

  if (VOID_TAGS.has(fallbackTag)) {
    return `${indent}${openTag.slice(0, -1)} />`;
  }

  const children = Array.isArray(node.children) ? node.children : [];
  const text = typeof node.text === 'string' ? node.text : '';
  const textExpression = interpolatedTextExpression(text, project);
  const boundContent = itemField(bindKey)
    ? `__cawebItemContent(values, ${JSON.stringify(bindKey)}, ${textExpression ?? JSON.stringify(text)})`
    : text ? `${binding} || ${textExpression ?? JSON.stringify(text)}` : `${binding} ?? ''`;

  if (children.length === 0) {
    if (bindKey) {
      return `${indent}${openTag}{${boundContent}}</${jsxTag}>`;
    }
    return `${indent}${openTag}${textExpression ? `{${textExpression}}` : escapeHtml(text)}</${jsxTag}>`;
  }

  const lines = [`${indent}${openTag}`];
  let content;
  if (bindKey) {
    content = `${indent}  {${boundContent}}`;
  } else if (text.trim()) {
    content = `${indent}  ${textExpression ? `{${textExpression}}` : escapeHtml(text)}`;
  }
  lines.push(...withInnerText(node, children.map((child) =>
    renderNodeToJsx(child, attributes, depth + 1, false, tagBindings, project, references)), content));
  lines.push(`${indent}</${jsxTag}>`);
  return lines.join('\n');
}

/** Generate a React component source file from element and attribute metadata. */
export function renderElementsToJsx(slug, elements, attributes = {}, project = {}, references = []) {
  const componentName = toPascalCase(slug) || 'Component';
  const tagBindings = [];
  const body =
    elements.length === 1 && !elements[0].visibility && !elements[0].repeat
      ? renderNodeToJsx(elements[0], attributes, 2, true, tagBindings, project, references)
      : [
          '    <>',
          ...elements.map((el, idx) =>
            renderNodeToJsx(el, attributes, 3, idx === 0, tagBindings, project, references)
          ),
          '    </>',
        ].join('\n');

  const tagDecls =
    tagBindings.length > 0
      ? `${tagBindings.map((line) => `  ${line}`).join('\n')}\n`
      : '';

  const nestedImports = references.map((ref, index) =>
    `import __CawebNested${index} from ${JSON.stringify(ref.jsxImport)};`).join('\n');
  const repeatImports = flattenTree(elements).some(({ node }) => node.repeat)
    ? `import { Fragment as __CawebRepeatFragment } from 'react';\nimport { repeatItems as __cawebRepeatItems, itemValue as __cawebItemValue, itemContent as __cawebItemContent } from '@caweb/storybook/utils/itemBindings.js';\n`
    : '';
  return `import defaultAttributes from './default-attributes.json';
import './styles.scss';
${repeatImports}${references.length ? `import { nestedProps as __cawebNestedProps } from '@caweb/storybook/utils/nestedComponents.js';\n${nestedImports}\n` : ''}
export default function ${componentName}(props) {
  const values = { ...defaultAttributes, ...props };
${tagDecls}
  return (
${body}
  );
}
`;
}

/** Create the default single-root element tree for a component directory. */
function getDefaultElements(dir) {
  const slug = path.basename(dir);
  return [
    {
      id: 'el-root',
      tag: 'div',
      tagBind: '',
      attrs: { classnames: [slug] },
      htmlAttrs: {},
      text: '',
      bind: '',
      children: [],
    },
  ];
}

/**
 * Register the element tree read and save endpoints for the Storybook builder.
 * @param {object} app Storybook middleware router.
 * @param {object} [options={}] Consumer project options.
 */
export function registerElementsMiddleware(app, options = {}) {
  const paths = resolveProjectOptions(options);
  const { rootDir, roots } = paths;
  /** Resolve references and imports for one component's current tree. */
  const resolveTree = (dir, elements, attributes) => {
    const defaults = readJsonSafe(path.join(dir, 'default-attributes.json'));
    const result = resolveNestedReferences(dir, elements, paths, attributes, defaults);
    result.references = result.references.map((ref) => {
      const request = path.relative(dir, ref.jsxPath).split(path.sep).join('/');
      return { ...ref, jsxImport: request.startsWith('.') ? request : `./${request}` };
    });
    return result;
  };
  app.get('/__caweb/nested-components', (_req, res) => {
    try {
      sendJson(res, 200, { components: listNestedComponents(paths) });
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
  });
  app.get('/__caweb/nested-component', (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const component = readNestedComponent(url.searchParams.get('componentDir') || '', paths);
      const file = path.join(component.dir, 'elements.json');
      const elements = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
      const nested = resolveTree(component.dir, elements, component.attributes);
      sendJson(res, 200, { ...component, attributes: nested.attributes, defaults: nested.defaults });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
  });
  app.post('/__caweb/nested-resolve', async (req, res) => {
    try {
      const { componentDir, elements } = await readBody(req);
      if (!componentDir || !Array.isArray(elements)) throw new Error('componentDir and an elements array are required.');
      const dir = path.resolve(rootDir, componentDir);
      if (!isInsideAllowedRoot(dir, roots)) throw new Error('Target directory must be under a configured component root.');
      assertLocalComponentFiles(dir, ['attributes.json', 'default-attributes.json']);
      const attributes = readJsonSafe(path.join(dir, 'attributes.json'));
      const projectAttributes = readProjectAttributes(rootDir);
      for (const [index, node] of elements.entries()) {
        const error = validateNode(node, `elements[${index}]`, attributes, undefined, false, projectAttributes);
        if (error) throw new Error(error);
      }
      sendJson(res, 200, resolveTree(dir, elements, attributes));
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
  });
  app.get('/__caweb/elements', (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const componentDir = url.searchParams.get('componentDir') || '';
      if (!componentDir) {
        sendJson(res, 400, { error: 'componentDir query parameter is required.' });
        return;
      }

      const dir = path.resolve(rootDir, componentDir);
      if (!isInsideAllowedRoot(dir, roots)) {
        sendJson(res, 403, {
          error: 'Target directory must be under a configured component root.',
        });
        return;
      }

      const slug = path.basename(dir);
      assertLocalComponentFiles(dir, ['elements.json', 'attributes.json', 'default-attributes.json', `${slug}.html`, `${slug}.jsx`]);
      const elementsPath = path.join(dir, 'elements.json');
      const htmlPath = path.join(dir, `${slug}.html`);
      const jsxPath = path.join(dir, `${slug}.jsx`);
      const attributes = readJsonSafe(path.join(dir, 'attributes.json'));
      const projectAttributes = readProjectAttributes(rootDir);
      const attributeKeys = getAttributeKeys(attributes);
      const elements = fs.existsSync(elementsPath)
        ? JSON.parse(fs.readFileSync(elementsPath, 'utf8'))
        : getDefaultElements(dir);
      const nested = resolveTree(dir, elements, attributes);
      const html = fs.existsSync(htmlPath)
        ? fs.readFileSync(htmlPath, 'utf8')
        : embedProjectHtml(`${elements.map((el) => renderNodeToHtml(el, 0, attributes, projectAttributes, nested.references, nested.defaults)).join('\n')}\n`, projectAttributes);
      const jsx = fs.existsSync(jsxPath)
        ? fs.readFileSync(jsxPath, 'utf8')
        : renderElementsToJsx(slug, elements, attributes, projectAttributes, nested.references);

      sendJson(res, 200, {
        elements, html, jsx, attributeKeys, attributes: attributes || {}, projectAttributes, nested,
        requiresOverwriteConfirmation: !fs.existsSync(elementsPath) && (fs.existsSync(htmlPath) || fs.existsSync(jsxPath)),
      });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });

  app.post('/__caweb/elements', async (req, res) => {
    try {
      const { componentDir, elements, confirmOverwrite } = await readBody(req);
      if (!componentDir || !Array.isArray(elements) || elements.length === 0) {
        sendJson(res, 400, {
          error: 'componentDir and a non-empty elements array are required.',
        });
        return;
      }

      const dir = path.resolve(rootDir, componentDir);
      if (!isInsideAllowedRoot(dir, roots)) {
        sendJson(res, 403, {
          error: 'Target directory must be under a configured component root.',
        });
        return;
      }

      const slug = path.basename(dir);
      assertLocalComponentFiles(dir, ['elements.json', 'attributes.json', 'default-attributes.json', `${slug}.html`, `${slug}.jsx`]);
      const attributes = readJsonSafe(path.join(dir, 'attributes.json'));
      const projectAttributes = readProjectAttributes(rootDir);
      const attributeKeys = getAttributeKeys(attributes);
      for (let i = 0; i < elements.length; i += 1) {
        const err = validateNode(elements[i], `elements[${i}]`, attributes, undefined, false, projectAttributes);
        if (err) {
          sendJson(res, 400, { error: err });
          return;
        }
      }

      const elementsPath = path.join(dir, 'elements.json');
      const htmlPath = path.join(dir, `${slug}.html`);
      const jsxPath = path.join(dir, `${slug}.jsx`);
      if (!fs.existsSync(elementsPath) && (fs.existsSync(htmlPath) || fs.existsSync(jsxPath)) && confirmOverwrite !== true) {
        sendJson(res, 409, { error: 'Existing HTML or JSX is not managed by Element Builder; confirm before overwriting it.' });
        return;
      }
      const original = Object.fromEntries([elementsPath, htmlPath, jsxPath].map((file) =>
        [file, fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null]));
      const nested = resolveTree(dir, elements, attributes);
      const html = embedProjectHtml(`${elements.map((el) => renderNodeToHtml(el, 0, attributes, projectAttributes, nested.references, nested.defaults)).join('\n')}\n`, projectAttributes);
      const jsx = renderElementsToJsx(slug, elements, attributes, projectAttributes, nested.references);
      fs.mkdirSync(dir, { recursive: true });
      applyFileChanges([
        { path: elementsPath, content: `${JSON.stringify(elements, null, 2)}\n` },
        { path: htmlPath, content: html },
        { path: jsxPath, content: jsx },
      ].map((change) => ({
        ...change, original: original[change.path],
      })));

      sendJson(res, 200, { ok: true, elements, html, jsx, attributeKeys, projectAttributes, nested });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });
}

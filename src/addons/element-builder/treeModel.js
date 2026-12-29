// .storybook/addons/element-builder/treeModel.js
import { collectClassnameExpressions, conditionExpression, evaluateClassnames, matchesCondition } from '../../utils/classnameRules.js';
import { EMPTY_STYLE_REF_EXPRESSION, INTERPOLATION_RE, interpolateWithArgs, interpolatedTextExpression, reactStyleObject, styleObjectExpression } from '../../utils/interpolation.js';
import { boundTagExpression, getMetadataBindingKey, resolveTagName, validateHtmlAttrName } from './enforcement.js';
import { hasInnerText, innerTextPosition, withInnerText } from '../../utils/elementContent.js';

export { interpolateWithArgs, interpolatedTextExpression } from '../../utils/interpolation.js';
export { RESERVED_HTML_ATTRS, resolveTagName, validateHtmlAttrName, previewableElements } from './enforcement.js';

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

const SINGLE_INTERPOLATION_RE = /^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/;

/** Return which conditional operator is configured on a class rule. */
export function getClassRuleOperator(rule) {
  const hasWhen = Object.hasOwn(rule, 'when');
  const hasNotWhen = Object.hasOwn(rule, 'notWhen');
  return hasWhen && hasNotWhen ? 'both' : hasWhen ? 'when' : hasNotWhen ? 'notWhen' : '';
}

/** Switch a class rule's comparison operator while preserving its current value. */
export function setClassRuleOperator(rule, operator) {
  const { when, notWhen, ...rest } = rule;
  return {
    ...rest,
    [operator]: operator === 'when' ? (when ?? notWhen ?? '') : (notWhen ?? when ?? ''),
  };
}

/** Create a client-side identifier for a newly added element node. */
export function makeNodeId() {
  return `el-${Math.random().toString(36).slice(2, 9)}`;
}

/** Create an empty element node with the builder's default fields. */
export function createNode(tag = 'div') {
  return {
    id: makeNodeId(),
    tag,
    tagBind: '',
    metadataBind: '',
    attrs: {
      classnames: [],
      id: '',
      style: {},
    },
    htmlAttrs: {},
    text: '',
    bind: '',
    children: [],
  };
}

/** Flatten a tree into rows carrying depth, parent, and sibling metadata. */
export function flattenTree(nodes, depth = 0, parentId = null, out = []) {
  nodes.forEach((node, index) => {
    out.push({
      node,
      depth,
      parentId,
      index,
      siblingCount: nodes.length,
    });
    if (Array.isArray(node.children) && node.children.length > 0) {
      flattenTree(node.children, depth + 1, node.id, out);
    }
  });
  return out;
}

/** Include inner-text markers in the displayed tree without treating them as elements. */
export function flattenDisplayTree(nodes, depth = 0) {
  return nodes.flatMap((node) => [
    { node, depth },
    ...withInnerText(node,
      (node.children || []).map((child) => flattenDisplayTree([child], depth + 1)),
      hasInnerText(node) ? [{ node, depth: depth + 1, isText: true }] : undefined).flat(),
  ]);
}

/** Find a node by id anywhere in an element tree. */
export function findNode(nodes, targetId) {
  for (const node of nodes) {
    if (node.id === targetId) return node;
    if (Array.isArray(node.children)) {
      const found = findNode(node.children, targetId);
      if (found) return found;
    }
  }
  return null;
}

/** Return a tree with the matching node replaced by the updater result. */
export function updateNode(nodes, targetId, updater) {
  return nodes.map((node) => {
    if (node.id === targetId) {
      return updater(node);
    }
    if (Array.isArray(node.children) && node.children.length > 0) {
      return {
        ...node,
        children: updateNode(node.children, targetId, updater),
      };
    }
    return node;
  });
}

/** Append a node at the root or as a child of the given parent. */
export function appendChildNode(nodes, parentId, child) {
  if (!parentId) {
    return [...nodes, child];
  }
  return updateNode(nodes, parentId, (node) => ({
    ...node,
    children: [...(node.children || []), child],
  }));
}

/** Keep inner text anchored when children are inserted, removed, or promoted. */
function withMovedChildren(parent, children, offset) {
  if (!hasInnerText(parent) && parent.textPosition === undefined) return { ...parent, children };
  const previous = parent.children || [];
  const position = innerTextPosition(parent);
  const remaining = new Set(children.map((child) => child.id));
  const existing = new Set(previous.map((child) => child.id));
  let nextPosition = previous.slice(0, position).filter((child) => remaining.has(child.id)).length;
  children.forEach((child, index) => {
    if (!existing.has(child.id) && (index < nextPosition || index === nextPosition && offset > 0)) {
      nextPosition += 1;
    }
  });
  return withTextPosition({ ...parent, children }, nextPosition);
}

/** Omit the default leading-text position from saved metadata. */
function withTextPosition(node, position) {
  const { textPosition, ...rest } = node;
  return position ? { ...rest, textPosition: position } : rest;
}

/** Remove a node and its descendants from the tree. */
export function removeNode(nodes, targetId) {
  return nodes
    .filter((node) => node.id !== targetId)
    .map((node) => withMovedChildren(node, Array.isArray(node.children)
        ? removeNode(node.children, targetId)
        : [], 0));
}

/** Restore a deleted subtree at its former sibling position when possible. */
export function restoreNode(nodes, deletion) {
  const { node, parentId, index, beforeId, afterId } = deletion;
  const ids = flattenTree([node]).map((row) => row.node.id);
  if (ids.some((id) => findNode(nodes, id))) {
    throw new Error('An element from the deleted subtree already exists.');
  }
  if (parentId && !findNode(nodes, parentId)) {
    throw new Error('The deleted element’s parent no longer exists.');
  }
  const insert = (siblings) => {
    const next = [...siblings];
    const after = next.findIndex((sibling) => sibling.id === afterId);
    const before = next.findIndex((sibling) => sibling.id === beforeId);
    // Neighbor ids preserve the original position even if other siblings moved during deletion.
    const position = after !== -1 ? after : before !== -1 ? before + 1 : Math.min(index, next.length);
    next.splice(position, 0, node);
    return next;
  };
  return parentId
    ? updateNode(nodes, parentId, (parent) => withMovedChildren(parent, insert(parent.children || []), deletion.beforeText ? 1 : -1))
    : insert(nodes);
}

/** Move through siblings and their subtrees, promoting children at parent boundaries. */
export function moveSibling(nodes, targetId, offset) {
  const idx = nodes.findIndex((node) => node.id === targetId);
  if (idx !== -1) {
    const nextIdx = idx + offset;
    if (nextIdx < 0 || nextIdx >= nodes.length) {
      return nodes;
    }
    const copy = [...nodes];
    const [moved] = copy.splice(idx, 1);
    const neighbor = nodes[nextIdx];
    if (!VOID_TAGS.has(neighbor.tag)) {
      const children = [...(neighbor.children || [])];
      children.splice(offset < 0 ? children.length : 0, 0, moved);
      copy[copy.findIndex((node) => node.id === neighbor.id)] = withMovedChildren(neighbor, children, offset);
      return copy;
    }
    copy.splice(nextIdx, 0, moved);
    return copy;
  }
  for (const [parentIndex, parent] of nodes.entries()) {
    const children = parent.children || [];
    const childIndex = children.findIndex((child) => child.id === targetId);
    if (childIndex !== -1 && hasInnerText(parent)) {
      const position = innerTextPosition(parent);
      if ((offset < 0 && childIndex === position) || (offset > 0 && childIndex === position - 1)) {
        const next = [...nodes];
        next[parentIndex] = withTextPosition(parent, position - offset);
        return next;
      }
    }
    if (childIndex !== -1 && (childIndex + offset < 0 || childIndex + offset >= children.length)) {
      const nextChildren = [...children];
      const [moved] = nextChildren.splice(childIndex, 1);
      const next = [...nodes];
      next[parentIndex] = withMovedChildren(parent, nextChildren, offset);
      // Cross only one parent boundary per click, retaining the moved node's descendants.
      next.splice(parentIndex + (offset < 0 ? 0 : 1), 0, moved);
      return next;
    }
    const nextChildren = moveSibling(children, targetId, offset);
    if (nextChildren !== children) {
      const next = [...nodes];
      next[parentIndex] = withMovedChildren(parent, nextChildren, offset);
      return next;
    }
  }
  return nodes;
}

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

/** Convert a hyphenated component slug into a JSX component name. */
function toPascalCase(slug = '') {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/** Map HTML attribute spellings to their React DOM property names. */
function toReactAttrName(name) {
  const lower = name.trim().toLowerCase();
  return REACT_ATTR_MAP[lower] || name.trim();
}

/** Resolve custom HTML attributes and interpolate their values from Storybook args. */
export function resolveLiveHtmlAttrs(htmlAttrs = {}, args = {}) {
  const props = {};
  for (const [rawName, rawVal] of Object.entries(htmlAttrs)) {
    const name = rawName.trim();
    if (!name || validateHtmlAttrName(name)) continue;
    const lower = name.toLowerCase();
    const stringValue = String(rawVal ?? '');
    const singleMatch = stringValue.trim().match(SINGLE_INTERPOLATION_RE);
    let value = typeof rawVal === 'string' ? interpolateWithArgs(rawVal, args) : rawVal ?? '';
    if (BOOLEAN_HTML_ATTRS.has(lower)) {
      if (singleMatch) value = Boolean(args[singleMatch[1]]);
      else if (typeof value !== 'boolean') {
        const normalized = String(value).trim().toLowerCase();
        if (normalized === '' || normalized === 'true') value = true;
        else if (normalized === 'false') value = false;
      }
    }
    props[toReactAttrName(name)] = value;
  }
  return props;
}

/** Format one custom attribute for an HTML preview, including interpolated values. */
function formatPreviewHtmlAttr(rawName, rawVal, args = {}) {
  const name = rawName.trim();
  const lower = name.toLowerCase();
  if (!name || validateHtmlAttrName(name)) return null;

  const interpolated =
    typeof rawVal === 'string' ? interpolateWithArgs(rawVal, args) : rawVal;

  if (BOOLEAN_HTML_ATTRS.has(lower)) {
    const normalized = String(interpolated ?? '').trim().toLowerCase();
    if (interpolated === false || normalized === 'false') return null;
    if (interpolated === true || normalized === '' || normalized === 'true') {
      return name;
    }
  }

  return `${name}="${String(interpolated ?? '')}"`;
}

/** Format one custom attribute as JSX source with React-compatible naming. */
function formatPreviewJsxHtmlAttr(rawName, rawVal) {
  const name = rawName.trim();
  const lower = name.toLowerCase();
  if (!name || validateHtmlAttrName(name)) return null;
  const jsxName = toReactAttrName(name);

  if (BOOLEAN_HTML_ATTRS.has(lower)) {
    if (rawVal === true) return `${jsxName}={true}`;
    if (rawVal === false) return `${jsxName}={false}`;
    const trimmed = String(rawVal ?? '').trim();
    const singleMatch = trimmed.match(SINGLE_INTERPOLATION_RE);
    if (singleMatch) {
      return `${jsxName}={Boolean(values.${singleMatch[1]})}`;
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
    return `${jsxName}={values.${singleMatch[1]} ?? ''}`;
  }
  if (INTERPOLATION_RE.test(strVal)) {
    INTERPOLATION_RE.lastIndex = 0;
    const escaped = strVal
      .replace(/\\/g, '\\\\')
      .replace(/`/g, '\\`')
      .replace(/\$\{/g, '\\${')
      .replace(INTERPOLATION_RE, (_, key) => `\${values.${key} ?? ''}`);
    return `${jsxName}={\`${escaped}\`}`;
  }
  return `${jsxName}=${JSON.stringify(strVal)}`;
}

/** Resolve a node's static text and optional content binding against Storybook args. */
export function resolvePreviewText(node, args = {}) {
  const staticText = interpolateWithArgs(typeof node.text === 'string' ? node.text : '', args);
  const bindKey = typeof node.bind === 'string' ? node.bind.trim() : '';
  if (!bindKey || !args || typeof args !== 'object') {
    return staticText;
  }
  const argVal = args[bindKey];
  const argText =
    typeof argVal === 'string' || typeof argVal === 'number'
      ? String(argVal)
      : '';
  return argText || staticText;
}

/** Render an element tree as HTML using current values and attribute metadata. */
export function previewHtml(nodes, args = {}, depth = 0, attributes = {}, isRoot = true) {
  const safeArgs = typeof args === 'number' ? {} : args || {};
  const safeDepth = typeof args === 'number' ? args : depth;

  return nodes
    .map((node, index) => {
      if (node.visibility && !matchesCondition(node.visibility, safeArgs)) return '';
      const indent = '  '.repeat(safeDepth);
      const tagBindKey = typeof node.tagBind === 'string' ? node.tagBind.trim() : '';
      const resolvedTag = resolveTagName(
        node.tag,
        tagBindKey ? safeArgs[tagBindKey] : undefined
      );
      const attrs = node.attrs || {};
      const parts = [];
      const bindKey = typeof node.bind === 'string' ? node.bind.trim() : '';
      const metadataKey = getMetadataBindingKey(node);
      const inheritedAttrs = attributes[metadataKey]?.attrs || {};
      const root = isRoot && index === 0;
      const classes = [
        ...evaluateClassnames(root ? attributes.attrs?.classnames : null, safeArgs),
        ...evaluateClassnames(attrs.classnames, safeArgs, node.classBind?.trim() || bindKey || null),
        ...evaluateClassnames(inheritedAttrs.classnames, safeArgs, metadataKey || null),
      ];
      if (root) {
        if (safeArgs.className) classes.push(safeArgs.className);
      }
      if (classes.length > 0) {
        const classValue = classes.join(' ')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
        parts.push(`class="${classValue}"`);
      }
      const rawId = inheritedAttrs.id || attrs.id || (root ? attributes.attrs?.id : '') || '';
      const resolvedId = interpolateWithArgs(rawId, safeArgs);
      if (resolvedId) {
        const escapedId = resolvedId.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        parts.push(`id="${escapedId}"`);
      }
      const mergedStyle = reactStyleObject({
        ...(root ? attributes.attrs?.style : {}),
        ...(inheritedAttrs.style || {}), ...(attrs.style || {}),
      }, safeArgs);
      if (Object.keys(mergedStyle).length > 0) {
        const inline = Object.entries(mergedStyle)
          .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${v}`)
          .join('; ');
        if (inline) parts.push(`style="${inline.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}"`);
      }
      if (node.htmlAttrs && typeof node.htmlAttrs === 'object') {
        for (const [attrName, attrVal] of Object.entries(node.htmlAttrs)) {
          const formatted = formatPreviewHtmlAttr(attrName, attrVal, safeArgs);
          if (formatted) parts.push(formatted);
        }
      }
      const open = parts.length > 0 ? `<${resolvedTag} ${parts.join(' ')}>` : `<${resolvedTag}>`;
      if (VOID_TAGS.has(resolvedTag)) return `${indent}${open}`;

      const resolvedText = resolvePreviewText(node, safeArgs);
      const children = Array.isArray(node.children) ? node.children : [];
      if (children.length === 0) {
        return `${indent}${open}${resolvedText}</${resolvedTag}>`;
      }
      const lines = [`${indent}${open}`];
      lines.push(...withInnerText(node,
        children.map((child) => previewHtml([child], safeArgs, safeDepth + 1, attributes, false)),
        resolvedText.trim() ? `${indent}  ${resolvedText}` : undefined).filter(Boolean));
      lines.push(`${indent}</${resolvedTag}>`);
      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n');
}

/** Render one element node as JSX source, recursively including its children. */
function previewNodeJsx(
  node,
  attributes = {},
  depth = 2,
  isRoot = false,
  tagBindings = []
) {
  const indent = '  '.repeat(depth);
  if (node.visibility) {
    // A JSX expression must enclose the entire subtree, not just its opening tag.
    const { visibility, ...unconditionalNode } = node;
    return `${indent}{${conditionExpression(visibility)} && (\n${previewNodeJsx(unconditionalNode, attributes, depth + 1, isRoot, tagBindings)}\n${indent})}`;
  }
  const fallbackTag = (node.tag || 'div').trim().toLowerCase();
  const tagBindKey =
    typeof node.tagBind === 'string' && node.tagBind.trim()
      ? node.tagBind.trim()
      : '';
  let jsxTag = fallbackTag;

  if (tagBindKey && !VOID_TAGS.has(fallbackTag)) {
    jsxTag = `Tag${tagBindings.length}`;
    tagBindings.push(
      `const ${jsxTag} = ${boundTagExpression(fallbackTag, tagBindKey)};`
    );
  }

  const attrs = node.attrs || {};
  const bindKey = typeof node.bind === 'string' && node.bind.trim() ? node.bind.trim() : '';
  const metadataKey = getMetadataBindingKey(node);
  const boundDef = metadataKey && attributes[metadataKey] ? attributes[metadataKey] : null;
  const rootAttrs = isRoot && attributes.attrs && typeof attributes.attrs === 'object'
    ? attributes.attrs
    : null;

  const classExprs = [
    ...collectClassnameExpressions(rootAttrs?.classnames, null),
    ...collectClassnameExpressions(attrs.classnames, node.classBind?.trim() || bindKey || null),
    ...collectClassnameExpressions(boundDef?.attrs?.classnames, metadataKey || null),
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
    const idExpression = typeof resolvedId === 'string' ? interpolatedTextExpression(resolvedId) : null;
    jsxProps.push(`id={${idExpression ?? JSON.stringify(resolvedId)}}`);
  }

  const mergedStyle = {
    ...(rootAttrs?.style || {}),
    ...(boundDef?.attrs?.style || {}),
    ...(attrs.style || {}),
  };
  if (Object.keys(mergedStyle).length > 0) {
    const style = styleObjectExpression(mergedStyle);
    if (style !== '{}') jsxProps.push(`style={${style}}`, `ref={${EMPTY_STYLE_REF_EXPRESSION}}`);
  }

  if (node.htmlAttrs && typeof node.htmlAttrs === 'object') {
    for (const [attrName, attrVal] of Object.entries(node.htmlAttrs)) {
      const formatted = formatPreviewJsxHtmlAttr(attrName, attrVal);
      if (formatted) jsxProps.push(formatted);
    }
  }

  const openTag = jsxProps.length > 0 ? `<${jsxTag} ${jsxProps.join(' ')}>` : `<${jsxTag}>`;
  if (VOID_TAGS.has(fallbackTag)) return `${indent}${openTag.slice(0, -1)} />`;

  const children = Array.isArray(node.children) ? node.children : [];
  const text = typeof node.text === 'string' ? node.text : '';
  const textExpression = interpolatedTextExpression(text);

  if (children.length === 0) {
    if (bindKey) {
      const content = text
        ? `{values.${bindKey} || ${textExpression ?? JSON.stringify(text)}}`
        : `{values.${bindKey} ?? ''}`;
      return `${indent}${openTag}${content}</${jsxTag}>`;
    }
    return `${indent}${openTag}${textExpression ? `{${textExpression}}` : text}</${jsxTag}>`;
  }

  const lines = [`${indent}${openTag}`];
  let content;
  if (bindKey) {
    content = `${indent}  ${text ? `{values.${bindKey} || ${textExpression ?? JSON.stringify(text)}}` : `{values.${bindKey} ?? ''}`}`;
  } else if (text.trim()) {
    content = `${indent}  ${textExpression ? `{${textExpression}}` : text}`;
  }
  lines.push(...withInnerText(node, children.map((child) =>
    previewNodeJsx(child, attributes, depth + 1, false, tagBindings)), content));
  lines.push(`${indent}</${jsxTag}>`);
  return lines.join('\n');
}

/** Generate a component's JSX source from its current element tree and args. */
export function previewJsx(slug, nodes, attributes = {}, args = {}) {
  const componentName = toPascalCase(slug) || 'Component';
  const tagBindings = [];
  const body =
    nodes.length === 1 && !nodes[0].visibility
      ? previewNodeJsx(nodes[0], attributes, 2, true, tagBindings)
      : [
          '    <>',
          ...nodes.map((el, idx) =>
            previewNodeJsx(el, attributes, 3, idx === 0, tagBindings)
          ),
          '    </>',
        ].join('\n');

  const tagDecls =
    tagBindings.length > 0
      ? `${tagBindings.map((line) => `  ${line}`).join('\n')}\n`
      : '';

  const boundKeys = new Set(
    flattenTree(nodes)
      .flatMap((row) => {
        const htmlAttrKeys = Object.values(row.node.htmlAttrs || {}).flatMap((v) =>
          typeof v === 'string'
            ? [...v.matchAll(INTERPOLATION_RE)].map((m) => m[1])
            : []
        );
        const textKeys = typeof row.node.text === 'string'
          ? [...row.node.text.matchAll(INTERPOLATION_RE)].map((m) => m[1])
          : [];
        const classnames = row.node.attrs?.classnames;
        const classKeys = (Array.isArray(classnames) ? classnames : [classnames]).flatMap((rule) =>
          typeof rule === 'string' ? [...rule.matchAll(INTERPOLATION_RE)].map((m) => m[1]) : []
        );
        return [row.node.bind?.trim(), row.node.tagBind?.trim(), row.node.visibility?.attr, ...htmlAttrKeys, ...textKeys, ...classKeys];
      })
      .filter(Boolean)
  );
  const liveEntries = Object.entries(args || {}).filter(
    ([k, v]) => boundKeys.has(k) && v !== undefined
  );
  const liveComment =
    liveEntries.length > 0
      ? `  // Live Controls args: ${JSON.stringify(Object.fromEntries(liveEntries))}\n`
      : '';

  return `import defaultAttributes from './default-attributes.json';
import './styles.scss';

export default function ${componentName}(props) {
  const values = { ...defaultAttributes, ...props };
${tagDecls}${liveComment}
  return (
${body}
  );
}
`;
}

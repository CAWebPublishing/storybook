import {
  validateClassnames,
  validateElementClassnames,
  validateVisibilityRule,
} from '../../utils/classnameRules.js';
import { projectAttribute, validateStyle } from '../../utils/interpolation.js';
import { nestedPrefix } from '../../utils/nestedComponents.js';
import { itemField, repeatItems, repeatProjectItems } from '../../utils/itemBindings.js';
import { conditionRules } from '../../utils/conditions.js';
import { findProjectValue, projectValueEntries } from '../../utils/projectValues.js';

export { validateClassnames, validateElementClassnames, validateVisibilityRule };

export const RESERVED_HTML_ATTRS = new Set([
  'class', 'classname', 'id', 'style', 'data-bind', 'data-tag-bind',
]);
const VALID_TAG_RE = /^[a-z][a-z0-9-]*$/;
const VALID_ATTR_NAME_RE = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/;
const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'meta', 'param', 'source', 'track', 'wbr',
]);
const CONTENT_CONTROLS = new Map([
  ['text', 'string'], ['color', 'string'], ['select', 'string'], ['radio', 'string'],
  ['inline-radio', 'string'], ['number', 'number'], ['range', 'number'],
]);
const NON_CONTENT_CONTROLS = new Set([
  'file', 'object', 'boolean', 'check', 'inline-check', 'multi-select',
]);

/** Validate a custom HTML attribute name and reject reserved builder-owned names. */
export function validateHtmlAttrName(rawName) {
  const name = String(rawName || '').trim();
  if (!name) return null;
  if (!VALID_ATTR_NAME_RE.test(name)) {
    return `"${name}" is not a valid HTML attribute name.`;
  }
  if (RESERVED_HTML_ATTRS.has(name.toLowerCase())) {
    return `"${name}" is reserved; use its dedicated field above.`;
  }
  return null;
}

/** Validate a literal or conditional custom HTML attribute value. */
export function validateHtmlAttrValue(value, keys, project = {}) {
  if (value === null || value === undefined || ['string', 'number', 'boolean'].includes(typeof value)) return null;
  if (typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some((key) => !['attr', 'source', 'when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any', 'value'].includes(key))) {
    return 'must be a literal or conditional attribute rule.';
  }
  const { value: output, ...condition } = value;
  const error = validateVisibilityRule(condition, keys, project);
  if (error) return error.replace(/^Unknown visibility attribute /, 'references unknown attribute ')
    .replace(/^visibility/, 'attribute condition');
  if (!['string', 'number', 'boolean'].includes(typeof output) ||
      (typeof output === 'number' && !Number.isFinite(output))) {
    return 'requires a string, finite number, or boolean value.';
  }
  return null;
}

/** Check whether a dynamic tag is a valid, non-void HTML element name. */
function isBoundTag(value) {
  if (typeof value !== 'string') return false;
  const tag = value.trim().toLowerCase();
  return VALID_TAG_RE.test(tag) && !VOID_TAGS.has(tag);
}

/** Resolve a dynamic tag value, falling back when it is invalid. */
export function resolveTagName(fallbackTag, dynamicValue) {
  const fallback = String(fallbackTag || 'div').trim().toLowerCase();
  return isBoundTag(dynamicValue) ? dynamicValue.trim().toLowerCase() : fallback;
}

/** Generate the runtime expression used to resolve a bound HTML tag safely. */
export function boundTagExpression(fallbackTag, key, source, project = {}) {
  if (source === 'project') return JSON.stringify(resolveTagName(fallbackTag, projectAttribute(key, project)));
  const value = `values[${JSON.stringify(key)}]`;
  const tag = `${value}.trim().toLowerCase()`;
  return `typeof ${value} === 'string' && /${VALID_TAG_RE.source}/.test(${tag}) && !${JSON.stringify([...VOID_TAGS])}.includes(${tag}) ? ${tag} : ${JSON.stringify(fallbackTag)}`;
}

/** Normalize attribute metadata or a key list into a list of valid keys. */
function attributeKeys(attributes) {
  if (attributes === undefined) return undefined;
  return Array.isArray(attributes) ? attributes : Object.keys(attributes).filter((key) => key !== 'attrs');
}

/** Choose the explicit metadata binding, falling back to the content binding. */
export function getMetadataBindingKey(node) {
  const explicit = typeof node?.metadataBind === 'string' ? node.metadataBind.trim() : '';
  return explicit || (node?.bindSource !== 'project' && typeof node?.bind === 'string' ? node.bind.trim() : '');
}

/** Validate content, tag, class, and metadata bindings against attributes and args. */
export function validateBindings(node, attributes, args, inRepeat = false, project = {}) {
  const keys = attributeKeys(attributes);
  for (const field of ['bind', 'tagBind', 'classBind', 'metadataBind']) {
    const rawKey = node[field];
    const source = node[`${field}Source`];
    if (source !== undefined && (source !== 'project' || !['bind', 'tagBind', 'classBind'].includes(field))) {
      return `Invalid ${field} source.`;
    }
    if (source === 'project') {
      const result = findProjectValue(project, rawKey);
      if (!result.found) {
        return `Unknown ${field} project attribute "${rawKey || ''}".`;
      }
      const value = result.value;
      if (field === 'classBind') continue;
      if (value != null && value !== '' && (field === 'tagBind' ? !isBoundTag(value) :
        !['string', 'number'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value)))) {
        return `${field} project attribute "${rawKey}" has an incompatible value.`;
      }
      continue;
    }
    if (rawKey === undefined || rawKey === '') continue;
    if (typeof rawKey !== 'string') return `${field} must be a string.`;
    const key = rawKey.trim();
    if (!key) continue;
    if (key.startsWith('item.')) {
      if (!inRepeat || !itemField(key)) return `${field} references an invalid repeat item field "${key}".`;
      if (field === 'tagBind' || field === 'metadataBind') {
        return `${field} does not support repeat item fields.`;
      }
      continue;
    }
    if (keys && !keys.includes(key)) return `Unknown ${field} attribute "${key}".`;
    if (field === 'classBind' || field === 'metadataBind') continue;

    if (attributes && !Array.isArray(attributes)) {
      const definition = attributes[key] || {};
      const control = typeof definition.control === 'string' ? definition.control : definition.control?.type;
      const type = typeof definition.type === 'string' ? definition.type : definition.type?.name;
      const valueType = type || CONTENT_CONTROLS.get(control);
      if (NON_CONTENT_CONTROLS.has(control) ||
          !(field === 'tagBind' ? valueType === 'string' : ['string', 'number'].includes(valueType))) {
        return field === 'tagBind'
          ? `tagBind attribute "${key}" must produce strings containing valid non-void HTML tags.`
          : `bind attribute "${key}" must produce string or number content, not files, objects, arrays, or booleans.`;
      }
      const options = definition.options ?? definition.control?.options;
      if (Array.isArray(options)) {
        for (const option of options) {
          const value = option && typeof option === 'object' ? option.value : option;
          if (field === 'tagBind' ? !isBoundTag(value) :
            !['string', 'number'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) {
            return `${field} attribute "${key}" has an incompatible option value.`;
          }
        }
      }
    }
    const value = args?.[key];
    if (value === undefined || value === null || value === '') continue;
    if (field === 'tagBind' ? !isBoundTag(value) :
      !['string', 'number'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) {
      return `${field} attribute "${key}" has an incompatible current value.`;
    }
  }
  return null;
}

/** Validate an element node and its descendants, returning the first error. */
export function validateNode(node, nodePath = 'root', attributes, args, inRepeat = false, project = {}) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return `${nodePath} must be an object.`;
  }
  if (typeof node.tag !== 'string' || !VALID_TAG_RE.test(node.tag.trim())) {
    return `${nodePath}.tag must be a lowercase HTML tag name.`;
  }
  const keys = attributeKeys(attributes);
  if (node.repeatSource !== undefined && node.repeatSource !== 'project') return `${nodePath}.repeatSource is invalid.`;
  if (node.repeatSource === 'project' && !node.repeat) return `${nodePath}.repeat must identify a project array.`;
  if (node.repeat !== undefined && node.repeat !== '') {
    if (inRepeat) return `${nodePath}.repeat does not support nested repeats.`;
    if (typeof node.repeat !== 'string' || !node.repeat.trim()) {
      return `${nodePath}.repeat must identify an array attribute.`;
    }
    if (node.repeatSource !== 'project') {
      if (keys && !keys.includes(node.repeat)) return `${nodePath}.repeat references unknown attribute "${node.repeat}".`;
      const type = attributes?.[node.repeat]?.type;
      if (attributes && !Array.isArray(attributes) && type !== 'array' && type?.name !== 'array') {
        return `${nodePath}.repeat attribute "${node.repeat}" must have type array.`;
      }
    }
    try {
      if (node.repeatSource === 'project') repeatProjectItems(project, node.repeat);
      else repeatItems(args, node.repeat);
    } catch (error) { return `${nodePath}.${error.message}`; }
    inRepeat = true;
  }
  const localItemKeys = [
    node.bind, node.tagBind, node.classBind, node.metadataBind,
    ...[node.visibility, ...(Array.isArray(node.attrs?.classnames) ? node.attrs.classnames : []),
      ...Object.values(node.attrs?.style || {}), ...Object.values(node.htmlAttrs || {})]
      .flatMap((rule) => [rule?.attr, ...conditionRules(rule).map((condition) => condition.attr)]),
  ].filter((key) => typeof key === 'string' && key.startsWith('item.'));
  const rawNode = JSON.stringify({ ...node, children: [] });
  const itemTokens = [...rawNode.matchAll(/\{\{\s*(item\.[^{}\s]+)\s*\}\}/g)].map((match) => match[1]);
  for (const key of [...localItemKeys, ...itemTokens]) {
    if (!inRepeat || !itemField(key)) return `${nodePath} references an invalid repeat item field "${key}".`;
  }
  const scopedKeys = keys && [...keys, ...localItemKeys];
  const visibilityError = validateVisibilityRule(node.visibility, scopedKeys, project);
  if (visibilityError) return `${nodePath}.${visibilityError}`;
  if (node.component !== undefined) {
    if (inRepeat) return `${nodePath}: referenced components inside repeats are not supported.`;
    if (typeof node.component !== 'string' || !node.component.trim()) {
      return `${nodePath}.component must be a non-empty component directory.`;
    }
    try { nestedPrefix(node.id); } catch (error) { return `${nodePath}.id: ${error.message}`; }
    if (node.children !== undefined && (!Array.isArray(node.children) || node.children.length)) {
      return `${nodePath}.children must be empty for a referenced component.`;
    }
    if (node.bindings !== undefined) {
      if (!node.bindings || typeof node.bindings !== 'object' || Array.isArray(node.bindings)) {
        return `${nodePath}.bindings must be an object.`;
      }
      for (const [childKey, parentKey] of Object.entries(node.bindings)) {
        if (parentKey && typeof parentKey === 'object' && !Array.isArray(parentKey)) {
          if (!childKey || parentKey.source !== 'project' || typeof parentKey.attr !== 'string' ||
              !parentKey.attr.startsWith('project.') || Object.keys(parentKey).some((key) => !['source', 'attr'].includes(key))) {
            return `${nodePath}.bindings contains an invalid project binding.`;
          }
          if (!findProjectValue(project, parentKey.attr).found) {
            return `${nodePath}.bindings references unknown project attribute "${parentKey.attr}".`;
          }
          continue;
        }
        if (!childKey || typeof parentKey !== 'string' || !parentKey.trim()) {
          return `${nodePath}.bindings must map child attributes to parent or project attributes.`;
        }
        if (keys && !keys.includes(parentKey)) return `${nodePath}.bindings references unknown parent attribute "${parentKey}".`;
      }
    }
    return null;
  }
  if (node.attrs !== undefined) {
    if (!node.attrs || typeof node.attrs !== 'object' || Array.isArray(node.attrs)) {
      return `${nodePath}.attrs must be an object.`;
    }
    if (node.attrs.classnames !== undefined) {
      const error = validateElementClassnames(node.attrs.classnames, node.classBind, node.bind, scopedKeys, project, node.bindSource, node.classBindSource);
      if (error) return `${nodePath}.attrs.classnames ${error}`;
    }
    if (node.attrs.id !== undefined && typeof node.attrs.id !== 'string') {
      return `${nodePath}.attrs.id must be a string.`;
    }
    if (node.attrs.style !== undefined) {
      const error = validateStyle(node.attrs.style, scopedKeys, project);
      if (error) return `${nodePath}.${error}`;
    }
  }
  const bindingError = validateBindings(node, attributes, args, inRepeat, project);
  if (bindingError) return `${nodePath}.${bindingError}`;
  if (node.htmlAttrs !== undefined) {
    if (!node.htmlAttrs || typeof node.htmlAttrs !== 'object' || Array.isArray(node.htmlAttrs)) {
      return `${nodePath}.htmlAttrs must be an object.`;
    }
    for (const [rawName, rawVal] of Object.entries(node.htmlAttrs)) {
      if (!rawName.trim()) continue;
      const error = validateHtmlAttrName(rawName);
      if (error) return `${nodePath}.htmlAttrs ${error}`;
      const valueError = validateHtmlAttrValue(rawVal, scopedKeys, project);
      if (valueError) return `${nodePath}.htmlAttrs["${rawName}"] ${valueError}`;
    }
  }
  if (node.children !== undefined) {
    if (!Array.isArray(node.children)) return `${nodePath}.children must be an array.`;
    for (const [index, child] of node.children.entries()) {
      const error = validateNode(child, `${nodePath}.children[${index}]`, attributes, args, inRepeat, project);
      if (error) return error;
    }
  }
  if (node.textPosition !== undefined &&
      (!Number.isInteger(node.textPosition) || node.textPosition < 0 ||
       node.textPosition > (node.children?.length ?? 0))) {
    return `${nodePath}.textPosition must be an integer between 0 and the number of children.`;
  }
  return null;
}

/** Validate nodes before save and normalize their custom HTML attribute names. */
export function sanitizeNodesForSave(nodes = [], attributes, args, project = {}) {
  const errors = [];
  const cleaned = nodes.map((node, index) => {
    const error = validateNode(node, `elements[${index}]`, attributes, args, false, project);
    if (error) errors.push(error);
    return error ? node : normalizeHtmlAttrs(node);
  });
  return { nodes: cleaned, errors };
}

/** Trim custom HTML attribute names recursively before persistence. */
function normalizeHtmlAttrs(node) {
  return {
    ...node,
    htmlAttrs: Object.fromEntries(Object.entries(node.htmlAttrs || {})
      .filter(([name]) => name.trim()).map(([name, value]) => [name.trim(), value])),
    children: (node.children || []).map(normalizeHtmlAttrs),
  };
}

/** Remove invalid bindings and rules from a copy of the tree used for previews. */
export function previewableElements(nodes, attributes, args, inRepeat = false, project = {}) {
  return nodes.map((node) => {
    const scoped = inRepeat || Boolean(node.repeat);
    const keys = attributeKeys(attributes);
    const localKeys = [
      node.bind, node.classBind,
      ...[node.visibility, ...(Array.isArray(node.attrs?.classnames) ? node.attrs.classnames : []),
        ...Object.values(node.attrs?.style || {}), ...Object.values(node.htmlAttrs || {})]
        .flatMap((rule) => [rule?.attr, ...conditionRules(rule).map((condition) => condition.attr)]),
    ].filter((key) => scoped && itemField(key));
    const scopedKeys = keys && [...keys, ...localKeys];
    const classnames = node.attrs?.classnames;
    const { visibility, ...rest } = node;
    return {
      ...rest,
      ...(validateBindings({ bind: node.bind, bindSource: node.bindSource }, attributes, args, scoped, project) ? { bind: '', bindSource: undefined } : {}),
      ...(validateBindings({ tagBind: node.tagBind, tagBindSource: node.tagBindSource }, attributes, args, scoped, project) ? { tagBind: '', tagBindSource: undefined } : {}),
      ...(validateBindings({ metadataBind: node.metadataBind }, attributes, undefined, scoped) ? { metadataBind: '' } : {}),
      ...(!validateVisibilityRule(visibility, scopedKeys, project) && visibility !== undefined ? { visibility } : {}),
      attrs: {
        ...node.attrs,
        ...(node.attrs?.style !== undefined ? {
          style: Object.fromEntries(Object.entries(node.attrs.style || {}).filter(([property, value]) =>
            !validateStyle({ [property]: value }, scopedKeys, project))),
        } : {}),
        classnames: Array.isArray(classnames)
          ? classnames.filter((rule) => !validateElementClassnames([rule], node.classBind, node.bind, scopedKeys, project, node.bindSource, node.classBindSource))
          : classnames,
      },
      ...(node.htmlAttrs !== undefined ? {
        htmlAttrs: Object.fromEntries(Object.entries(node.htmlAttrs || {}).filter(([, value]) =>
          !validateHtmlAttrValue(value, scopedKeys, project))),
      } : {}),
      children: previewableElements(node.children || [], attributes, args, scoped, project),
    };
  });
}

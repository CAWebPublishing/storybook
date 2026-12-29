// .storybook/utils/attributesApi.js
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { validateClassnames } from './classnameRules.js';
import { validateStyle } from './interpolation.js';
import { validateAttributeRequirements } from './attributeRequirements.js';
import { prepareStoryAttributeCleanup } from './storyAttributeCleanup.js';
import { prepareStoryDeprecation } from './storyDeprecation.js';
import { resolveProjectOptions } from '../options.js';
import { generateAttributesSchema } from '../schema/attributes.js';

const VALID_TYPES = new Set(['string', 'number', 'boolean', 'array', 'object']);
const VALID_IF_OPERATORS = new Set(['eq', 'neq', 'truthy', 'exists', 'includes']);
const VALID_ATTRS_KEYS = new Set(['classnames', 'id', 'style']);
const VALID_VALIDATION_KEYS = new Set([
  'type',
  'domain',
  'allowRelative',
  'required',
  'itemField',
]);
const VALID_VALIDATION_TYPES = new Set(['url', 'email', 'any']);
const VALID_D4_OBJECT_KEYS = new Set(['name', 'expand']);

/** Check whether a target directory is inside one of the configured component roots. */
function isInsideAllowedRoot(targetDir, roots) {
  const resolved = path.resolve(targetDir);
  return roots.some(
    (root) => resolved === root || resolved.startsWith(`${root}${path.sep}`)
  );
}

/** Send a JSON response with the cache policy used by editor APIs. */
function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

/** Read a JSON object from disk, returning an empty object when absent. */
function readJsonFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/** Read JSON data and retain its top-level key order for stable editor output. */
function readOrderedJsonFile(filePath) {
  if (!fs.existsSync(filePath)) return { data: {}, order: [], original: null };
  const text = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(text);
  const order = [];
  let depth = 0;
  let stringStart = -1;
  let escaped = false;
  let expectingKey = false;
  let keyStart = -1;

  // Scan only top-level object keys so nested property names do not affect display order.
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (stringStart !== -1) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') {
        if (keyStart !== -1) {
          order.push(JSON.parse(text.slice(keyStart, i + 1)));
          keyStart = -1;
          expectingKey = false;
        }
        stringStart = -1;
      }
    } else if (char === '"') {
      stringStart = i;
      if (depth === 1 && expectingKey) keyStart = i;
    } else if (char === '{' || char === '[') {
      depth += 1;
      if (depth === 1 && char === '{') expectingKey = true;
    } else if (char === '}' || char === ']') {
      depth -= 1;
    } else if (char === ',' && depth === 1) {
      expectingKey = true;
    }
  }
  return { data, order, original: text };
}

/** Combine preferred and current keys while dropping duplicates and stale entries. */
function getStoredOrder(data, preferred = [], { pinAttrsFirst = false } = {}) {
  const keys = [...new Set([...preferred, ...Object.keys(data)])]
    .filter((key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(data, key));
  if (pinAttrsFirst && Object.prototype.hasOwnProperty.call(data, 'attrs')) {
    return ['attrs', ...keys.filter((key) => key !== 'attrs')];
  }
  return keys;
}

/** Serialize an object in the requested key order using the editor's indentation. */
function formatOrderedJsonFile(data, order) {
  const entries = getStoredOrder(data, order).flatMap((key) => {
    const value = JSON.stringify(data[key], null, 2);
    return value === undefined ? [] : [`  ${JSON.stringify(key)}: ${value.replace(/\n/g, '\n  ')}`];
  });
  return entries.length ? `{\n${entries.join(',\n')}\n}\n` : '{}\n';
}

/** Create parent directories and write ordered JSON to disk. */
function writeOrderedJsonFile(filePath, data, order) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, formatOrderedJsonFile(data, order));
}

/** Apply a group of file edits and attempt to restore prior contents if a write fails. */
function applyDeletionChanges(changes) {
  const attempted = [];
  try {
    // Verify every source before writing any file to avoid applying a stale edit plan.
    for (const change of changes) {
      const current = fs.existsSync(change.path) ? fs.readFileSync(change.path, 'utf8') : null;
      if (current !== change.original) {
        throw new Error(`${change.path} changed during the operation; retry.`);
      }
    }
    for (const change of changes) {
      attempted.push(change);
      fs.writeFileSync(change.path, change.content);
    }
  } catch (error) {
    const failures = [];
    for (const change of attempted.reverse()) {
      try {
        const current = fs.existsSync(change.path) ? fs.readFileSync(change.path, 'utf8') : null;
        if (current === change.original) continue;
        if (current !== change.content) {
          failures.push(`${change.path} changed while restoring`);
        } else if (change.original === null) {
          fs.unlinkSync(change.path);
        } else {
          fs.writeFileSync(change.path, change.original);
        }
      } catch (restoreError) {
        failures.push(`${change.path}: ${restoreError.message}`);
      }
    }
    throw new Error(`${error.message}${failures.length ? `; could not restore: ${failures.join('; ')}` : ''}`);
  }
}

/** Parse a request body as JSON and reject malformed payloads. */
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

/** Validate an `attrs` block and its optional root-level class rules. */
function validateAttrsObject(attrs, { root = false, attributeKeys } = {}) {
  if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) {
    return 'attrs must be an object.';
  }
  for (const k of Object.keys(attrs)) {
    if (!VALID_ATTRS_KEYS.has(k) && !(root && (k === 'active' || k === 'd4'))) {
      return `Unsupported attrs key: "${k}" (allowed: ${root ? 'active, d4, ' : ''}classnames, id, style).`;
    }
  }
  if (root && attrs.active !== undefined && typeof attrs.active !== 'boolean') {
    return 'attrs.active must be a boolean.';
  }
  if (root && attrs.d4 !== undefined && typeof attrs.d4 !== 'string') {
    return 'attrs.d4 must be a string.';
  }
  if (attrs.classnames !== undefined) {
    const error = validateClassnames(attrs.classnames, { root });
    if (error) return error;
    if (root && Array.isArray(attrs.classnames)) {
      const missing = attrs.classnames.find(
        (rule) => typeof rule === 'object' && !attributeKeys.includes(rule.attr)
      );
      if (missing) return `Unknown controlling attribute: "${missing.attr}".`;
    }
  }
  if (attrs.id !== undefined && typeof attrs.id !== 'string') {
    return 'attrs.id must be a string.';
  }
  if (attrs.style !== undefined) {
    const error = validateStyle(attrs.style, attributeKeys);
    if (error) return error;
  }
  return null;
}

/** Validate one complete attribute definition before it is persisted. */
function validateDefinition(key, definition, attributeKeys) {
  const requiredErrors = validateAttributeRequirements(key, definition);
  if (requiredErrors.length > 0) return requiredErrors[0];
  if (definition.type !== undefined && !VALID_TYPES.has(definition.type)) {
    return 'type must be one of: string, number, boolean, array, object.';
  }
  if (definition.labels !== undefined && !Array.isArray(definition.options)) {
    return 'labels requires an options array.';
  }
  if (definition.attrs !== undefined) {
    const attrsErr = validateAttrsObject(definition.attrs, { attributeKeys });
    if (attrsErr) return attrsErr;
  }
  if (definition.if !== undefined) {
    if (!definition.if || typeof definition.if !== 'object' || !definition.if.arg) {
      return 'if requires an arg property.';
    }
    const ops = Object.keys(definition.if).filter((k) => k !== 'arg');
    if (ops.length !== 1 || !VALID_IF_OPERATORS.has(ops[0])) {
      return 'if requires exactly one operator: eq, neq, truthy, exists, or includes.';
    }
  }
  if (definition.validation !== undefined) {
    const v = definition.validation;
    if (!v || typeof v !== 'object' || Array.isArray(v)) {
      return 'validation must be an object.';
    }
    for (const k of Object.keys(v)) {
      if (!VALID_VALIDATION_KEYS.has(k)) {
        return `Unsupported validation key: "${k}".`;
      }
    }
    if (v.type !== undefined && !VALID_VALIDATION_TYPES.has(v.type)) {
      return 'validation.type must be url, email, or any.';
    }
    if (v.domain !== undefined && (typeof v.domain !== 'string' || !v.domain.trim())) {
      return 'validation.domain must be a non-empty string.';
    }
    if (v.allowRelative !== undefined && typeof v.allowRelative !== 'boolean') {
      return 'validation.allowRelative must be a boolean.';
    }
    if (v.required !== undefined && typeof v.required !== 'boolean') {
      return 'validation.required must be a boolean.';
    }
    if (v.itemField !== undefined) {
      if (definition.type !== 'array') {
        return 'validation.itemField is only valid when type is "array".';
      }
      if (typeof v.itemField !== 'string' || !v.itemField.trim()) {
        return 'validation.itemField must be a non-empty string.';
      }
    }
  }
  if (definition.divi !== undefined) {
    const d = definition.divi;
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      return 'divi must be an object.';
    }
    if (d.type !== undefined && (typeof d.type !== 'string' || !d.type.trim())) {
      return 'divi.type must be a non-empty string.';
    }
    if (d.group !== undefined && (typeof d.group !== 'string' || !d.group.trim())) {
      return 'divi.group must be a non-empty string.';
    }
    if (d.d4 !== undefined) {
      if (typeof d.d4 === 'string') {
        if (!d.d4.trim()) return 'divi.d4 must be a non-empty string.';
      } else if (Array.isArray(d.d4)) {
        if (d.d4.length === 0 || d.d4.some((item) => typeof item !== 'string' || !item.trim())) {
          return 'divi.d4 array must contain non-empty strings.';
        }
      } else if (d.d4 && typeof d.d4 === 'object') {
        for (const k of Object.keys(d.d4)) {
          if (!VALID_D4_OBJECT_KEYS.has(k)) {
            return `Unsupported divi.d4 key: "${k}".`;
          }
        }
        if (d.d4.name !== undefined && (typeof d.d4.name !== 'string' || !d.d4.name.trim())) {
          return 'divi.d4.name must be a non-empty string.';
        }
        if (
          d.d4.expand !== undefined &&
          (typeof d.d4.expand !== 'string' || !d.d4.expand.trim())
        ) {
          return 'divi.d4.expand must be a non-empty string.';
        }
      } else {
        return 'divi.d4 must be a string, string array, or { name, expand } object.';
      }
    }
  }
  return null;
}

/** Describe title changes without exposing story file contents. */
function storyTitleUpdates(changes, rootDir, reverse = false) {
  return changes.filter((change) => change.oldTitle && change.newTitle).map((change) => ({
    file: path.relative(rootDir, change.path).split(path.sep).join('/'),
    oldTitle: reverse ? change.newTitle : change.oldTitle,
    newTitle: reverse ? change.oldTitle : change.newTitle,
  }));
}

/**
 * Register the attribute CRUD, restore, ordering, and schema endpoints.
 * @param {object} app Storybook middleware router.
 * @param {object} [options={}] Consumer project options.
 * @returns {void}
 */
export function registerAttributesMiddleware(app, options = {}) {
  const { rootDir, roots, storyRoots } = resolveProjectOptions(options);
  const deletedAttributes = new Map();

  app.get('/__caweb/attributes', (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const componentDir = url.searchParams.get('componentDir') || '';
      if (!componentDir) {
        sendJson(res, 400, { error: 'componentDir query parameter is required.' });
        return;
      }

      const dir = path.resolve(rootDir, componentDir);
      if (!isInsideAllowedRoot(dir, roots)) {
        sendJson(res, 403, { error: 'Target directory must be under a configured component root.' });
        return;
      }

      const { data: attributes, order } = readOrderedJsonFile(path.join(dir, 'attributes.json'));
      sendJson(res, 200, {
        attributes,
        order: order.filter((key) => key !== 'attrs'),
        defaults: readJsonFile(path.join(dir, 'default-attributes.json')),
      });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });

  app.post('/__caweb/attributes', async (req, res) => {
    try {
      const {
        componentDir,
        key,
        previousKey,
        rootAttrs,
        definition,
        defaultValue,
      } = await readBody(req);

      if (!componentDir) {
        sendJson(res, 400, { error: 'componentDir is required.' });
        return;
      }

      const dir = path.resolve(rootDir, componentDir);
      if (!isInsideAllowedRoot(dir, roots)) {
        sendJson(res, 403, { error: 'Target directory must be under a configured component root.' });
        return;
      }

      const attrsPath = path.join(dir, 'attributes.json');
      const defaultsPath = path.join(dir, 'default-attributes.json');
      const { data: attrs, order: storedOrder, original: originalAttrs } = readOrderedJsonFile(attrsPath);
      const defaults = readJsonFile(defaultsPath);

      if (rootAttrs !== undefined) {
        const wasActive = attrs.attrs?.active !== false;
        if (rootAttrs === null) {
          delete attrs.attrs;
        } else {
          const rootErr = validateAttrsObject(rootAttrs, {
            root: true,
            attributeKeys: Object.keys(attrs).filter((key) => key !== 'attrs'),
          });
          if (rootErr) {
            sendJson(res, 400, { error: rootErr });
            return;
          }
          attrs.attrs = rootAttrs;
        }
        const order = getStoredOrder(attrs, storedOrder, { pinAttrsFirst: true });
        const active = attrs.attrs?.active !== false;
        let storyChanges = [];
        if (!active || active !== wasActive) {
          try { storyChanges = prepareStoryDeprecation(dir, active); }
          catch (error) {
            sendJson(res, 409, { error: error.message });
            return;
          }
        }
        fs.mkdirSync(dir, { recursive: true });
        applyDeletionChanges([
          ...storyChanges,
          { path: attrsPath, original: originalAttrs, content: formatOrderedJsonFile(attrs, order) },
        ]);
        sendJson(res, 200, {
          ok: true, key: 'attrs', attributes: attrs, defaults, order: order.filter((item) => item !== 'attrs'),
          storyTitleUpdates: storyTitleUpdates(storyChanges, rootDir),
        });
        return;
      }

      const validationError = validateDefinition(key, definition,
        [...Object.keys(attrs).filter((name) => name !== 'attrs'), key]);
      if (validationError) {
        sendJson(res, 400, { error: validationError });
        return;
      }

      if (previousKey && !Object.prototype.hasOwnProperty.call(attrs, previousKey)) {
        sendJson(res, 409, { error: `Attribute "${previousKey}" no longer exists.` });
        return;
      }
      if (key !== previousKey && Object.prototype.hasOwnProperty.call(attrs, key)) {
        sendJson(res, 409, { error: `Attribute "${key}" already exists.` });
        return;
      }
      let order = storedOrder;
      if (previousKey && previousKey !== key) {
        if (Array.isArray(attrs.attrs?.classnames)) {
          attrs.attrs.classnames = attrs.attrs.classnames.map((rule) =>
            rule && typeof rule === 'object' && rule.attr === previousKey
              ? { ...rule, attr: key }
              : rule
          );
        }
        for (const htmlAttrs of [attrs.attrs, ...Object.values(attrs).map((config) => config?.attrs), definition.attrs]) {
          if (!htmlAttrs?.style) continue;
          htmlAttrs.style = Object.fromEntries(Object.entries(htmlAttrs.style).map(([property, value]) => [
            property, value && typeof value === 'object' && value.attr === previousKey
              ? { ...value, attr: key } : value,
          ]));
        }
        delete attrs[previousKey];
        delete defaults[previousKey];
        order = order.map((item) => item === previousKey ? key : item);
      }

      const savedDefinition = !previousKey && definition.priority === undefined
        ? { ...definition, priority: Object.keys(attrs).filter((item) => item !== 'attrs').length + 1 }
        : definition;
      Object.defineProperty(attrs, key, { value: savedDefinition, enumerable: true, configurable: true, writable: true });
      Object.defineProperty(defaults, key, { value: defaultValue, enumerable: true, configurable: true, writable: true });
      order = getStoredOrder(attrs, [...order, key], { pinAttrsFirst: true });
      writeOrderedJsonFile(attrsPath, attrs, order);
      writeOrderedJsonFile(defaultsPath, defaults, order);

      sendJson(res, 200, { ok: true, key, attributes: attrs, defaults, order: order.filter((item) => item !== 'attrs') });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });

  app.put('/__caweb/attributes', async (req, res) => {
    try {
      const { componentDir, order } = await readBody(req);
      if (!componentDir || !Array.isArray(order)) {
        sendJson(res, 400, { error: 'componentDir and an order array are required.' });
        return;
      }

      const dir = path.resolve(rootDir, componentDir);
      if (!isInsideAllowedRoot(dir, roots)) {
        sendJson(res, 403, { error: 'Target directory must be under a configured component root.' });
        return;
      }

      const attrsPath = path.join(dir, 'attributes.json');
      const defaultsPath = path.join(dir, 'default-attributes.json');
      const { data: attrs, order: storedOrder } = readOrderedJsonFile(attrsPath);
      const defaults = readJsonFile(defaultsPath);
      const nextOrder = getStoredOrder(attrs, [...order, ...storedOrder], { pinAttrsFirst: true });
      writeOrderedJsonFile(attrsPath, attrs, nextOrder);
      writeOrderedJsonFile(defaultsPath, defaults, nextOrder);

      sendJson(res, 200, { ok: true, attributes: attrs, defaults, order: nextOrder.filter((item) => item !== 'attrs') });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });

  app.delete('/__caweb/attributes', async (req, res) => {
    try {
      const { componentDir, key } = await readBody(req);
      if (!componentDir || !key) {
        sendJson(res, 400, { error: 'componentDir and key are required.' });
        return;
      }

      const dir = path.resolve(rootDir, componentDir);
      if (!isInsideAllowedRoot(dir, roots)) {
        sendJson(res, 403, { error: 'Target directory must be under a configured component root.' });
        return;
      }

      const attrsPath = path.join(dir, 'attributes.json');
      const defaultsPath = path.join(dir, 'default-attributes.json');
      const { data: attrs, order, original: originalAttrs } = readOrderedJsonFile(attrsPath);
      const { data: defaults, original: originalDefaults } = readOrderedJsonFile(defaultsPath);

      if (!Object.prototype.hasOwnProperty.call(attrs, key)) {
        sendJson(res, 404, { error: `Attribute "${key}" does not exist.` });
        return;
      }

      if (Array.isArray(attrs.attrs?.classnames) &&
          attrs.attrs.classnames.some((rule) => rule && typeof rule === 'object' && rule.attr === key)) {
        sendJson(res, 400, { error: `Remove root class rules referencing "${key}" before deleting it.` });
        return;
      }
      const styleReference = Object.entries(attrs).some(([name, config]) => name !== key &&
        Object.values((name === 'attrs' ? config : config.attrs)?.style || {}).some(
          (rule) => rule && typeof rule === 'object' && rule.attr === key));
      if (styleReference) {
        sendJson(res, 400, { error: `Remove style rules referencing "${key}" before deleting it.` });
        return;
      }

      const isRoot = key === 'attrs';
      const definition = attrs[key];
      const hasDefault = !isRoot && Object.prototype.hasOwnProperty.call(defaults, key);
      const defaultValue = defaults[key];
      let storyChanges;
      try {
        storyChanges = isRoot
          ? (definition?.active === false ? prepareStoryDeprecation(dir, true) : [])
          : prepareStoryAttributeCleanup(dir, storyRoots, key, options);
      } catch (error) {
        sendJson(res, 409, { error: error.message });
        return;
      }

      delete attrs[key];
      if (!isRoot) delete defaults[key];

      const nextOrder = getStoredOrder(attrs, order, { pinAttrsFirst: true });
      // Persist story cleanup and metadata together so a partial deletion can be rolled back.
      const changes = [
        ...storyChanges,
        { path: attrsPath, original: originalAttrs, content: formatOrderedJsonFile(attrs, nextOrder) },
        ...(hasDefault ? [{ path: defaultsPath, original: originalDefaults, content: formatOrderedJsonFile(defaults, nextOrder) }] : []),
      ];
      applyDeletionChanges(changes);
      const restoreToken = randomUUID();
      deletedAttributes.set(restoreToken, { dir, key, definition, hasDefault, defaultValue, order, storyChanges });

      sendJson(res, 200, {
        ok: true, attributes: attrs, defaults, order: nextOrder.filter((item) => item !== 'attrs'),
        restoreToken,
        updatedStories: storyChanges.map((change) => path.relative(rootDir, change.path)),
        storyTitleUpdates: storyTitleUpdates(storyChanges, rootDir),
      });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });

  app.post('/__caweb/attributes/restore', async (req, res) => {
    try {
      const { componentDir, restoreToken } = await readBody(req);
      const deleted = deletedAttributes.get(restoreToken);
      if (!componentDir || !restoreToken) {
        sendJson(res, 400, { error: 'componentDir and restoreToken are required.' });
        return;
      }
      if (!deleted || path.resolve(componentDir) !== deleted.dir) {
        sendJson(res, 404, { error: 'Deletion history is unavailable for this directory.' });
        return;
      }
      const { dir, key, definition, hasDefault, defaultValue, order, storyChanges } = deleted;
      const attrsPath = path.join(dir, 'attributes.json');
      const defaultsPath = path.join(dir, 'default-attributes.json');
      const { data: attrs, order: currentOrder, original: originalAttrs } = readOrderedJsonFile(attrsPath);
      const { data: defaults, original: originalDefaults } = readOrderedJsonFile(defaultsPath);
      if (Object.prototype.hasOwnProperty.call(attrs, key) ||
          (hasDefault && Object.prototype.hasOwnProperty.call(defaults, key))) {
        sendJson(res, 409, { error: `Cannot restore "${key}" because it already exists.` });
        return;
      }
      for (const change of storyChanges) {
        const current = fs.existsSync(change.path) ? fs.readFileSync(change.path, 'utf8') : null;
        if (current !== change.content) {
          sendJson(res, 409, { error: `Cannot restore "${key}" because ${change.path} changed after deletion.` });
          return;
        }
      }
      Object.defineProperty(attrs, key, { value: definition, enumerable: true, configurable: true, writable: true });
      if (hasDefault) {
        Object.defineProperty(defaults, key, { value: defaultValue, enumerable: true, configurable: true, writable: true });
      }
      const nextOrder = currentOrder.filter((item) => item !== key);
      const originalIndex = order.indexOf(key);
      const nextNeighbor = order.slice(originalIndex + 1).find((item) => nextOrder.includes(item));
      const previousNeighbor = order.slice(0, originalIndex).reverse().find((item) => nextOrder.includes(item));
      const insertAt = nextNeighbor ? nextOrder.indexOf(nextNeighbor)
        : previousNeighbor ? nextOrder.indexOf(previousNeighbor) + 1 : nextOrder.length;
      nextOrder.splice(insertAt, 0, key);
      const restoredOrder = getStoredOrder(attrs, nextOrder, { pinAttrsFirst: true });
      applyDeletionChanges([
        ...storyChanges.map((change) => ({ path: change.path, original: change.content, content: change.original })),
        { path: attrsPath, original: originalAttrs, content: formatOrderedJsonFile(attrs, restoredOrder) },
        ...(hasDefault ? [{ path: defaultsPath, original: originalDefaults, content: formatOrderedJsonFile(defaults, restoredOrder) }] : []),
      ]);
      deletedAttributes.delete(restoreToken);
      sendJson(res, 200, {
        ok: true, key, attributes: attrs, defaults, order: restoredOrder.filter((item) => item !== 'attrs'),
        storyTitleUpdates: storyTitleUpdates(storyChanges, rootDir, true),
      });
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
  });

  app.post('/__caweb/schema', (_req, res) => {
    try {
      sendJson(res, 200, { ok: true, output: generateAttributesSchema(options) });
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
  });
}

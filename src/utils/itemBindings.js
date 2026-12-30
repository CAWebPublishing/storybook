const ITEM_FIELD = /^item\.([a-zA-Z_$][a-zA-Z0-9_$]*)$/;
const UNSAFE_FIELDS = new Set(['__proto__', 'prototype', 'constructor']);

/** Identify a safe, single-level field of a repeated array item. */
export function itemField(key) {
  const field = typeof key === 'string' ? key.match(ITEM_FIELD)?.[1] : undefined;
  return field && !UNSAFE_FIELDS.has(field) ? field : undefined;
}

/** Read an argument or a field of the current repeated item. */
export function scopedValue(values = {}, key) {
  const field = itemField(key);
  if (!field) return values?.[key];
  return values?.item && Object.hasOwn(values.item, field) ? values.item[field] : undefined;
}

/** Generate an expression for an argument or repeated-item field. */
export function scopedExpression(key) {
  const field = itemField(key);
  return field
    ? `(values.item != null && Object.hasOwn(values.item, ${JSON.stringify(field)}) ? values.item[${JSON.stringify(field)}] : undefined)`
    : `values[${JSON.stringify(key)}]`;
}

/** Resolve a repeat source, treating absent values as empty and rejecting invalid values. */
export function repeatItems(values, key) {
  const items = values?.[key];
  if (items == null) return [];
  if (!Array.isArray(items)) throw new Error(`Repeat attribute "${key}" must be an array.`);
  if (items.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
    throw new Error(`Repeat attribute "${key}" must contain objects.`);
  }
  return items;
}

/** Resolve a read-only project array for an element repeat. */
export function repeatProjectItems(project, key) {
  return repeatItems({ [key]: getProjectValue(project, key) }, key);
}

/** Read an item field used in interpolation, rejecting non-scalar values. */
export function itemValue(values, key) {
  const value = scopedValue(values, key);
  if (value == null) return '';
  if (!['string', 'number', 'boolean'].includes(typeof value) ||
      (typeof value === 'number' && !Number.isFinite(value))) {
    throw new Error(`Repeat item field "${key}" must be a scalar value.`);
  }
  return value;
}

/** Resolve a repeated item's text binding while preserving numeric zero. */
export function itemContent(values, key, fallback = '') {
  const value = itemValue(values, key);
  if (value === '') return fallback;
  if (!['string', 'number'].includes(typeof value)) {
    throw new Error(`Repeat item field "${key}" must be text or a number.`);
  }
  return value;
}
import { getProjectValue } from './projectValues.js';


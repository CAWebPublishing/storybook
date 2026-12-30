import { decodeNestedKey, encodeNestedKey } from './nestedComponents.js';
import { matchesCondition } from './conditions.js';

/** Name array condition mirrors while preserving legacy string membership keys. */
export function arrayConditionMirrorKey(rule) {
  const operator = ['isEmpty', 'isNotEmpty', 'includes'].find((key) => Object.hasOwn(rule, key));
  if (!operator) return null;
  if (operator === 'includes' && typeof rule.includes === 'string') return includesMirrorKey(rule.arg, rule.includes);
  const kind = operator === 'includes' ? `includes${typeof rule.includes}` : operator;
  return `__cawebArray_${kind}_${includesMirrorKey(rule.arg, rule[operator])}`;
}

/** Recover a typed condition from a hidden array Control name. */
export function parseArrayConditionMirror(key) {
  const current = /^__cawebArray_(isEmpty|isNotEmpty|includesnumber|includesboolean)_/.exec(key);
  const match = parseIncludesMirror(current ? key.slice(current[0].length) : key);
  if (!match) return null;
  const [arg, text] = match;
  if (!current) return { arg, includes: text };
  const kind = current[1];
  if (kind === 'isEmpty' || kind === 'isNotEmpty') return text === 'true' ? { arg, [kind]: true } : null;
  if (kind === 'includesboolean') return ['true', 'false'].includes(text) ? { arg, includes: text === 'true' } : null;
  const value = Number(text);
  return Number.isFinite(value) && String(value) === text ? { arg, includes: value } : null;
}

/** Evaluate array Controls, retaining legacy platform-object membership support. */
export function matchesArrayControlCondition(rule, value) {
  return matchesCondition({ ...rule, attr: 'value' }, { value }) ||
    (typeof rule.includes === 'string' && Array.isArray(value) &&
      value.some((item) => item && typeof item === 'object' && item.platform === rule.includes));
}

/** Name hidden includes Controls without creating invalid story args. */
export function includesMirrorKey(target, value) {
  const legacy = `__${target}_includes_${String(value)}`;
  if (String(value) && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(legacy) && !String(value).includes('_includes_')) return legacy;
  const encoded = encodeNestedKey(target);
  return `__cawebIncludes_${encoded.length}_${encoded}_${encodeNestedKey(String(value))}`;
}

/** Recover the source Control and comparison from either mirror format. */
export function parseIncludesMirror(key) {
  const current = /^__cawebIncludes_(\d+)_/.exec(key);
  if (current) {
    const start = current[0].length;
    const end = start + Number(current[1]);
    if (key[end] === '_') {
      const encoded = [key.slice(start, end), key.slice(end + 1)];
      const valid = encoded.every((part) =>
        /^[a-zA-Z0-9_]*$/.test(part) &&
        [...part.matchAll(/_x([0-9a-f]+)_/g)]
          .every((match) => parseInt(match[1], 16) <= 0x10ffff));
      if (valid) {
        const [target, value] = encoded.map(decodeNestedKey);
        if (encoded[0] === encodeNestedKey(target) && encoded[1] === encodeNestedKey(value) &&
            includesMirrorKey(target, value) === key) return [target, value];
      }
    }
  }
  const legacy = /^__(.+)_includes_(.+)$/.exec(key);
  return legacy ? [legacy[1], legacy[2]] : null;
}

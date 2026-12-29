import { conditionExpression, matchesCondition, validateConditions } from './conditions.js';

export const INTERPOLATION_RE = /\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}/g;

/** Clean up empty style attributes left by React when an existing element's styles clear. */
export const EMPTY_STYLE_REF_EXPRESSION = "(element) => { if (element?.getAttribute('style') === '') element.removeAttribute('style'); }";

/** Validate conditional inline styles and their controlling attribute keys. */
export function validateStyle(style, attributeKeys) {
  if (!style || typeof style !== 'object' || Array.isArray(style)) {
    return 'attrs.style must be an object.';
  }
  for (const [key, rule] of Object.entries(style)) {
    if (rule === null || typeof rule !== 'object') continue;
    const label = `attrs.style[${JSON.stringify(key)}]`;
    if (Array.isArray(rule) || Object.keys(rule).some((name) => !['attr', 'when', 'notWhen', 'value'].includes(name))) {
      return `${label} must be a conditional rule with attr, when or notWhen, and value.`;
    }
    if (typeof rule.attr !== 'string' || !rule.attr.trim()) {
      return `${label}.attr must identify the controlling attribute.`;
    }
    if (attributeKeys && !attributeKeys.includes(rule.attr)) {
      return `${label}: Unknown controlling attribute "${rule.attr}".`;
    }
    const error = validateConditions(rule, label);
    if (error) return error;
    if (!['string', 'number'].includes(typeof rule.value) ||
        (typeof rule.value === 'number' && !Number.isFinite(rule.value))) {
      return `${label}.value must be a string or finite number.`;
    }
  }
  return null;
}

/** Resolve inline styles, omitting unmatched rules and retaining original property names. */
export function resolveStyleObject(style = {}, args) {
  const error = validateStyle(style);
  if (error) throw new Error(error);
  return Object.fromEntries(Object.entries(style).flatMap(([key, value]) => {
    if (value !== null && typeof value === 'object') {
      if (args === undefined || !matchesCondition(value, args)) return [];
      value = value.value;
    }
    return [[key, args === undefined ? value : resolveStyleValue(value, args)]];
  }));
}

/** Convert a CSS property name to its React spelling, retaining custom properties. */
function reactStyleName(key) {
  return key.startsWith('--') ? key : key.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

/** Convert inline CSS property names to React keys while preserving custom properties. */
export function reactStyleObject(style = {}, args) {
  return Object.fromEntries(Object.entries(resolveStyleObject(style, args)).filter(([, value]) =>
    hasStyleValue(value)).map(([key, value]) => [
    reactStyleName(key), value,
  ]));
}

/** Omit nullish and blank style values without discarding numeric zero. */
function hasStyleValue(value) {
  return value != null && (typeof value !== 'string' || value.trim() !== '');
}

/** Resolve a style binding, preserving numeric values for exact placeholders. */
function resolveStyleValue(value, args) {
  if (typeof value !== 'string') return value;
  const single = value.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/);
  return single ? args[single[1]] ?? '' : interpolateWithArgs(value, args);
}

/** Generate a style object expression with runtime Controls bindings. */
export function styleObjectExpression(style = {}) {
  const error = validateStyle(style);
  if (error) throw new Error(error);
  const entries = Object.entries(style).filter(([, value]) =>
    hasStyleValue(value !== null && typeof value === 'object' ? value.value : value));
  const expression = `{${entries.map(([key, value]) => {
    const name = JSON.stringify(reactStyleName(key));
    if (value !== null && typeof value === 'object') {
      return `...(${conditionExpression(value)} ? {${name}: ${styleValueExpression(value.value)}} : {})`;
    }
    return `${name}: ${styleValueExpression(value)}`;
  }).join(', ')}}`;
  const dynamic = entries.some(([, value]) => typeof value === 'object' ||
    (typeof value === 'string' && value.match(INTERPOLATION_RE)));
  return dynamic
    ? `Object.fromEntries(Object.entries(${expression}).filter(([, value]) => value != null && (typeof value !== 'string' || value.trim() !== '')))`
    : expression;
}

/** Generate a style value expression, preserving numeric bindings and escaping templates. */
function styleValueExpression(value) {
  const single = typeof value === 'string' ? value.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/) : null;
  const expression = single ? `values.${single[1]} ?? ''` :
    typeof value === 'string' ? interpolatedTextExpression(value) : null;
  return expression ? `(${expression})` : JSON.stringify(value);
}

/** Replace `{{name}}` placeholders with values from the current Storybook args. */
export function interpolateWithArgs(rawVal, args = {}) {
  const str = String(rawVal ?? '');
  return str.replace(INTERPOLATION_RE, (_, key) =>
    args && args[key] !== undefined && args[key] !== null ? String(args[key]) : ''
  );
}

/** Convert interpolated text into a JavaScript template literal expression. */
export function interpolatedTextExpression(text) {
  if (!text.match(INTERPOLATION_RE)) return null;
  // Escape literal template syntax before inserting expressions for placeholders.
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${')
    .replace(INTERPOLATION_RE, (_, key) => `\${values.${key} ?? ''}`);
  return `\`${escaped}\``;
}

import { conditionGroup, conditionRules, isProjectCondition, matchesVisibility, validateConditionReference, validateConditions, visibilityExpression } from './conditions.js';
import { itemField, itemValue, scopedValue } from './itemBindings.js';
import { findProjectValue, getProjectValue } from './projectValues.js';

export const INTERPOLATION_RE = /\{\{\s*((?:project\.[a-zA-Z_$][a-zA-Z0-9_$]*(?:\.[a-zA-Z_$][a-zA-Z0-9_$]*)*|item\.[a-zA-Z_$][a-zA-Z0-9_$]*|[a-zA-Z_$][a-zA-Z0-9_$]*))\s*\}\}/g;
export const SINGLE_INTERPOLATION_RE = /^\{\{\s*((?:project\.[a-zA-Z_$][a-zA-Z0-9_$]*(?:\.[a-zA-Z_$][a-zA-Z0-9_$]*)*|item\.[a-zA-Z_$][a-zA-Z0-9_$]*|[a-zA-Z_$][a-zA-Z0-9_$]*))\s*\}\}$/;

/** Resolve a project binding without consulting component arguments. */
export function projectAttribute(key, project = {}) {
  const name = key.slice('project.'.length);
  const value = getProjectValue(project, key);
  if (value !== null && !['string', 'number', 'boolean'].includes(typeof value)) {
    throw new Error(`Project attribute "${name}" must be a string, number, boolean, or null.`);
  }
  return value ?? '';
}

/** Produce a source expression for either kind of interpolation binding. */
export function bindingExpression(key, project = {}) {
  if (key.startsWith('project.')) return JSON.stringify(projectAttribute(key, project));
  if (itemField(key)) return `__cawebItemValue(values, ${JSON.stringify(key)})`;
  return `values.${key} ?? ''`;
}

/** Resolve a single binding, retaining its original type. */
export function bindingValue(key, args = {}, project = {}) {
  if (key.startsWith('project.')) return projectAttribute(key, project);
  return itemField(key) ? itemValue(args, key) : scopedValue(args, key) ?? '';
}

/** Clean up empty style attributes left by React when an existing element's styles clear. */
export const EMPTY_STYLE_REF_EXPRESSION = "(element) => { if (element?.getAttribute('style') === '') element.removeAttribute('style'); }";

/** Validate conditional inline styles and their controlling attribute keys. */
export function validateStyle(style, attributeKeys, project) {
  if (!style || typeof style !== 'object' || Array.isArray(style)) {
    return 'attrs.style must be an object.';
  }
  for (const [key, rule] of Object.entries(style)) {
    if (rule === null || typeof rule !== 'object') continue;
    const label = `attrs.style[${JSON.stringify(key)}]`;
    if (Array.isArray(rule) || Object.keys(rule).some((name) => !['attr', 'source', 'when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any', 'value'].includes(name))) {
      return `${label} must be a conditional rule with attr, a comparison or array operator, and value.`;
    }
    const group = conditionGroup(rule);
    if (group && (Object.hasOwn(rule, 'attr') || Object.hasOwn(rule, 'source'))) {
      return `${label} groups select attributes on their individual conditions.`;
    }
    if (!group && (typeof rule.attr !== 'string' || !rule.attr.trim())) {
      return `${label}.attr must identify the controlling attribute.`;
    }
    if (rule.source !== undefined && (rule.source !== 'project' || !rule.attr.startsWith('project.'))) {
      return `${label}.source must identify a project attribute.`;
    }
    if (!group && (rule.source === 'project'
      ? project !== undefined && !findProjectValue(project, rule.attr).found
      : attributeKeys && !attributeKeys.includes(rule.attr))) {
      return `${label}: Unknown controlling attribute "${rule.attr}".`;
    }
    const error = validateConditions(rule, label);
    if (error) return error;
    if (group) {
      for (const condition of conditionRules(rule)) {
        const error = validateConditionReference(condition, attributeKeys, project, 'controlling');
        if (error) return `${label}: ${error}`;
      }
    }
    if (!['string', 'number'].includes(typeof rule.value) ||
        (typeof rule.value === 'number' && !Number.isFinite(rule.value))) {
      return `${label}.value must be a string or finite number.`;
    }
  }
  return null;
}

/** Resolve inline styles, omitting unmatched rules and retaining original property names. */
export function resolveStyleObject(style = {}, args, project = {}) {
  const error = validateStyle(style);
  if (error) throw new Error(error);
  return Object.fromEntries(Object.entries(style).flatMap(([key, value]) => {
    if (value !== null && typeof value === 'object') {
      // Static HTML can resolve only conditions whose references are all project attributes.
      if ((args === undefined && !isProjectCondition(value)) || !matchesVisibility(value, args, project)) return [];
      value = value.value;
    }
    return [[key, args === undefined ? value : resolveStyleValue(value, args, project)]];
  }));
}

/** Convert a CSS property name to its React spelling, retaining custom properties. */
function reactStyleName(key) {
  return key.startsWith('--') ? key : key.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

/** Convert inline CSS property names to React keys while preserving custom properties. */
export function reactStyleObject(style = {}, args, project = {}) {
  return Object.fromEntries(Object.entries(resolveStyleObject(style, args, project)).filter(([, value]) =>
    hasStyleValue(value)).map(([key, value]) => [
    reactStyleName(key), value,
  ]));
}

/** Omit nullish and blank style values without discarding numeric zero. */
function hasStyleValue(value) {
  return value != null && (typeof value !== 'string' || value.trim() !== '');
}

/** Resolve a style binding, preserving numeric values for exact placeholders. */
function resolveStyleValue(value, args, project) {
  if (typeof value !== 'string') return value;
  const single = value.match(SINGLE_INTERPOLATION_RE);
  return single ? bindingValue(single[1], args, project) : interpolateWithArgs(value, args, project);
}

/** Generate a style object expression with runtime Controls bindings. */
export function styleObjectExpression(style = {}, project = {}) {
  const error = validateStyle(style);
  if (error) throw new Error(error);
  const entries = Object.entries(style).filter(([, value]) =>
    hasStyleValue(value !== null && typeof value === 'object' ? value.value : value));
  const expression = `{${entries.map(([key, value]) => {
    const name = JSON.stringify(reactStyleName(key));
    if (value !== null && typeof value === 'object') {
      return `...(${visibilityExpression(value, project)} ? {${name}: ${styleValueExpression(value.value, project)}} : {})`;
    }
    return `${name}: ${styleValueExpression(value, project)}`;
  }).join(', ')}}`;
  const dynamic = entries.some(([, value]) => typeof value === 'object' ||
    (typeof value === 'string' && value.match(INTERPOLATION_RE)));
  return dynamic
    ? `Object.fromEntries(Object.entries(${expression}).filter(([, value]) => value != null && (typeof value !== 'string' || value.trim() !== '')))`
    : expression;
}

/** Generate a style value expression, preserving numeric bindings and escaping templates. */
function styleValueExpression(value, project) {
  const single = typeof value === 'string' ? value.match(SINGLE_INTERPOLATION_RE) : null;
  const expression = single ? bindingExpression(single[1], project) :
    typeof value === 'string' ? interpolatedTextExpression(value, project) : null;
  return expression ? `(${expression})` : JSON.stringify(value);
}

/** Replace `{{name}}` placeholders with values from the current Storybook args. */
export function interpolateWithArgs(rawVal, args = {}, project = {}) {
  const str = String(rawVal ?? '');
  return str.replace(INTERPOLATION_RE, (_, key) => String(bindingValue(key, args, project)));
}

/** Convert interpolated text into a JavaScript template literal expression. */
export function interpolatedTextExpression(text, project = {}) {
  if (!text.match(INTERPOLATION_RE)) return null;
  // Escape literal template syntax before inserting expressions for placeholders.
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${')
    .replace(INTERPOLATION_RE, (_, key) => `\${${bindingExpression(key, project)}}`);
  return `\`${escaped}\``;
}

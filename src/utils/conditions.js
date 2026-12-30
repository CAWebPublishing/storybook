import { scopedExpression, scopedValue } from './itemBindings.js';
import { findProjectValue, getProjectValue } from './projectValues.js';

/** Test own-property presence so explicitly supplied falsy values remain valid. */
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const CONDITION_OPERATORS = ['when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes'];

/** Return a rule's explicit condition group, or null for an existing single rule. */
export function conditionGroup(rule) {
  return has(rule, 'all') ? 'all' : has(rule, 'any') ? 'any' : null;
}

/** Read the leaf rules used for validation, bindings, and source generation. */
export function conditionRules(rule) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return [];
  const group = conditionGroup(rule);
  return group ? (Array.isArray(rule[group]) ? rule[group] : []) : [rule];
}

/** Identify conditions that can be fully embedded without component Controls. */
export function isProjectCondition(rule) {
  const rules = conditionRules(rule);
  return rules.length > 0 && rules.every((condition) => condition.source === 'project');
}

/** Validate a condition's explicit component or project attribute reference. */
export function validateConditionReference(rule, attributeKeys, project, label) {
  if (typeof rule.attr !== 'string' || !rule.attr.trim()) return `${label}.attr must identify the controlling attribute.`;
  if (rule.source !== undefined && (rule.source !== 'project' || !rule.attr.startsWith('project.'))) {
    return `${label}.source must identify a project attribute.`;
  }
  if (rule.source === 'project' && project !== undefined
    ? !findProjectValue(project, rule.attr).found
    : attributeKeys && !attributeKeys.includes(rule.attr)) {
    return `Unknown ${label} attribute "${rule.attr}".`;
  }
  return null;
}

/** Rename component references without changing project attributes or condition values. */
export function renameConditionAttribute(rule, previousKey, key) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return rule;
  const group = conditionGroup(rule);
  return {
    ...rule,
    ...(rule.source !== 'project' && rule.attr === previousKey ? { attr: key } : {}),
    ...(group && Array.isArray(rule[group])
      ? { [group]: rule[group].map((condition) => renameConditionAttribute(condition, previousKey, key)) } : {}),
  };
}

/** Validate the supported comparison operands for a conditional rule. */
export function validateConditions(rule, label) {
  const group = conditionGroup(rule);
  if (group) {
    if (has(rule, 'all') && has(rule, 'any') || CONDITION_OPERATORS.some((key) => has(rule, key))) {
      return `${label} must use either all, any, or a single condition.`;
    }
    if (!Array.isArray(rule[group]) || rule[group].length === 0) {
      return `${label}.${group} must be a non-empty array of conditions.`;
    }
    for (const [index, condition] of rule[group].entries()) {
      const childLabel = `${label}.${group}[${index}]`;
      if (!condition || typeof condition !== 'object' || Array.isArray(condition) ||
          Object.keys(condition).some((key) => !['attr', 'source', ...CONDITION_OPERATORS].includes(key))) {
        return `${childLabel} must be a single condition rule.`;
      }
      if (typeof condition.attr !== 'string' || !condition.attr.trim()) {
        return `${childLabel}.attr must identify the controlling attribute.`;
      }
      if (condition.source !== undefined &&
          (condition.source !== 'project' || !condition.attr.startsWith('project.'))) {
        return `${childLabel}.source must identify a project attribute.`;
      }
      const error = validateConditions(condition, childLabel);
      if (error) return error;
    }
    return null;
  }
  if (has(rule, 'isEmpty') || has(rule, 'isNotEmpty') || has(rule, 'includes')) {
    if (['when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes'].filter((key) => has(rule, key)).length !== 1) {
      return `${label} array operators cannot be combined with other conditions.`;
    }
    for (const key of ['isEmpty', 'isNotEmpty']) {
      if (has(rule, key)) return rule[key] === true ? null : `${label}.${key} must be true.`;
    }
    return ['string', 'number', 'boolean'].includes(typeof rule.includes) &&
      (typeof rule.includes !== 'number' || Number.isFinite(rule.includes))
      ? null : `${label}.includes must be a string, finite number, or boolean.`;
  }
  if (!has(rule, 'when') && !has(rule, 'notWhen')) {
    return `${label} requires when or notWhen.`;
  }
  for (const key of ['when', 'notWhen']) {
    if (has(rule, key) && !['string', 'number', 'boolean'].includes(typeof rule[key])) {
      return `${label}.${key} must be a string, number, or boolean.`;
    }
    if (typeof rule[key] === 'number' && !Number.isFinite(rule[key])) {
      return `${label}.${key} must be a finite number.`;
    }
  }
  return null;
}

/** Evaluate a conditional rule against current values. */
export function matchesCondition(rule, values = {}, attributeKey = null) {
  const group = conditionGroup(rule);
  if (group) {
    const rules = conditionRules(rule);
    return rules.length > 0 && (group === 'all'
      ? rules.every((condition) => matchesCondition(condition, values))
      : rules.some((condition) => matchesCondition(condition, values)));
  }
  const value = scopedValue(values, rule.attr ?? attributeKey);
  if (has(rule, 'isEmpty')) return rule.isEmpty === true && Array.isArray(value) && value.length === 0;
  if (has(rule, 'isNotEmpty')) return rule.isNotEmpty === true && Array.isArray(value) && value.length > 0;
  if (has(rule, 'includes')) return Array.isArray(value) && value.includes(rule.includes);
  return value !== undefined && value !== null &&
    (!has(rule, 'when') || value === rule.when) &&
    (!has(rule, 'notWhen') || value !== rule.notWhen);
}

/** Evaluate element visibility using project attributes or current component values. */
export function matchesVisibility(rule, values = {}, project = {}) {
  const group = conditionGroup(rule);
  if (group) {
    const rules = conditionRules(rule);
    return rules.length > 0 && (group === 'all'
      ? rules.every((condition) => matchesVisibility(condition, values, project))
      : rules.some((condition) => matchesVisibility(condition, values, project)));
  }
  if (rule.source !== 'project') return matchesCondition(rule, values);
  return matchesCondition(rule, { [rule.attr]: getProjectValue(project, rule.attr) });
}

/** Build a JavaScript expression equivalent to `matchesCondition`. */
export function conditionExpression(rule, attributeKey = null) {
  const group = conditionGroup(rule);
  if (group) {
    const rules = conditionRules(rule);
    return rules.length ? `(${rules.map((condition) => `(${conditionExpression(condition)})`)
      .join(group === 'all' ? ' && ' : ' || ')})` : 'false';
  }
  const value = scopedExpression(rule.attr ?? attributeKey);
  if (has(rule, 'isEmpty')) return `Array.isArray(${value}) && ${value}.length === 0`;
  if (has(rule, 'isNotEmpty')) return `Array.isArray(${value}) && ${value}.length > 0`;
  if (has(rule, 'includes')) return `Array.isArray(${value}) && ${value}.includes(${JSON.stringify(rule.includes)})`;
  const conditions = [`${value} != null`];
  if (has(rule, 'when')) conditions.push(`${value} === ${JSON.stringify(rule.when)}`);
  if (has(rule, 'notWhen')) conditions.push(`${value} !== ${JSON.stringify(rule.notWhen)}`);
  return conditions.join(' && ');
}

/** Embed project visibility at generation time; component conditions remain dynamic. */
export function visibilityExpression(rule, project = {}) {
  const group = conditionGroup(rule);
  if (group) {
    const rules = conditionRules(rule);
    return rules.length ? `(${rules.map((condition) => `(${visibilityExpression(condition, project)})`)
      .join(group === 'all' ? ' && ' : ' || ')})` : 'false';
  }
  return rule.source === 'project'
    ? String(matchesVisibility(rule, {}, project))
    : conditionExpression(rule);
}

import { interpolateWithArgs, interpolatedTextExpression } from './interpolation.js';
import { conditionExpression, conditionGroup, conditionRules, matchesCondition, matchesVisibility, validateConditions, visibilityExpression } from './conditions.js';
import { scopedExpression, scopedValue } from './itemBindings.js';
import { findProjectValue, getProjectValue } from './projectValues.js';

export { conditionExpression, matchesCondition } from './conditions.js';

const RULE_KEYS = new Set(['attr', 'source', 'when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any', 'class', 'template']);
const VISIBILITY_KEYS = new Set(['attr', 'source', 'when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any']);
/** Test own-property presence so explicitly supplied falsy values remain valid. */
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Validate a visibility condition and, when supplied, its referenced attribute. */
export function validateVisibilityRule(rule, attributeKeys, project) {
  if (rule === undefined) return null;
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
    return 'visibility must be a rule object.';
  }
  if (Object.keys(rule).some((key) => !VISIBILITY_KEYS.has(key))) {
    return 'visibility contains an unsupported rule property.';
  }
  if (conditionGroup(rule)) {
    if (has(rule, 'attr') || has(rule, 'source')) return 'visibility groups select attributes on their individual conditions.';
    const error = validateConditions(rule, 'visibility');
    if (error) return error;
    for (const condition of conditionRules(rule)) {
      const error = validateVisibilityRule(condition, attributeKeys, project);
      if (error) return error;
    }
    return null;
  }
  if (typeof rule.attr !== 'string' || !rule.attr.trim()) {
    return 'visibility.attr must identify the controlling attribute.';
  }
  if (rule.source !== undefined && (rule.source !== 'project' || !rule.attr.startsWith('project.'))) {
    return 'visibility.source must identify a project attribute.';
  }
  if (rule.source === 'project' && project !== undefined
    ? !findProjectValue(project, rule.attr).found
    : attributeKeys && !attributeKeys.includes(rule.attr)) {
    return `Unknown visibility attribute "${rule.attr}".`;
  }
  return validateConditions(rule, 'visibility');
}

/** Validate static and conditional class-name declarations. */
export function validateClassnames(classnames, { root = false, allowAttr = false } = {}) {
  if (typeof classnames === 'string') {
    return classnames.trim() ? null : 'classnames must not be empty.';
  }
  if (!Array.isArray(classnames)) {
    return 'classnames must be a string or an array.';
  }

  for (const [index, rule] of classnames.entries()) {
    if (typeof rule === 'string' && rule.trim()) continue;
    if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
      return `classnames[${index}] must be a non-empty string or a rule object.`;
    }
    if (Object.keys(rule).some((key) => !RULE_KEYS.has(key))) {
      return `classnames[${index}] contains an unsupported rule property.`;
    }
    if (rule.source !== undefined && (rule.source !== 'project' ||
        typeof rule.attr !== 'string' || !rule.attr.startsWith('project.'))) {
      return `classnames[${index}].source must identify a project attribute.`;
    }
    if (root && (typeof rule.attr !== 'string' || !rule.attr.trim())) {
      return `classnames[${index}].attr must identify the controlling attribute.`;
    }
    if (!root && !allowAttr && has(rule, 'attr') && rule.source !== 'project') {
      return `classnames[${index}].attr is only supported on root rules.`;
    }
    if (allowAttr && has(rule, 'attr') && (typeof rule.attr !== 'string' || !rule.attr.trim())) {
      return `classnames[${index}].attr must identify the controlling attribute.`;
    }
    const conditionError = validateConditions(rule, `classnames[${index}]`);
    if (conditionError) return conditionError;
    if (has(rule, 'class') === has(rule, 'template')) {
      return `classnames[${index}] requires either class or template.`;
    }
    const output = rule.class ?? rule.template;
    if (typeof output !== 'string' || !output.trim()) {
      return `classnames[${index}] must have a non-empty class or template.`;
    }
  }
  return null;
}

/** Validate element class rules against their controlling attribute bindings. */
export function validateElementClassnames(classnames, classBind, bind, attributeKeys, project = {}, bindSource, classBindSource) {
  const error = validateClassnames(classnames, { allowAttr: true });
  if (error) return error;
  const classKey = typeof classBind === 'string' ? classBind.trim() : '';
  const bindKey = typeof bind === 'string' ? bind.trim() : '';
  if (Array.isArray(classnames) && classnames.some((rule) => typeof rule === 'object')) {
    for (const rule of classnames) {
      if (typeof rule === 'string') continue;
      const key = rule.attr?.trim() || classKey || bindKey;
      if (conditionGroup(rule)) {
        for (const condition of conditionRules(rule)) {
          const error = validateVisibilityRule(condition, attributeKeys, project);
          if (error) return `Class condition: ${error}`;
        }
        if (!key && !(rule.class ?? rule.template).includes('{{value}}')) continue;
      }
      if (!key) return 'Conditional classnames require a class rule attribute or a content binding.';
      const source = rule.attr ? rule.source : (classKey ? classBindSource : bindSource);
      if (source === 'project'
        ? !findProjectValue(project, key).found
        : attributeKeys && !attributeKeys.includes(key)) {
        return `Unknown class rule attribute "${key}".`;
      }
    }
  }
  return null;
}

/** Resolve class rules to their current rendered class-name strings. */
export function evaluateClassnames(classnames, values = {}, attributeKey = null, { interpolateStatic = true, project = {}, defaultSource } = {}) {
  const rules = Array.isArray(classnames) ? classnames : classnames ? [classnames] : [];
  return rules.flatMap((rule) => {
    if (typeof rule === 'string') {
      const value = interpolateStatic ? interpolateWithArgs(rule.trim(), values, project) : rule.trim();
      return value ? [value] : [];
    }
    const effectiveRule = !rule.attr && defaultSource === 'project'
      ? { ...rule, attr: attributeKey, source: 'project' } : rule;
    const projectSource = effectiveRule.source === 'project';
    const value = projectSource ? getProjectValue(project, effectiveRule.attr) : scopedValue(values, effectiveRule.attr ?? attributeKey);
    if (projectSource || conditionGroup(effectiveRule)
      ? !matchesVisibility(effectiveRule, values, project)
      : !matchesCondition(effectiveRule, values, attributeKey)) return [];
    const output = rule.class ?? rule.template;
    return [output.replaceAll('{{value}}', String(value))];
  });
}

/** Convert class rules into source expressions for generated components. */
export function collectClassnameExpressions(classnames, attributeKey = null, { interpolateStatic = true, project = {}, defaultSource } = {}) {
  const rules = Array.isArray(classnames) ? classnames : classnames ? [classnames] : [];
  return rules.map((rule) => {
    if (typeof rule === 'string') {
      const text = rule.trim();
      return (interpolateStatic && interpolatedTextExpression(text, project)) || JSON.stringify(text);
    }
    const projectSource = rule.source === 'project' || (!rule.attr && defaultSource === 'project');
    if (projectSource && !conditionGroup(rule)) {
      return JSON.stringify(evaluateClassnames([rule], {}, attributeKey, { project, defaultSource }).join(' '));
    }
    const value = projectSource ? JSON.stringify(getProjectValue(project, rule.attr ?? attributeKey)) :
      scopedExpression(rule.attr ?? attributeKey);
    const output = `${JSON.stringify(rule.class ?? rule.template)}.replaceAll('{{value}}', String(${value}))`;
    return `(${conditionGroup(rule) ? visibilityExpression(rule, project) : conditionExpression(rule, attributeKey)} ? ${output} : '')`;
  });
}

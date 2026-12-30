import { getAttributeFields, matchesAttributeType, validateAttributeFields } from './attributeFields.js';

/** Validate an explicit builder target without guessing its scope from a path or title. */
export function normalizeAttributeTarget(target) {
  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    throw new Error('attributeTarget must be an object.');
  }
  if (target.scope === 'project') {
    if (Object.keys(target).some((key) => !['scope', 'namespace'].includes(key)) ||
        (target.namespace !== undefined && (typeof target.namespace !== 'string' ||
          !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(target.namespace) ||
          ['constructor', 'prototype'].includes(target.namespace)))) {
      throw new Error('A project attribute target requires an optional lowercase namespace, not a component directory.');
    }
    return target.namespace === undefined ? { scope: 'project' } : { scope: 'project', namespace: target.namespace };
  }
  if (target.scope === 'component') {
    if (Object.keys(target).some((key) => !['scope', 'componentDir'].includes(key)) ||
        typeof target.componentDir !== 'string' || !target.componentDir.trim() ||
        target.componentDir.includes('\\') || target.componentDir.startsWith('/') ||
        target.componentDir.split('/').some((part) => !part || part === '.' || part === '..')) {
      throw new Error('A component attribute target requires a project-relative componentDir.');
    }
    return { scope: 'component', componentDir: target.componentDir };
  }
  throw new Error('attributeTarget.scope must be component or project.');
}

/** Identify editor state and synchronization events separately for each target. */
export function attributeTargetKey(target) {
  const value = normalizeAttributeTarget(target);
  return value.scope === 'project' ? `project:${value.namespace ?? ''}` : value.componentDir;
}

/** Validate a project value map against its declared field types and choices. */
export function validateProjectValues(values, definitions, { validateHref } = {}) {
  for (const [key, definition] of Object.entries(definitions)) {
    if (key === 'attrs') continue;
    const error = validateAttributeFields(definition);
    if (error) return `${key}: ${error}`;
  }
  const pending = [{ values, definitions, path: '' }];
  while (pending.length) {
    const { values: current, definitions: fields, path } = pending.pop();
    if (!current || typeof current !== 'object' || Array.isArray(current)) return `${path || 'Project values'} must be an object.`;
    for (const key of Object.keys(current)) {
      if (key === 'attrs' || !Object.hasOwn(fields, key)) return `Unknown project field: ${path ? `${path}.` : ''}${key}.`;
    }
    for (const [key, definition] of Object.entries(fields)) {
      if (key === 'attrs') continue;
      const name = `${path ? `${path}.` : ''}${key}`;
      const value = current[key];
      const required = definition.required || definition.validation?.required;
      if (required && (value === undefined || value === null || typeof value === 'string' && !value.trim())) return `${name} is required.`;
      if (value === undefined) continue;
      if (!matchesAttributeType(value, definition.type)) return `${name} must have type ${definition.type}.`;
      if (Array.isArray(definition.options) && (required || value !== '')) {
        const choices = Array.isArray(value) ? value : [value];
        if (choices.some((choice) => !definition.options.some((option) => JSON.stringify(option) === JSON.stringify(choice)))) {
          return `${name} must be a declared option.`;
        }
      }
      if (definition.validation && validateHref) {
        const { itemField, ...rule } = definition.validation;
        const entries = itemField && Array.isArray(value) ? value.map((item) => item?.[itemField]) : [value];
        for (const entry of entries) {
          if (typeof entry !== 'string' && !rule.required) continue;
          const result = validateHref(entry ?? '', rule);
          if (!result.valid) return `${name}: ${result.reason}`;
        }
      }
      const nested = getAttributeFields(definition, path ? fields : null);
      if (nested) {
        if (definition.type === 'array') {
          value.forEach((entry, index) => pending.push({ values: entry, definitions: nested, path: `${name}[${index}]` }));
        } else pending.push({ values: value, definitions: nested, path: name });
      }
    }
  }
  return null;
}

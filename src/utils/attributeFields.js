import { validateAttributeRequirements } from './attributeRequirements.js';

/** Check a JSON value against an attribute's declared data type. */
export function matchesAttributeType(value, type) {
  return type === undefined || (type === 'array' ? Array.isArray(value)
    : type === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
      : typeof value === type && (type !== 'number' || Number.isFinite(value)));
}

/** Resolve explicit fields or reuse the enclosing item fields for recursive arrays. */
export function getAttributeFields(definition, enclosingFields) {
  return definition.fields ?? (definition.recursive ? enclosingFields : undefined);
}

/** Validate nested definitions and item-template defaults without expanding recursion. */
export function validateAttributeFields(definition, validateDefinition) {
  const pending = [{ definition, path: '', enclosingFields: null }];
  while (pending.length) {
    const { definition: current, path, enclosingFields } = pending.pop();
    if (!current || typeof current !== 'object' || Array.isArray(current)) return `${path || 'Attribute'} must be an object.`;
    if ((typeof current.control === 'string' ? current.control : current.control?.type) === 'icon' && current.type !== 'string') {
      return `${path || 'Attribute'} Icon Picker requires the string data type.`;
    }
    if (current.recursive !== undefined && (current.type !== 'array' || typeof current.recursive !== 'boolean')) {
      return `${path} recursive requires an array attribute and a boolean value.`;
    }
    if (current.recursive && (!enclosingFields || current.fields !== undefined)) {
      return `${path} recursive must reuse enclosing fields without declaring its own fields.`;
    }
    if (current.defaultValue !== undefined && !matchesAttributeType(current.defaultValue, current.type)) {
      return `${path} defaultValue must have type ${current.type}.`;
    }
    if (current.fields === undefined) continue;
    if (!['array', 'object'].includes(current.type) || !current.fields || typeof current.fields !== 'object' || Array.isArray(current.fields)) {
      return `${path} fields requires an array/object attribute and a field-definition object.`;
    }
    const keys = Object.keys(current.fields);
    for (const [key, field] of Object.entries(current.fields)) {
      const fieldPath = `${path ? `${path}.` : ''}fields.${key}`;
      if (key === 'attrs') return `${fieldPath} is reserved for HTML metadata.`;
      if (!field || typeof field !== 'object' || Array.isArray(field)) return `${fieldPath} must be an attribute definition.`;
      const error = validateAttributeRequirements(key, field)[0] ||
        (field.type !== undefined && !['string', 'number', 'boolean', 'array', 'object'].includes(field.type)
          ? 'Invalid field data type.' : '') ||
        validateDefinition?.(key, field, keys);
      if (error) return `${fieldPath}: ${error}`;
      pending.push({ definition: field, path: fieldPath, enclosingFields: current.fields });
    }
  }
  return null;
}

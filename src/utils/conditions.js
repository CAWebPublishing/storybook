/** Test own-property presence so explicitly supplied falsy values remain valid. */
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Validate the supported comparison operands for a conditional rule. */
export function validateConditions(rule, label) {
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
  const value = values[rule.attr ?? attributeKey];
  return value !== undefined && value !== null &&
    (!has(rule, 'when') || value === rule.when) &&
    (!has(rule, 'notWhen') || value !== rule.notWhen);
}

/** Build a JavaScript expression equivalent to `matchesCondition`. */
export function conditionExpression(rule, attributeKey = null) {
  const value = `values[${JSON.stringify(rule.attr ?? attributeKey)}]`;
  const conditions = [`${value} != null`];
  if (has(rule, 'when')) conditions.push(`${value} === ${JSON.stringify(rule.when)}`);
  if (has(rule, 'notWhen')) conditions.push(`${value} !== ${JSON.stringify(rule.notWhen)}`);
  return conditions.join(' && ');
}

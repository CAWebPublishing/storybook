import fs from 'node:fs';

/** Replace template tokens with generated values. */
export function renderTemplate(templatePath, replacements) {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Missing Divi template: ${templatePath}`);
  }
  let output = fs.readFileSync(templatePath, 'utf8');
  Object.entries(replacements).forEach(([token, value]) => {
    output = output.split(token).join(value);
  });
  return output;
}

/** Determine whether a value is a non-array object. */
export function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

/** Merge nested values while retaining enabled boolean flags from either input. */
export function deepMerge(target, source) {
  const output = { ...target };
  Object.entries(source).forEach(([k, v]) => {
    if (isPlainObject(v) && isPlainObject(output[k])) {
      output[k] = deepMerge(output[k], v);
    } else if (typeof v === 'boolean' && typeof output[k] === 'boolean') {
      output[k] = output[k] || v;
    } else {
      output[k] = v;
    }
  });
  return output;
}

/** Convert camel-case or separated names to title case. */
export function toTitleCase(str) {
  if (!str) return '';
  return str
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/** Convert camel-case or separated names to PascalCase. */
export function toPascalCase(str) {
  if (!str) return '';
  return str
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

/** Pluralize the final word of a title using common English suffix rules. */
export function pluralizeTitle(title) {
  const words = title.split(' ');
  const last = words[words.length - 1];
  if (!last) return title;

  if (/[^aeiou]y$/i.test(last)) {
    words[words.length - 1] = last.replace(/y$/i, 'ies');
  } else if (/(s|x|z|ch|sh)$/i.test(last)) {
    words[words.length - 1] = `${last}es`;
  } else {
    words[words.length - 1] = `${last}s`;
  }
  return words.join(' ');
}

/** Convert folder or attribute names to snake_case. */
export function toSnakeCase(str) {
  return str
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toLowerCase();
}

/** Resolve the Divi control type from explicit metadata or the Storybook control. */
export function resolveDiviType(meta = {}) {
  const controlType = typeof meta.control === 'string' ? meta.control : meta.control?.type;
  return meta.divi?.type || meta.divi?.diviType || meta.diviType ||
    (controlType === 'file' ? 'upload' : controlType === 'boolean' ? 'toggle' : controlType) || 'text';
}

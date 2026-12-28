export const INTERPOLATION_RE = /\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}/g;

/** Convert inline CSS property names to React keys while preserving custom properties. */
export function reactStyleObject(style = {}, args) {
  return Object.fromEntries(Object.entries(style).map(([key, value]) => [
    key.startsWith('--') ? key : key.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()),
    args === undefined ? value : resolveStyleValue(value, args),
  ]));
}

/** Resolve a style binding, preserving numeric values for exact placeholders. */
function resolveStyleValue(value, args) {
  if (typeof value !== 'string') return value;
  const single = value.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/);
  return single ? args[single[1]] ?? '' : interpolateWithArgs(value, args);
}

/** Generate a style object expression with runtime Controls bindings. */
export function styleObjectExpression(style = {}) {
  return `{${Object.entries(reactStyleObject(style)).map(([key, value]) => {
    const single = typeof value === 'string' ? value.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/) : null;
    const expression = single ? `values.${single[1]} ?? ''` :
      typeof value === 'string' ? interpolatedTextExpression(value) : null;
    return `${JSON.stringify(key)}: ${expression ? `(${expression})` : JSON.stringify(value)}`;
  }).join(', ')}}`;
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

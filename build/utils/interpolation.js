const INTERPOLATION_RE = /\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}/g;
function interpolateWithArgs(rawVal, args = {}) {
  const str = String(rawVal ?? "");
  return str.replace(
    INTERPOLATION_RE,
    (_, key) => args && args[key] !== void 0 && args[key] !== null ? String(args[key]) : ""
  );
}
function interpolatedTextExpression(text) {
  if (!text.match(INTERPOLATION_RE)) return null;
  const escaped = text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(INTERPOLATION_RE, (_, key) => `\${values.${key} ?? ''}`);
  return `\`${escaped}\``;
}
export {
  INTERPOLATION_RE,
  interpolateWithArgs,
  interpolatedTextExpression
};

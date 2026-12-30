import fs from 'node:fs';
import path from 'node:path';

/** Resolve a local JSX component import within the configured component roots. */
export function resolveComponentImport(importer, request, roots) {
  if (typeof request !== 'string' || !request.startsWith('.')) {
    throw new Error(`Component imports must use a relative path: ${request}`);
  }
  const base = path.resolve(path.dirname(importer), request);
  const candidates = [base, ...['.jsx', '.js', '.mjs'].map((extension) => `${base}${extension}`),
    ...['index.jsx', 'index.js', 'index.mjs'].map((name) => path.join(base, name))];
  const file = candidates.find((candidate) =>
    fs.existsSync(candidate) && fs.statSync(candidate).isFile());
  if (!file) throw new Error(`Missing component import "${request}" in ${importer}`);
  if (!['.jsx', '.js', '.mjs'].includes(path.extname(file))) {
    throw new Error(`Unsupported component import "${request}" in ${importer}`);
  }
  const resolved = fs.realpathSync(file);
  const allowed = roots.some((root) => {
    if (!fs.existsSync(root)) return false;
    const relative = path.relative(fs.realpathSync(root), resolved);
    return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
  });
  if (!allowed) throw new Error(`Component import escapes configured roots: ${request} in ${importer}`);
  return resolved;
}

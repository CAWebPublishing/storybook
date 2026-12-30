/** Find a project value using own properties, preserving existing flat dotted keys. */
export function findProjectValue(project = {}, key) {
  if (typeof key !== 'string' || !key.startsWith('project.')) return { found: false };
  const name = key.slice('project.'.length);
  if (!name || !project || typeof project !== 'object' || Array.isArray(project)) return { found: false };
  if (Object.hasOwn(project, name)) return { found: true, value: project[name] };
  let value = project;
  for (const part of name.split('.')) {
    if (!part || !value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, part)) {
      return { found: false };
    }
    value = value[part];
  }
  return { found: true, value };
}

/** Resolve a project value, reporting a missing path instead of silently substituting one. */
export function getProjectValue(project, key) {
  const result = findProjectValue(project, key);
  if (!result.found) throw new Error(`Unknown project attribute "${typeof key === 'string' && key.startsWith('project.') ? key.slice('project.'.length) : key}".`);
  return result.value;
}

/** Enumerate object paths while keeping arrays available as repeat sources. */
export function projectValueEntries(project = {}) {
  const entries = new Map();
  const active = new Set();
  /** Walk only object properties; array items use the existing item binding syntax. */
  const visit = (value, prefix) => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || active.has(value)) return;
    active.add(value);
    for (const key of Object.keys(value)) {
      const path = `${prefix}.${key}`;
      const result = findProjectValue(project, path);
      if (!entries.has(path) && result.found) entries.set(path, result.value);
    }
    for (const [key, child] of Object.entries(value)) visit(child, `${prefix}.${key}`);
    active.delete(value);
  };
  visit(project, 'project');
  return [...entries];
}

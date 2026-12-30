import fs from 'node:fs';
import path from 'node:path';

/** Read the optional project attribute map from the consumer root. */
export function readProjectAttributes(rootDir) {
  const file = path.join(rootDir, 'attributes.json');
  if (!fs.existsSync(file)) return {};
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${file} must contain a project attribute object.`);
  }
  return value;
}

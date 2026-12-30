#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { generateAttributesSchema } from './attributes.js';
import { loadProjectOptions } from '../config.js';

const { values } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    'root-dir': { type: 'string' },
    'schema-path': { type: 'string' },
    roots: { type: 'string', multiple: true },
  },
});
try {
  const options = await loadProjectOptions(values['root-dir']);
  console.log(generateAttributesSchema({
    ...options,
    check: values.check,
    ...(values['schema-path'] !== undefined ? { schemaPath: values['schema-path'] } : {}),
    ...(values.roots !== undefined ? { roots: values.roots } : {}),
  }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

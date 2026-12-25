#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { generateAttributesSchema } from './attributes.js';

const { values } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    'root-dir': { type: 'string' },
    'schema-path': { type: 'string' },
    roots: { type: 'string', multiple: true },
  },
});
try {
  console.log(generateAttributesSchema({
    check: values.check,
    rootDir: values['root-dir'],
    schemaPath: values['schema-path'],
    roots: values.roots,
  }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

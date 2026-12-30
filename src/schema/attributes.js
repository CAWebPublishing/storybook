// scripts/generate-attributes-schema.js
import fs from 'node:fs';
import path from 'node:path';
import { validateClassnames } from '../utils/classnameRules.js';
import { validateStyle } from '../utils/interpolation.js';
import { validateAttributeRequirements } from '../utils/attributeRequirements.js';
import { validateAttributeFields } from '../utils/attributeFields.js';
import { resolveProjectOptions } from '../options.js';
import { readProjectAttributes } from '../utils/projectAttributes.js';
import { findProjectValue } from '../utils/projectValues.js';
import { conditionGroup, conditionRules, validateConditionReference, validateConditions } from '../utils/conditions.js';

const VALID_TYPES = ['string', 'number', 'boolean', 'array', 'object'];
const VALID_VALIDATION_TYPES = ['url', 'email', 'any'];
const VALID_IF_OPS = ['eq', 'neq', 'truthy', 'exists', 'isEmpty', 'isNotEmpty', 'includes'];
const ALLOWED_ATTRS_KEYS = new Set(['classnames', 'id', 'style']);
const ALLOWED_VALIDATION_KEYS = new Set([
  'type',
  'domain',
  'allowRelative',
  'required',
  'itemField',
]);
const ALLOWED_D4_OBJECT_KEYS = new Set(['name', 'expand']);

/** Recursively find component attribute metadata files beneath a configured root. */
const findAttributeFiles = (dir) => {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findAttributeFiles(fullPath));
    } else if (entry.isFile() && entry.name === 'attributes.json') {
      results.push(fullPath);
    }
  }
  return results.sort();
};

/** Validate an `attrs` block and append contextual errors to the supplied list. */
const validateAttrsObject = (attrs, contextLabel, errors, { root = false, attributeKeys, project = {}, divi = false } = {}) => {
  if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) {
    errors.push(`${contextLabel}: "attrs" must be an object`);
    return;
  }

  for (const prop of Object.keys(attrs)) {
    if (!ALLOWED_ATTRS_KEYS.has(prop) && !(root && (prop === 'active' || prop === 'd4'))) {
      errors.push(`${contextLabel}: Unknown "attrs.${prop}" property (allowed: ${root ? 'active, d4, ' : ''}classnames, id, style)`);
    }
  }

  if (root && attrs.active !== undefined && typeof attrs.active !== 'boolean') {
    errors.push(`${contextLabel}: "attrs.active" must be a boolean`);
  }
  if (root && divi && attrs.d4 !== undefined && typeof attrs.d4 !== 'string') {
    errors.push(`${contextLabel}: "attrs.d4" must be a string`);
  }
  if (attrs.classnames !== undefined) {
    const error = validateClassnames(attrs.classnames, { root });
    if (error) {
      errors.push(`${contextLabel}: ${error}`);
    } else if (Array.isArray(attrs.classnames)) {
      for (const rule of attrs.classnames) {
        if (typeof rule === 'object' && rule && (rule.source === 'project'
          ? !findProjectValue(project, rule.attr).found
          : root && rule.attr !== undefined && !attributeKeys.includes(rule.attr))) {
          errors.push(`${contextLabel}: Unknown controlling attribute "${rule.attr}"`);
        }
        if (rule && typeof rule === 'object' && conditionGroup(rule)) {
          for (const condition of conditionRules(rule)) {
            const error = validateConditionReference(condition, attributeKeys, project, 'class condition');
            if (error) errors.push(`${contextLabel}: ${error}`);
          }
        }
      }
    }
  }

  if (attrs.id !== undefined && typeof attrs.id !== 'string') {
    errors.push(`${contextLabel}: "attrs.id" must be a string`);
  }

  if (attrs.style !== undefined) {
    const error = validateStyle(attrs.style, attributeKeys, project);
    if (error) errors.push(`${contextLabel}: ${error}`);
  }
};

/** Validate one attributes.json file and return all errors with its relative path. */
export const validateAttributesFile = (filePath, { rootDir = process.cwd(), divi = false } = {}) => {
  const rel = path.relative(rootDir, filePath);
  const errors = [];
  let data;

  try {
    data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return [`${rel}: Invalid JSON (${err.message})`];
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return [`${rel}: Root value must be an object`];
  }
  let project;
  try { project = readProjectAttributes(rootDir); }
  catch (error) { return [`${rel}: ${error.message}`]; }

  if (data.attrs !== undefined) {
    validateAttrsObject(data.attrs, `${rel} -> root`, errors, {
      root: true,
      divi,
      project,
      attributeKeys: Object.keys(data).filter((key) => key !== 'attrs'),
    });
  }

  for (const [key, config] of Object.entries(data)) {
    if (key === 'attrs') {
      continue;
    }

    if (!config || typeof config !== 'object' || Array.isArray(config)) {
      errors.push(`${rel} -> "${key}": Attribute entry must be an object`);
      continue;
    }

    for (const error of validateAttributeRequirements(key, config)) {
      errors.push(`${rel} -> "${key}": ${error}`);
    }
    const fieldsError = validateAttributeFields(config);
    if (fieldsError) errors.push(`${rel} -> "${key}": ${fieldsError}`);

    if (config.type !== undefined && !VALID_TYPES.includes(config.type)) {
      errors.push(
        `${rel} -> "${key}": Invalid "type" (expected one of ${VALID_TYPES.join(', ')})`
      );
    }

    if ((typeof config.control === 'string' ? config.control : config.control?.type) === 'icon') {
      if (config.type !== 'string') errors.push(`${rel} -> "${key}": Icon Picker requires type "string"`);
    }

    if (config.labels !== undefined && !Array.isArray(config.options)) {
      errors.push(`${rel} -> "${key}": "labels" requires "options" array`);
    }

    if (config.attrs !== undefined) {
      validateAttrsObject(config.attrs, `${rel} -> "${key}"`, errors, {
        attributeKeys: Object.keys(data).filter((name) => name !== 'attrs'),
        project,
      });
    }

    if (config.if !== undefined) {
      if (!config.if || typeof config.if !== 'object' || Array.isArray(config.if)) {
        errors.push(`${rel} -> "${key}": "if" must be an object`);
      } else {
        if (typeof config.if.arg !== 'string' || !config.if.arg.trim()) {
          errors.push(`${rel} -> "${key}": "if.arg" must be a non-empty string`);
        }
        if (config.if.source !== undefined && (config.if.source !== 'project' ||
            typeof config.if.arg !== 'string' || !config.if.arg.startsWith('project.') ||
            !findProjectValue(project, config.if.arg).found)) {
          errors.push(`${rel} -> "${key}": Unknown project attribute "${config.if.arg}"`);
        }
        const ops = Object.keys(config.if).filter((k) => k !== 'arg' && k !== 'source');
        if (ops.length !== 1 || !VALID_IF_OPS.includes(ops[0])) {
          errors.push(
            `${rel} -> "${key}": "if" must specify exactly one operator from ${VALID_IF_OPS.join(', ')}`
          );
        }
        if (['isEmpty', 'isNotEmpty', 'includes'].some((operator) => Object.hasOwn(config.if, operator))) {
          const error = validateConditions(config.if, 'if');
          if (error) errors.push(`${rel} -> "${key}": ${error}`);
        }
      }
    }

    if (divi && config.divi !== undefined) {
      const divi = config.divi;
      if (!divi || typeof divi !== 'object' || Array.isArray(divi)) {
        errors.push(`${rel} -> "${key}": "divi" must be an object`);
      } else {
        if (divi.type !== undefined && (typeof divi.type !== 'string' || !divi.type.trim())) {
          errors.push(`${rel} -> "${key}": "divi.type" must be a non-empty string`);
        }
        if (divi.group !== undefined && (typeof divi.group !== 'string' || !divi.group.trim())) {
          errors.push(`${rel} -> "${key}": "divi.group" must be a non-empty string`);
        }
        if (divi.d4 !== undefined) {
          if (typeof divi.d4 === 'string') {
            if (!divi.d4.trim()) {
              errors.push(`${rel} -> "${key}": "divi.d4" must be a non-empty string`);
            }
          } else if (Array.isArray(divi.d4)) {
            if (
              divi.d4.length === 0 ||
              divi.d4.some((item) => typeof item !== 'string' || !item.trim())
            ) {
              errors.push(`${rel} -> "${key}": "divi.d4" array must contain non-empty strings`);
            }
          } else if (divi.d4 && typeof divi.d4 === 'object') {
            for (const prop of Object.keys(divi.d4)) {
              if (!ALLOWED_D4_OBJECT_KEYS.has(prop)) {
                errors.push(`${rel} -> "${key}": Unknown "divi.d4.${prop}" property`);
              }
            }
            if (
              divi.d4.name !== undefined &&
              (typeof divi.d4.name !== 'string' || !divi.d4.name.trim())
            ) {
              errors.push(`${rel} -> "${key}": "divi.d4.name" must be a non-empty string`);
            }
            if (
              divi.d4.expand !== undefined &&
              (typeof divi.d4.expand !== 'string' || !divi.d4.expand.trim())
            ) {
              errors.push(`${rel} -> "${key}": "divi.d4.expand" must be a non-empty string`);
            }
          } else {
            errors.push(
              `${rel} -> "${key}": "divi.d4" must be a string, string array, or object`
            );
          }
        }
      }
    }

    if (config.validation !== undefined) {
      const val = config.validation;
      if (!val || typeof val !== 'object' || Array.isArray(val)) {
        errors.push(`${rel} -> "${key}": "validation" must be an object`);
        continue;
      }

      for (const prop of Object.keys(val)) {
        if (!ALLOWED_VALIDATION_KEYS.has(prop)) {
          errors.push(`${rel} -> "${key}": Unknown "validation.${prop}" property`);
        }
      }

      if (val.type !== undefined && !VALID_VALIDATION_TYPES.includes(val.type)) {
        errors.push(
          `${rel} -> "${key}": "validation.type" must be one of ${VALID_VALIDATION_TYPES.join(', ')}`
        );
      }

      if (val.domain !== undefined && (typeof val.domain !== 'string' || !val.domain.trim())) {
        errors.push(`${rel} -> "${key}": "validation.domain" must be a non-empty string`);
      }

      if (val.allowRelative !== undefined && typeof val.allowRelative !== 'boolean') {
        errors.push(`${rel} -> "${key}": "validation.allowRelative" must be a boolean`);
      }

      if (val.required !== undefined && typeof val.required !== 'boolean') {
        errors.push(`${rel} -> "${key}": "validation.required" must be a boolean`);
      }

      if (val.itemField !== undefined) {
        if (config.type !== 'array') {
          errors.push(
            `${rel} -> "${key}": "validation.itemField" is only valid when type is "array"`
          );
        } else if (typeof val.itemField !== 'string' || !val.itemField.trim()) {
          errors.push(
            `${rel} -> "${key}": "validation.itemField" must be a non-empty string`
          );
        }
      }
    }
  }

  return errors;
};

/** Build the JSON Schema definition for component or root HTML attributes. */
const buildAttrsSchema = ({ root = false, divi = false } = {}) => ({
  type: 'object',
  properties: {
    ...(root ? { active: { type: 'boolean', default: true }, d4: divi ? { type: 'string' } : {} } : {}),
    classnames: {
      oneOf: [
        { type: 'string', minLength: 1, pattern: '\\S' },
        {
          type: 'array',
          items: {
            oneOf: [
              { type: 'string', minLength: 1, pattern: '\\S' },
              {
                type: 'object',
                properties: {
                  attr: { type: 'string', minLength: 1, pattern: '\\S' },
                  source: { const: 'project' },
                  when: { type: ['string', 'number', 'boolean'] },
                  notWhen: { type: ['string', 'number', 'boolean'] },
                  isEmpty: { const: true },
                  isNotEmpty: { const: true },
                  includes: { type: ['string', 'number', 'boolean'] },
                  all: { type: 'array', minItems: 1, items: { $ref: '#/$defs/conditionRule' } },
                  any: { type: 'array', minItems: 1, items: { $ref: '#/$defs/conditionRule' } },
                  class: { type: 'string', minLength: 1, pattern: '\\S' },
                  template: { type: 'string', minLength: 1, pattern: '\\S' },
                },
                ...(root ? { required: ['attr'] } : {}),
                allOf: [
                  { $ref: '#/$defs/conditions' },
                  { if: { required: ['source'] }, then: { required: ['attr'], properties: { attr: { pattern: '^project\\.' } } } },
                  ...(!root ? [{ if: { required: ['attr'] }, then: { required: ['source'] } }] : []),
                ],
                anyOf: ['when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any'].map((key) => ({ required: [key] })),
                oneOf: [{ required: ['class'] }, { required: ['template'] }],
                additionalProperties: false,
              },
            ],
          },
        },
      ],
    },
    id: { type: 'string' },
    style: {
      type: 'object',
      additionalProperties: {
        oneOf: [
          { type: ['string', 'number', 'boolean', 'null'] },
          {
            type: 'object',
            properties: {
              attr: { type: 'string', minLength: 1, pattern: '\\S' },
              source: { const: 'project' },
              when: { type: ['string', 'number', 'boolean'] },
              notWhen: { type: ['string', 'number', 'boolean'] },
              isEmpty: { const: true },
              isNotEmpty: { const: true },
              includes: { type: ['string', 'number', 'boolean'] },
              all: { type: 'array', minItems: 1, items: { $ref: '#/$defs/conditionRule' } },
              any: { type: 'array', minItems: 1, items: { $ref: '#/$defs/conditionRule' } },
              value: { type: ['string', 'number'] },
            },
            required: ['value'],
            allOf: [
              { $ref: '#/$defs/conditions' },
              { if: { required: ['source'] }, then: { properties: { attr: { pattern: '^project\\.' } } } },
              { if: { anyOf: [{ required: ['all'] }, { required: ['any'] }] }, then: { properties: { attr: false, source: false } } },
            ],
            anyOf: [
              ...['when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes'].map((key) => ({ required: ['attr', key] })),
              ...['all', 'any'].map((key) => ({ required: [key] })),
            ],
            additionalProperties: false,
          },
        ],
      },
    },
  },
  additionalProperties: false,
});

/** Build the JSON Schema describing supported component attribute metadata. */
export const buildSchema = ({ divi = false } = {}) => ({
  $schema: 'https://json-schema.org',
  $defs: {
    attributeFields: {
      type: 'object',
      propertyNames: { minLength: 1, pattern: '\\S', not: { const: 'attrs' } },
      additionalProperties: { $ref: '#/additionalProperties' },
    },
    conditions: {
      anyOf: [
        {
          anyOf: [{ required: ['when'] }, { required: ['notWhen'] }],
          properties: { isEmpty: false, isNotEmpty: false, includes: false, all: false, any: false },
        },
        ...['isEmpty', 'isNotEmpty', 'includes'].map((operator) => ({
          required: [operator],
          properties: Object.fromEntries(['when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any']
            .filter((key) => key !== operator).map((key) => [key, false])),
        })),
        ...['all', 'any'].map((group) => ({
          required: [group],
          properties: Object.fromEntries(['when', 'notWhen', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any']
            .filter((key) => key !== group).map((key) => [key, false])),
        })),
      ],
    },
    conditionRule: {
      type: 'object',
      properties: {
        attr: { type: 'string', minLength: 1, pattern: '\\S' },
        source: { const: 'project' },
        when: { type: ['string', 'number', 'boolean'] },
        notWhen: { type: ['string', 'number', 'boolean'] },
        isEmpty: { const: true },
        isNotEmpty: { const: true },
        includes: { type: ['string', 'number', 'boolean'] },
      },
      required: ['attr'],
      allOf: [
        { $ref: '#/$defs/conditions' },
        { if: { required: ['source'] }, then: { properties: { attr: { pattern: '^project\\.' } } } },
      ],
      additionalProperties: false,
    },
  },
  title: 'CAWebPublishing Component Attributes',
  type: 'object',
  propertyNames: { minLength: 1, pattern: '\\S' },
  properties: {
    attrs: buildAttrsSchema({ root: true, divi }),
  },
  additionalProperties: {
    type: 'object',
    required: ['label', 'description'],
    properties: {
      label: { type: 'string', minLength: 1, pattern: '\\S' },
      name: { type: 'string', minLength: 1 },
      type: { type: 'string', enum: VALID_TYPES },
      fields: { $ref: '#/$defs/attributeFields' },
      recursive: { type: 'boolean' },
      defaultValue: {},
      priority: { type: 'number', minimum: 1 },
      category: { type: 'string' },
      description: { type: 'string', minLength: 1, pattern: '\\S' },
      required: { type: 'boolean' },
      control: {
        oneOf: [
          { type: 'string', minLength: 1 },
          { const: false },
          {
            type: 'object',
            properties: {
              type: { type: 'string', minLength: 1 },
              accept: { type: 'string' },
              labels: {
                type: 'object',
                additionalProperties: { type: 'string' },
              },
              max: { type: 'number' },
              min: { type: 'number' },
              presetColors: {
                type: 'array',
                items: { type: 'string' },
              },
              step: { type: 'number' },
            },
            additionalProperties: false,
          },
        ],
      },
      options: { type: 'array' },
      labels: {
        type: 'object',
        additionalProperties: { type: 'string' },
      },
      attrs: buildAttrsSchema(),
      if: {
        type: 'object',
        required: ['arg'],
        properties: {
          arg: { type: 'string', minLength: 1 },
          source: { const: 'project' },
          eq: {},
          neq: {},
          truthy: { type: 'boolean' },
          exists: { type: 'boolean' },
          isEmpty: { const: true },
          isNotEmpty: { const: true },
          includes: { type: ['string', 'number', 'boolean'] },
        },
        minProperties: 2,
        maxProperties: 3,
        allOf: [{ if: { required: ['source'] }, then: { properties: { arg: { pattern: '^project\\.' } } } }],
        oneOf: VALID_IF_OPS.map((operator) => ({ required: [operator] })),
        additionalProperties: false,
      },
      validation: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: VALID_VALIDATION_TYPES },
          domain: { type: 'string', minLength: 1 },
          allowRelative: { type: 'boolean' },
          required: { type: 'boolean' },
          itemField: { type: 'string', minLength: 1 },
        },
        additionalProperties: false,
      },
      divi: !divi ? {} : {
        type: 'object',
        properties: {
          type: { type: 'string', minLength: 1 },
          group: { type: 'string', minLength: 1 },
          d4: {
            oneOf: [
              { type: 'string', minLength: 1 },
              {
                type: 'array',
                minItems: 1,
                items: { type: 'string', minLength: 1 },
              },
              {
                type: 'object',
                properties: {
                  name: { type: 'string', minLength: 1 },
                  expand: { type: 'string', minLength: 1 },
                },
                additionalProperties: false,
              },
            ],
          },
        },
        additionalProperties: true,
      },
    },
    dependentRequired: {
      labels: ['options'],
    },
    dependentSchemas: {
      fields: { required: ['type'], properties: { type: { enum: ['array', 'object'] } } },
      recursive: { required: ['type'], properties: { type: { const: 'array' } } },
    },
    if: {
      required: ['validation'],
      properties: {
        validation: { required: ['itemField'] },
      },
    },
    then: {
      properties: {
        type: { const: 'array' },
      },
    },
    additionalProperties: false,
  },
});

/**
 * Generate or check the attributes schema and validate configured component metadata.
 * @param {object} [options={}] Project paths and optional check mode.
 * @returns {string} Summary of the generated or validated files.
 */
export function generateAttributesSchema(options = {}) {
  const { rootDir, roots, schemaPath } = resolveProjectOptions(options);
  const files = roots.flatMap(findAttributeFiles);
  const validationErrors = files.flatMap((file) => validateAttributesFile(file, { rootDir, divi: options.divi === true }));
  const schemaText = `${JSON.stringify(buildSchema(options), null, 2)}\n`;

  if (options.check) {
    const existing = fs.existsSync(schemaPath)
      ? fs.readFileSync(schemaPath, 'utf8')
      : null;

    if (existing !== schemaText) {
      validationErrors.push(
        `${path.relative(rootDir, schemaPath)} is out of date. Run the schema generator.`
      );
    }

    if (validationErrors.length > 0) {
      throw new Error(validationErrors.join('\n'));
    }

    return `Validated ${files.length} attributes.json file(s) and schema.`;
  } else {
    fs.mkdirSync(path.dirname(schemaPath), { recursive: true });
    fs.writeFileSync(schemaPath, schemaText, 'utf8');

    if (validationErrors.length > 0) {
      throw new Error(validationErrors.join('\n'));
    }

    return `Wrote ${path.relative(rootDir, schemaPath)} and validated ${files.length} file(s).`;
  }
}

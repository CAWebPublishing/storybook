import fs from 'node:fs';
import path from 'node:path';
import { conditionExpression, conditionGroup } from '../../../utils/conditions.js';

/** Locate a component's JSX entry using the supported filename conventions. */
export function resolveJsxEntry(componentDir, componentName, slug) {
  const candidates = [`${slug}.jsx`, `${componentName}.jsx`, 'index.jsx'];
  const found = candidates.find((file) => fs.existsSync(path.join(componentDir, file)));
  return found || `${slug}.jsx`;
}

/** Generate an import matching the component's default or named export. */
export function buildComponentImportStatement(sourceJsxPath, pascalModuleName, jsxFile) {
  if (!fs.existsSync(sourceJsxPath)) {
    return `import ${pascalModuleName} from './${jsxFile}';`;
  }

  const rawCode = fs.readFileSync(sourceJsxPath, 'utf8');
  const code = rawCode
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  // Prefer default export if present
  if (/\bexport\s+default\b/.test(code)) {
    return `import ${pascalModuleName} from './${jsxFile}';`;
  }

  // Collect named exports
  const namedExports = new Set();

  const declRegex = /\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g;
  let match;
  while ((match = declRegex.exec(code)) !== null) {
    namedExports.add(match[1]);
  }

  const listRegex = /\bexport\s*\{([^}]+)\}/g;
  while ((match = listRegex.exec(code)) !== null) {
    match[1].split(',').forEach((specifier) => {
      const parts = specifier.trim().split(/\s+as\s+/);
      const exportedName = (parts[1] || parts[0] || '').trim();
      if (exportedName && exportedName !== 'default') {
        namedExports.add(exportedName);
      }
    });
  }

  if (namedExports.has('default')) {
    return `import ${pascalModuleName} from './${jsxFile}';`;
  }

  if (namedExports.has(pascalModuleName)) {
    return `import { ${pascalModuleName} } from './${jsxFile}';`;
  }

  if (namedExports.size > 0) {
    const firstExport = Array.from(namedExports)[0];
    return `import { ${firstExport} as ${pascalModuleName} } from './${jsxFile}';`;
  }

  return `import ${pascalModuleName} from './${jsxFile}';`;
}

/** Normalize static and conditional class-name rules for code generation. */
export function normalizeClassnameRules(rawRules, fallbackAttrPath = 'module?.advanced?.classnames') {
  if (!rawRules) return [];
  const items = Array.isArray(rawRules) ? rawRules : [rawRules];

  return items
    .map((rule) => {
      if (typeof rule === 'string') {
        const trimmed = rule.trim();
        if (!trimmed) return null;
        return {
          attrPath: fallbackAttrPath,
          isStatic: !trimmed.includes('{{value}}'),
          template: trimmed,
          when: null,
          notWhen: null,
          map: null,
        };
      }

      if (rule && typeof rule === 'object') {
        const rawClass = typeof rule.class === 'string'
          ? rule.class
          : typeof rule.template === 'string'
          ? rule.template
          : typeof rule.prefix === 'string'
          ? `${rule.prefix}{{value}}`
          : null;

        const attrPath = (rule.attr || fallbackAttrPath || '').trim();
        const hasConditionOrValue = ['when', 'eq', 'notWhen', 'neq', 'isEmpty', 'isNotEmpty', 'includes', 'all', 'any']
          .some((key) => key in rule) || Boolean(rule.map) || (rawClass && rawClass.includes('{{value}}'));

        // Allow unconditional static class rules like { "class": "card" } without requiring an `attr`
        if (!hasConditionOrValue && rawClass) {
          return {
            attrPath: '',
            isStatic: true,
            template: rawClass,
            when: null,
            notWhen: null,
            map: null,
          };
        }

        if (!attrPath) return null;

        const template = rawClass || '{{value}}';

        return {
          attrPath,
          isStatic: false,
          template,
          when: 'when' in rule ? rule.when : ('eq' in rule ? rule.eq : null),
          notWhen: 'notWhen' in rule ? rule.notWhen : ('neq' in rule ? rule.neq : null),
          ...Object.fromEntries(['isEmpty', 'isNotEmpty', 'includes']
            .filter((key) => key in rule).map((key) => [key, rule[key]])),
          ...Object.fromEntries(['all', 'any'].filter((key) => key in rule).map((key) => [key, rule[key]])),
          map: rule.map && typeof rule.map === 'object' ? rule.map : null,
          subPath: rule.subPath || null,
          asBoolean: Boolean(rule.asBoolean),
        };
      }

      return null;
    })
    .filter(Boolean);
}

/** Generate a JavaScript string or template literal for a class-name rule. */
function buildJsTemplateLiteral(template, varName) {
  if (!template.includes('{{value}}')) {
    return JSON.stringify(template);
  }
  const parts = template.split('{{value}}');
  const escapedParts = parts.map((p) => p.replace(/`/g, '\\`').replace(/\$\{/g, '\\${'));
  return `\`${escapedParts.join(`\${${varName}}`)}\``;
}

/** Derive a unique JavaScript variable name from a Divi attribute path. */
function buildReadableVarName(attrPath, usedNames) {
  const segments = attrPath
    .split('.')
    .map((seg) => seg.trim())
    .filter(Boolean);
  const meaningful = segments.filter((seg) => seg !== 'innerContent' && seg !== 'advanced' && seg !== 'decoration');
  const baseParts = meaningful.length > 0 ? meaningful : segments;
  const rawName = baseParts
    .map((part, idx) => (idx === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join('')
    .replace(/[^a-zA-Z0-9_$]/g, '') || 'classAttrVal';

  const reserved = new Set(['classnamesInstance', 'attrs']);
  let candidate = reserved.has(rawName) ? `${rawName}Val` : rawName;
  let counter = 2;
  while (usedNames.has(candidate)) {
    candidate = `${rawName}${counter}`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

/** Assign reusable variable names to the distinct dynamic attribute paths. */
function getDynamicVarMap(dynamicRules, prefix = '') {
  const varMap = new Map();
  const usedNames = new Set();

  dynamicRules.forEach((rule) => {
    const normalizedPath = rule.attrPath
      .split('.')
      .map((seg) => seg.trim())
      .filter(Boolean)
      .join('.') + (rule.subPath || rule.asBoolean ? `:${rule.subPath || ''}:${rule.asBoolean ? 'boolean' : ''}` : '');
    if (!varMap.has(normalizedPath)) {
      const baseName = buildReadableVarName(normalizedPath, usedNames);
      varMap.set(normalizedPath, `${prefix}${baseName}`);
    }
  });

  return varMap;
}

/** Read an independent condition binding from Divi's JavaScript or PHP attributes. */
function groupedConditionValue(rule, php = false) {
  if (Object.hasOwn(rule, 'projectValue')) {
    const json = JSON.stringify(rule.projectValue);
    return php ? `json_decode( '${json.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', true )` : json;
  }
  const segments = rule.attr.split('.').filter(Boolean);
  let value = php
    ? `($attrs${segments.map((key) => `['${key.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`).join('')}['desktop']['value']${rule.subPath ? `['${rule.subPath.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']` : ''} ?? null)`
    : `getAttrByMode(attrs?.${segments.join('?.')})${rule.subPath ? `?.[${JSON.stringify(rule.subPath)}]` : ''}`;
  if (rule.asBoolean) value = `(${value} === 'on' ? true : (${value} === 'off' ? false : ${value}))`;
  return value;
}

/** Generate strict PHP comparisons for each independent AND/OR condition. */
function groupedPhpCondition(rule) {
  const group = conditionGroup(rule);
  if (group) return rule[group].length ? `(${rule[group].map((condition) => `(${groupedPhpCondition(condition)})`)
    .join(group === 'all' ? ' && ' : ' || ')})` : 'false';
  const value = groupedConditionValue(rule, true);
  const literal = (expected) => typeof expected === 'string'
    ? `'${expected.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : JSON.stringify(expected);
  if (rule.isEmpty === true) return `is_array( ${value} ) && count( ${value} ) === 0`;
  if (rule.isNotEmpty === true) return `is_array( ${value} ) && count( ${value} ) > 0`;
  if (Object.hasOwn(rule, 'includes')) return `is_array( ${value} ) && in_array( ${literal(rule.includes)}, ${value}, true )`;
  return [`null !== ${value}`,
    ...(Object.hasOwn(rule, 'when') ? [`${literal(rule.when)} === ${value}`] : []),
    ...(Object.hasOwn(rule, 'notWhen') ? [`${literal(rule.notWhen)} !== ${value}`] : [])].join(' && ');
}

/** Generate the Divi module's JavaScript class-name function. */
export function buildModuleClassnamesJs(classnameRules = []) {
  const normalizedRules = normalizeClassnameRules(classnameRules);
  const dynamicRules = normalizedRules.filter((rule) => !rule.isStatic);
  const usesGetAttrByMode = dynamicRules.length > 0;
  const varMap = getDynamicVarMap(dynamicRules);
  const declaredPaths = new Set();

  const lines = [
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    "import { textOptionsClassnames } from '@divi/module';",
    ...(usesGetAttrByMode ? ["import { getAttrByMode } from '@divi/module-utils';"] : []),
    '',
    '/** Apply text options and component class-name rules to the module. */',
    'export const moduleClassnames = ({',
    '  classnamesInstance,',
    '  attrs,',
    '}) => {',
    '  // Text Options.',
    '  classnamesInstance.add(textOptionsClassnames(attrs?.module?.advanced?.text));',
  ];

  const groupedBlocks = [];
  normalizedRules.forEach((rule) => {
    if (rule.isStatic) {
      groupedBlocks.push({ type: 'static', rule });
      return;
    }

    const normalizedPath = rule.attrPath
      .split('.')
      .map((seg) => seg.trim())
      .filter(Boolean)
      .join('.') + (rule.subPath || rule.asBoolean ? `:${rule.subPath || ''}:${rule.asBoolean ? 'boolean' : ''}` : '');
    groupedBlocks.push({ type: 'dynamic', normalizedPath, rules: [rule] });
  });

  let mapCounter = 0;

  groupedBlocks.forEach((block) => {
    if (block.type === 'static') {
      lines.push('');
      lines.push(`  classnamesInstance.add(${JSON.stringify(block.rule.template)});`);
      return;
    }

    const { normalizedPath, rules } = block;
    const varName = varMap.get(normalizedPath);
    const [basePath, subPath, type] = normalizedPath.split(':');
    const optionalChain = basePath.split('.').join('?.');

    lines.push('');
    if (!declaredPaths.has(normalizedPath)) {
      declaredPaths.add(normalizedPath);
      lines.push(`  ${type === 'boolean' ? 'let' : 'const'} ${varName} = getAttrByMode(attrs?.${optionalChain})${subPath ? `?.[${JSON.stringify(subPath)}]` : ''};`);
      if (type === 'boolean') {
        lines.push(`  if (${varName} === 'on') ${varName} = true;`);
        lines.push(`  else if (${varName} === 'off') ${varName} = false;`);
      }
    }

    rules.forEach((rule) => {
      const keyword = 'if';

      if (rule.map) {
        mapCounter += 1;
        const mapVarName = `classMap${mapCounter}`;
        lines.push(`  const ${mapVarName} = ${JSON.stringify(rule.map)};`);
        lines.push(`  ${keyword} (${varName} && ${mapVarName}[${varName}]) {`);
        lines.push(`    classnamesInstance.add(${mapVarName}[${varName}]);`);
        lines.push('  }');
        return;
      }

      const expr = buildJsTemplateLiteral(rule.template, varName);

      const group = conditionGroup(rule);
      if (group) {
        const values = rule[group].map((condition) =>
          `${JSON.stringify(condition.attr)}: ${groupedConditionValue(condition)}`).join(', ');
        lines.push('  {');
        lines.push(`    const values = { ${values} };`);
        lines.push(`    if (${conditionExpression(rule)}) classnamesInstance.add(${expr});`);
        lines.push('  }');
        return;
      }
      const conditions = [`${varName} != null`];
      if (rule.when != null) conditions.push(`${varName} === ${JSON.stringify(rule.when)}`);
      if (rule.notWhen != null) conditions.push(`${varName} !== ${JSON.stringify(rule.notWhen)}`);
      if (rule.isEmpty === true) conditions.push(`Array.isArray(${varName}) && ${varName}.length === 0`);
      if (rule.isNotEmpty === true) conditions.push(`Array.isArray(${varName}) && ${varName}.length > 0`);
      if ('includes' in rule) conditions.push(`Array.isArray(${varName}) && ${varName}.includes(${JSON.stringify(rule.includes)})`);
      lines.push(`  ${keyword} (${conditions.join(' && ')}) {`);
      lines.push(`    classnamesInstance.add(${expr});`);
      lines.push('  }');
    });
  });

  lines.push('};');
  lines.push('');

  return lines.join('\n');
}

/** Generate PHP class-name code for the normalized component rules. */
export function buildPhpClassnameSnippets(classnameRules = []) {
  const normalizedRules = normalizeClassnameRules(classnameRules);
  if (normalizedRules.length === 0) {
    return '';
  }

  const dynamicRules = normalizedRules.filter((rule) => !rule.isStatic);
  const varMap = getDynamicVarMap(dynamicRules, '$');
  const declaredPaths = new Set();

  const groupedBlocks = [];
  normalizedRules.forEach((rule) => {
    if (rule.isStatic) {
      groupedBlocks.push({ type: 'static', rule });
      return;
    }

    const normalizedPath = rule.attrPath
      .split('.')
      .map((seg) => seg.trim())
      .filter(Boolean)
      .join('.') + (rule.subPath || rule.asBoolean ? `:${rule.subPath || ''}:${rule.asBoolean ? 'boolean' : ''}` : '');
    groupedBlocks.push({ type: 'dynamic', normalizedPath, rules: [rule] });
  });

  const blocks = [];
  let mapCounter = 0;

  groupedBlocks.forEach((block) => {
    if (block.type === 'static') {
      blocks.push(`		$classnames_instance->add( '${block.rule.template.replace(/'/g, "\\'")}', true );`);
      return;
    }

    const { normalizedPath, rules } = block;
    const varName = varMap.get(normalizedPath);
    const [basePath, subPath, type] = normalizedPath.split(':');
    const segments = basePath.split('.');
    const phpAccess = `$attrs${segments.map((seg) => `['${seg}']`).join('')}['desktop']['value']${subPath ? `['${subPath}']` : ''} ?? null`;

    const lines = [];
    if (!declaredPaths.has(normalizedPath)) {
      declaredPaths.add(normalizedPath);
      lines.push(`		${varName} = ${phpAccess};`);
      if (type === 'boolean') {
        lines.push(`		if ( 'on' === ${varName} ) { ${varName} = true; } elseif ( 'off' === ${varName} ) { ${varName} = false; }`);
      }
    }

    rules.forEach((rule) => {
      const keyword = 'if';

      if (rule.map) {
        mapCounter += 1;
        const mapVar = `$class_map_${mapCounter}`;
        const entries = Object.entries(rule.map)
          .map(([k, v]) => `'${k.replace(/'/g, "\\'")}' => '${String(v).replace(/'/g, "\\'")}'`)
          .join(', ');
        lines.push(`		${mapVar} = [ ${entries} ];`);
        lines.push(`		${keyword} ( '' !== ${varName} && isset( ${mapVar}[ ${varName} ] ) ) {`);
        lines.push(`			$classnames_instance->add( ${mapVar}[ ${varName} ], true );`);
        lines.push('		}');
        return;
      }

      let phpClassExpr;
      if (rule.template.includes('{{value}}')) {
        const template = rule.template.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        phpClassExpr = `str_replace( '{{value}}', is_bool( ${varName} ) ? ( ${varName} ? 'true' : 'false' ) : (string) ${varName}, '${template}' )`;
      } else {
        phpClassExpr = `'${rule.template.replace(/'/g, "\\'")}'`;
      }

      const conditions = [`null !== ${varName}`];
      if (conditionGroup(rule)) {
        lines.push(`		if ( ${groupedPhpCondition(rule)} ) {`);
        lines.push(`			$classnames_instance->add( ${phpClassExpr}, true );`);
        lines.push('		}');
        return;
      }
      if (rule.when !== null && rule.when !== undefined) {
        const expectedPhp = typeof rule.when === 'string'
          ? `'${rule.when.replace(/'/g, "\\'")}'`
          : JSON.stringify(rule.when);
        conditions.push(`${expectedPhp} === ${varName}`);
      }
      if (rule.notWhen !== null && rule.notWhen !== undefined) {
        const excludedPhp = typeof rule.notWhen === 'string'
          ? `'${rule.notWhen.replace(/'/g, "\\'")}'`
          : JSON.stringify(rule.notWhen);
        conditions.push(`${excludedPhp} !== ${varName}`);
      }
      if (rule.isEmpty === true) conditions.push(`is_array( ${varName} ) && count( ${varName} ) === 0`);
      if (rule.isNotEmpty === true) conditions.push(`is_array( ${varName} ) && count( ${varName} ) > 0`);
      if ('includes' in rule) {
        const expectedPhp = typeof rule.includes === 'string'
          ? `'${rule.includes.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : JSON.stringify(rule.includes);
        conditions.push(`is_array( ${varName} ) && in_array( ${expectedPhp}, ${varName}, true )`);
      }
      lines.push(`		${keyword} ( ${conditions.join(' && ')} ) {`);
      lines.push(`			$classnames_instance->add( ${phpClassExpr}, true );`);
      lines.push('		}');
    });

    blocks.push(lines.join('\n'));
  });

  return '\n\n' + blocks.join('\n\n');
}

/** List component attributes with Divi decoration settings. */
export function getDecoratedElementNames(diviAttributes = {}) {
  return Object.entries(diviAttributes)
    .filter(
      ([attrKey, attrDef]) =>
        attrKey !== 'module' &&
        attrKey !== 'id' &&
        attrDef?.settings?.decoration &&
        Object.keys(attrDef.settings.decoration).length > 0
    )
    .map(([attrKey]) => attrKey);
}

/** Generate the Divi styles component for module and element decorations. */
export function buildModuleStylesJs(decoratedElements = []) {
  const extraStyles = decoratedElements.map((attrName) =>
    [
      '',
      `    {/* ${attrName} */}`,
      '    {elements.style({',
      `      attrName: '${attrName}',`,
      '      styleProps: {',
      `        defaultPrintedStyleAttrs: defaultPrintedStyleAttrs?.${attrName}?.decoration ?? {},`,
      '      },',
      '    })}',
    ].join('\n')
  );

  return [
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    "import React from 'react';",
    "import { StyleContainer } from '@divi/module';",
    '',
    '/** Render Divi styles for the module and its decorated elements. */',
    'export const ModuleStyles = ({',
    '  attrs,',
    '  elements,',
    '  settings,',
    '  orderClass,',
    '  mode,',
    '  state,',
    '  noStyleTag,',
    '  defaultPrintedStyleAttrs,',
    '}) => (',
    '  <StyleContainer mode={mode} state={state} noStyleTag={noStyleTag}>',
    '    {/* Module */}',
    '    {elements.style({',
    "      attrName: 'module',",
    '      styleProps: {',
    '        defaultPrintedStyleAttrs: defaultPrintedStyleAttrs?.module?.decoration ?? {},',
    '        disabledOn: {',
    '          disabledModuleVisibility: settings?.disabledModuleVisibility,',
    '        },',
    '        advancedStyles: [',
    '          {',
    "            componentName: 'divi/text',",
    '            props: {',
    '              selector: `${orderClass} .et_pb_module_inner`,',
    '              attr: attrs?.module?.advanced?.text,',
    '            },',
    '          },',
    '        ],',
    '      },',
    '    })}',
    ...extraStyles,
    '  </StyleContainer>',
    ');',
    '',
  ].join('\n');
}

/** Generate the Divi module script-data component. */
export function buildModuleScriptDataJs() {
  return [
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    '/** Render script data for the module. */',
    'export const ModuleScriptData = ({',
    '  elements,',
    '}) => (',
    '  <>',
    '    {elements.scriptData({',
    "      attrName: 'module',",
    '    })}',
    '  </>',
    ');',
    '',
  ].join('\n');
}

/** Generate PHP style calls for decorated component elements. */
export function buildPhpElementStylesSnippet(decoratedElements = []) {
  if (!decoratedElements || decoratedElements.length === 0) {
    return '';
  }

  return decoratedElements
    .map((attrName) =>
      [
        '',
        `					// ${attrName}.`,
        '					$elements->style(',
        '						[',
        `							'attrName'   => '${attrName}',`,
        "							'styleProps' => [",
        `								'defaultPrintedStyleAttrs' => $default_printed_style_attrs['${attrName}']['decoration'] ?? [],`,
        '							],',
        '						]',
        '					),',
      ].join('\n')
    )
    .join('');
}

/** Generate the Visual Builder edit component and its attribute bindings. */
export function buildEditJsx({
  componentImportLine,
  pascalModuleName,
  editPropLines,
  decoratedElements = [],
}) {
  const styleComponentLines = [
    "      {elements.styleComponents({ attrName: 'module' })}",
    ...decoratedElements.map(
      (attrName) => `      {elements.styleComponents({ attrName: '${attrName}' })}`
    ),
  ];

  return [
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    "import React from 'react';",
    "import { ModuleContainer } from '@divi/module';",
    "import { moduleClassnames } from './module-classnames.js';",
    "import { ModuleStyles } from './module-styles.jsx';",
    "import { ModuleScriptData } from './module-script-data.jsx';",
    componentImportLine,
    '',
    '/** Render the component in the Divi Visual Builder. */',
    'export const ModuleEdit = ({ attrs, elements, id, name }) => {',
    '  /** Read the desktop value of a Divi attribute. */',
    "  const val = (attrPath, fallback = '') => attrPath?.desktop?.value ?? fallback;",
    '  /** Convert Divi toggle values to component-facing booleans. */',
    "  const toggle = (value) => value === true || value === 'on' || value === 'true';",
    '',
    '  return (',
    '    <ModuleContainer',
    '      attrs={attrs}',
    '      elements={elements}',
    '      id={id}',
    '      name={name}',
    '      stylesComponent={ModuleStyles}',
    '      scriptDataComponent={ModuleScriptData}',
    '      classnamesFunction={moduleClassnames}',
    '    >',
    ...styleComponentLines,
    `      <${pascalModuleName}`,
    ...editPropLines,
    '      />',
    '    </ModuleContainer>',
    '  );',
    '};',
    '',
  ].join('\n');
}

/** Generate the Divi module registration object and imports. */
export function buildModuleIndexJs({
  exportConstName,
  exportMetadataName,
  hasContentSettings,
  hasDesignSettings,
  hasStyles = true,
}) {
  const indexImports = [
    "import metadata from './module.json';",
    "import defaultAttrs from './module-default-render-attributes.json';",
    "import conversionOutline from './conversion-outline.json';",
    "import { ModuleEdit } from './edit.jsx';",
  ];
  const settingsProps = [];

  if (hasContentSettings) {
    indexImports.push("import { SettingsContent } from './Settings/content.jsx';");
    settingsProps.push('    content: SettingsContent,');
  }
  if (hasDesignSettings) {
    indexImports.push("import { SettingsDesign } from './Settings/design.jsx';");
    settingsProps.push('    design: SettingsDesign,');
  }
  if (hasStyles) indexImports.push("import './style.scss';");

  return [
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    ...indexImports,
    '',
    `export const ${exportMetadataName} = metadata;`,
    '',
    `export const ${exportConstName} = {`,
    '  metadata,',
    '  defaultAttrs,',
    '  conversionOutline,',
    '  renderers: {',
    '    edit: ModuleEdit,',
    '  },',
    ...(settingsProps.length > 0
      ? ['  settings: {', ...settingsProps, '  },']
      : []),
    '};',
    '',
  ].join('\n');
}

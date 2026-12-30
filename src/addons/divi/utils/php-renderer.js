import fs from 'node:fs';
import path from 'node:path';
import { toSnakeCase } from './utils.js';
import { compileJsxToPhp, jsxPhpHelpers } from './jsx-to-php.js';
import { projectAttribute } from '../../../utils/interpolation.js';

/** Escape a value for insertion into a PHP single-quoted string. */
function escapePhpSingleQuoted(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/** Locate the component's optional HTML template. */
function resolveHtmlTemplatePath(componentDir, componentName, slug) {
  const candidates = [`${slug}.html`, `${componentName}.html`, 'template.html', 'index.html'];
  const found = candidates.find((file) => fs.existsSync(path.join(componentDir, file)));
  return found ? path.join(componentDir, found) : null;
}

/** Choose an escaping strategy from an attribute's name and metadata. */
function classifyPropEscaper(key, meta = {}, mapped = {}) {
  const lower = key.toLowerCase();
  const type = mapped.settingKey === 'font' || mapped.settingKey === 'background'
    ? 'style'
    : (meta.divi?.type || meta.control?.type || meta.control || 'text');

  if (
    lower.endsWith('url') ||
    lower.endsWith('href') ||
    lower.endsWith('link') ||
    lower === 'image' ||
    lower.endsWith('image') ||
    lower.endsWith('src')
  ) {
    return 'esc_url';
  }
  if (type === 'richtext' || lower === 'content' || lower.endsWith('html') || lower.endsWith('body')) {
    return 'wp_kses_post';
  }
  if (lower.endsWith('color') || lower.endsWith('bgcolor') || lower.endsWith('backgroundcolor')) {
    return 'color';
  }
  if (lower === 'layout' || lower === 'variant' || lower === 'style' || lower === 'size' || lower === 'type') {
    return 'sanitize_html_class';
  }
  return 'esc_html';
}

/** Generate PHP assignments that normalize component properties. */
function buildPropAssignmentsPhp(allKeys, attributes = {}, mappedEntries = []) {
  const mappedByKey = new Map(mappedEntries.map((m) => [m.key, m]));
  const lines = [];

  allKeys.forEach((key) => {
    const varName = `$${toSnakeCase(key)}`;
    const escKey = escapePhpSingleQuoted(key);
    const meta = attributes[key] || {};
    const mapped = mappedByKey.get(key) || {};
    const escaper = classifyPropEscaper(key, meta, mapped);

    if (escaper === 'color') {
      lines.push(`\t\t$raw_${toSnakeCase(key)} = self::jsx_string( $props['${escKey}'] ?? '' );`);
      lines.push(`\t\t${varName} = sanitize_hex_color( $raw_${toSnakeCase(key)} ) ?: esc_attr( $raw_${toSnakeCase(key)} );`);
    } else if (escaper === 'sanitize_html_class') {
      lines.push(`\t\t${varName} = sanitize_html_class( self::jsx_string( $props['${escKey}'] ?? '' ) );`);
    } else {
      lines.push(`\t\t${varName} = self::jsx_string( $props['${escKey}'] ?? '' );`);
    }
  });

  return lines.join('\n');
}

/** Compile conditional blocks and interpolations in an HTML template to PHP. */
function compileHtmlTemplateToPhp(htmlSource, allKeys, attributes = {}, mappedEntries = [], project = {}) {
  const mappedByKey = new Map(mappedEntries.map((m) => [m.key, m]));
  const keyLookup = new Map();
  allKeys.forEach((k) => {
    keyLookup.set(k, k);
    keyLookup.set(k.toLowerCase(), k);
    keyLookup.set(toSnakeCase(k), k);
  });

  /** Resolve template token spelling to the original attribute key. */
  const resolveKey = (rawToken) => {
    const trimmed = rawToken.trim();
    return keyLookup.get(trimmed) || keyLookup.get(trimmed.toLowerCase()) || trimmed;
  };

  let template = htmlSource.trim();
  const blocks = [];

  const ifBlockRegex = /\{\{#if\s+([A-Za-z0-9_]+)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g;
  let hasMatch = true;
  while (hasMatch) {
    hasMatch = false;
    template = template.replace(ifBlockRegex, (_, rawCondKey, innerHtml) => {
      hasMatch = true;
      const condKey = resolveKey(rawCondKey);
      const condVar = `$${toSnakeCase(condKey)}`;
      const isShowFlag = /^show_?/i.test(condKey);
      const condExpr = attributes[condKey]?.type === 'boolean' || mappedByKey.get(condKey)?.asBoolean
        ? `true === ( $props['${escapePhpSingleQuoted(condKey)}'] ?? false )`
        : isShowFlag
        ? `'on' === ${condVar}`
        : `'' !== ${condVar} && 'off' !== ${condVar}`;

      const blockVar = `$block_${blocks.length + 1}`;
      const renderedInner = renderInterpolatedSegment(innerHtml, resolveKey, attributes, mappedByKey, project);
      blocks.push(
        `\t\t${blockVar} = '';\n` +
        `\t\tif ( ${condExpr} ) {\n` +
        `\t\t\t${blockVar} = ${renderedInner};\n` +
        `\t\t}`
      );
      return `__PHP_BLOCK_${blocks.length - 1}__`;
    });
  }

  const mainExpr = renderInterpolatedSegment(template, resolveKey, attributes, mappedByKey, project);
  const setupCode = blocks.length > 0 ? `${blocks.join('\n\n')}\n\n` : '';
  return `${setupCode}\t\t$html = ${mainExpr};`;
}

/** Convert an HTML segment and its interpolations to a PHP string expression. */
function renderInterpolatedSegment(segment, resolveKey, attributes, mappedByKey, project) {
  const tokenRegex = /(\{\{\{[^}]+\}\}\}|\{\{[^}]+\}\}|__PHP_BLOCK_\d+__)/g;
  const parts = segment.split(tokenRegex).filter((p) => p !== '');

  if (parts.length === 0) {
    return "''";
  }

  const exprParts = parts.map((part) => {
    const blockMatch = part.match(/^__PHP_BLOCK_(\d+)__$/);
    if (blockMatch) {
      return `$block_${Number(blockMatch[1]) + 1}`;
    }

    const projectMatch = part.match(/^\{\{\s*(project\.[a-zA-Z_$][a-zA-Z0-9_$]*(?:\.[a-zA-Z_$][a-zA-Z0-9_$]*)*)\s*\}\}$/);
    if (projectMatch) {
      return `esc_html( '${escapePhpSingleQuoted(projectAttribute(projectMatch[1], project))}' )`;
    }

    const rawMatch = part.match(/^\{\{\{\s*([A-Za-z0-9_]+)\s*\}\}\}$/);
    if (rawMatch) {
      const key = resolveKey(rawMatch[1]);
      return `wp_kses_post( $${toSnakeCase(key)} )`;
    }

    const escMatch = part.match(/^\{\{\s*([A-Za-z0-9_]+)\s*\}\}$/);
    if (escMatch) {
      const key = resolveKey(escMatch[1]);
      const varName = `$${toSnakeCase(key)}`;
      const escaper = classifyPropEscaper(key, attributes[key] || {}, mappedByKey.get(key) || {});

      if (escaper === 'esc_url') return `esc_url( ${varName} )`;
      if (escaper === 'wp_kses_post') return `wp_kses_post( ${varName} )`;
      if (escaper === 'color' || escaper === 'sanitize_html_class') return varName;
      return `esc_html( ${varName} )`;
    }

    return `'${escapePhpSingleQuoted(part)}'`;
  });

  return exprParts.join(' . ');
}

/** Generate the PHP render trait for a component and its Divi attributes. */
export function buildRenderCallbackPhp({
  phpNamespace,
  pascalModuleName,
  componentDir,
  componentName,
  slug,
  jsxFile,
  allKeys,
  attributes = {},
  mappedEntries = [],
  decoratedElements = [],
  projectAttributes = {},
  componentRoots = [componentDir],
}) {
  let propAssignments = '';

  const styleElementNames = [
    'module',
    ...decoratedElements.filter((el) => el !== 'module'),
  ];

  const styleComponentsArrayItems = styleElementNames
    .map(
      (el) =>
        `\t\t\t\t$elements->style_components(\n\t\t\t\t\t[\n\t\t\t\t\t\t'attrName' => '${escapePhpSingleQuoted(el)}',\n\t\t\t\t\t]\n\t\t\t\t),`
    )
    .join('\n');

  let markupPhp = null;

  if (jsxFile) {
    const jsxPath = path.join(componentDir, jsxFile);
    if (fs.existsSync(jsxPath)) {
      const jsxSource = fs.readFileSync(jsxPath, 'utf8');
      const richTextKeys = Object.keys(attributes).filter((key) => attributes[key]?.divi?.type === 'richtext');
      markupPhp = compileJsxToPhp(jsxSource, {
        componentDir, componentName: pascalModuleName, richTextKeys, componentRoots, sourceFile: jsxPath,
      });
    }
  }

  if (!markupPhp) {
    const htmlPath = resolveHtmlTemplatePath(componentDir, componentName, slug);
    if (htmlPath) {
      const htmlSource = fs.readFileSync(htmlPath, 'utf8');
      if (/\{\{/.test(htmlSource)) {
        propAssignments = buildPropAssignmentsPhp(allKeys, attributes, mappedEntries);
        markupPhp = compileHtmlTemplateToPhp(htmlSource, allKeys, attributes, mappedEntries, projectAttributes);
      }
    }
  }

  if (!markupPhp) {
    throw new Error(`${componentName}: no supported JSX component or tokenized HTML template was found.`);
  }

  return [
    '<?php',
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    `namespace ${phpNamespace}\\Modules\\${pascalModuleName}\\ModuleTrait;`,
    '',
    "if ( ! defined( 'ABSPATH' ) ) {",
    "\tdie( 'Direct access forbidden.' );",
    '}',
    '',
    'use ET\\Builder\\FrontEnd\\BlockParser\\BlockParserStore;',
    'use ET\\Builder\\Packages\\Module\\Layout\\Components\\ModuleElements\\ModuleElements;',
    'use ET\\Builder\\Packages\\Module\\Module;',
    '',
    '/**',
    ` * Render the ${pascalModuleName} component inside a Divi module.`,
    ' */',
    'trait RenderCallbackTrait {',
    '',
    '\t/**',
    `\t * Render callback for ${pascalModuleName} module.`,
    '\t *',
    '\t * @param array          $attrs    Block attributes that are being rendered.',
    '\t * @param string         $content  Block content.',
    '\t * @param \\WP_Block      $block    Parsed block object.',
    '\t * @param ModuleElements $elements Module elements instance.',
    '\t *',
    '\t * @return string Rendered module markup.',
    '\t */',
    '\tpublic static function render_callback( array $attrs, string $content, \\WP_Block $block, ModuleElements $elements ): string {',
    '\t\t$props  = self::extract_props( $attrs );',
    "\t\t$parent = BlockParserStore::get_parent( $block->parsed_block['id'], $block->parsed_block['storeInstance'] );",
    '',
    ...(propAssignments ? [propAssignments, ''] : []),
    markupPhp,
    '',
    '\t\t$children = [',
    styleComponentsArrayItems,
    '\t\t\t$html,',
    '\t\t];',
    '',
    '\t\treturn Module::render(',
    '\t\t\t[',
    "\t\t\t\t'orderIndex'          => $block->parsed_block['orderIndex'],",
    "\t\t\t\t'storeInstance'       => $block->parsed_block['storeInstance'],",
    "\t\t\t\t'id'                  => $block->parsed_block['id'],",
    "\t\t\t\t'name'                => $block->block_type->name,",
    "\t\t\t\t'moduleCategory'      => $block->block_type->category,",
    "\t\t\t\t'attrs'               => $attrs,",
    "\t\t\t\t'elements'            => $elements,",
    "\t\t\t\t'classnamesFunction'  => [ self::class, 'module_classnames' ],",
    "\t\t\t\t'stylesComponent'     => [ self::class, 'module_styles' ],",
    "\t\t\t\t'scriptDataComponent' => [ self::class, 'module_script_data' ],",
    "\t\t\t\t'parentAttrs'         => $parent->attrs ?? [],",
    "\t\t\t\t'parentId'            => $parent->id ?? '',",
    "\t\t\t\t'parentName'          => $parent->blockName ?? '',",
    "\t\t\t\t'children'            => implode( '', $children ),",
    '\t\t\t]',
    '\t\t);',
    '\t}',
    jsxPhpHelpers,
    '}',
    '',
  ].join('\n');
}

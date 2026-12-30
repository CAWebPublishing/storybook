import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  renderTemplate,
  deepMerge,
  toTitleCase,
  toPascalCase,
  pluralizeTitle,
  toSnakeCase,
} from './utils/utils.js';
import {
  baseModuleAttribute,
  mapAttribute,
  buildConversionOutlineData,
  formatConversionOutlineJson,
} from './utils/attribute-mapper.js';
import {
  buildPrefixCounts,
  buildSettingsGroups,
  resolveConditionMeta,
  buildPanelSettingsFile,
  getGroupPanel,
} from './utils/settings-builder.js';
import {
  resolveJsxEntry,
  buildComponentImportStatement,
  buildEditJsx,
  buildModuleIndexJs,
  buildModuleClassnamesJs,
  buildPhpClassnameSnippets,
  buildModuleStylesJs,
  buildModuleScriptDataJs,
  getDecoratedElementNames,
  buildPhpElementStylesSnippet,
} from './utils/jsx-helpers.js';
import { buildRenderCallbackPhp } from './utils/php-renderer.js';
import { copyComponentFiles } from './utils/component-files.js';
import { getExportProjectDirectory, publishExport, validateExportDestination } from './utils/export-output.js';
import { loadProjectOptions } from '../../config.js';
import { resolveProjectOptions } from '../../options.js';
import { readProjectAttributes } from '../../utils/projectAttributes.js';
import { conditionGroup } from '../../utils/conditions.js';
import { getProjectValue } from '../../utils/projectValues.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectOptions = await loadProjectOptions();
if (projectOptions.divi !== true) {
  throw new Error('Divi export requires caweb.divi: true in storybook.config.js.');
}
const rawArgs = process.argv.slice(2);
const cleanFlag = rawArgs.includes('--clean');
const positionalArgs = rawArgs.filter((arg) => arg !== '--clean');
const [sourceArg, outputBaseArg, moduleNamespace = 'caweb'] = positionalArgs;

if (!sourceArg || !outputBaseArg) {
  console.error(
    'Usage:\n' +
    '  All components:   caweb-divi src/components <divi-plugin/src/modules> [namespace] [--clean]\n' +
    '  Single component: caweb-divi src/components/Card <divi-plugin/src/modules> [namespace] [--clean]'
  );
  process.exit(1);
}

const sourcePath = path.resolve(sourceArg);
const destinationBaseDir = path.resolve(outputBaseArg);
validateExportDestination(sourcePath, destinationBaseDir);
let outputBaseDir = destinationBaseDir;
const customFiles = new Set(['utils/Module.php']);
const sourceOverrides = new Set();
const sharedStyles = new Map();
const rawPhpNamespace = moduleNamespace.replace(/[^a-zA-Z0-9]/g, '_');
const phpNamespace = rawPhpNamespace.toLowerCase() === 'caweb'
  ? 'CAWeb'
  : rawPhpNamespace;
const phpConstPrefix = rawPhpNamespace.toUpperCase() || 'CAWEB';
const rawJsNamespace = moduleNamespace
  .replace(/[^a-zA-Z0-9]+/g, ' ')
  .trim()
  .split(/\s+/)
  .map((part, idx) =>
    idx === 0
      ? part.charAt(0).toLowerCase() + part.slice(1)
      : part.charAt(0).toUpperCase() + part.slice(1)
  )
  .join('') || 'caweb';
const jsNamespace = rawJsNamespace.toLowerCase() === 'caweb'
  ? 'CAWeb'
  : rawJsNamespace;

const templatesDir = path.join(__dirname, 'templates');
const baseModuleTemplatePath = path.join(templatesDir, 'BaseModule.php.tpl');
const moduleTemplatePath = path.join(templatesDir, 'Module.php.tpl');
const modulesLoaderTemplatePath = path.join(templatesDir, 'Modules.php.tpl');
const extractedPropsTemplatePath = path.join(templatesDir, 'ExtractedPropsTrait.php.tpl');
const classnamesTraitTemplatePath = path.join(templatesDir, 'ModuleClassnamesTrait.php.tpl');
const stylesTraitTemplatePath = path.join(templatesDir, 'ModuleStylesTrait.php.tpl');
const scriptDataTraitTemplatePath = path.join(templatesDir, 'ModuleScriptDataTrait.php.tpl');

/** Write staged output, retaining any previously identified project override. */
function safeWriteFile(filePath, data) {
  if (typeof data !== 'string') {
    throw new Error(`Cannot write ${filePath}: expected string content, received ${typeof data}`);
  }
  const [moduleName, ...parts] = path.relative(outputBaseDir, filePath).split(path.sep);
  const preserved = preservedByModule[moduleName]?.[parts.join(path.sep)];
  fs.writeFileSync(filePath, preserved ?? data);
}

const isSingleComponent = fs.existsSync(path.join(sourcePath, 'attributes.json'));
const componentDirs = isSingleComponent
  ? [sourcePath]
  : fs
      .readdirSync(sourcePath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(sourcePath, entry.name))
      .filter((dir) => fs.existsSync(path.join(dir, 'attributes.json')));

if (componentDirs.length === 0) {
  console.warn(`No components with attributes.json found in ${sourcePath}`);
  process.exit(0);
}

/** Collect explicit project overrides before generating replacement files in staging. */
function readPreservedFiles(moduleDir) {
  const preserved = {};
  if (!fs.existsSync(moduleDir)) return preserved;

  const customFileCandidates = [
    path.join('ModuleTrait', 'RenderCallbackTrait.php'),
    path.join('ModuleTrait', 'ModuleClassnamesTrait.php'),
    path.join('ModuleTrait', 'ModuleStylesTrait.php'),
    path.join('ModuleTrait', 'ModuleScriptDataTrait.php'),
    'module-classnames.js',
    'module-styles.jsx',
    'module-script-data.jsx',
    'index.js',
    `${path.basename(moduleDir)}.php`,
  ];
  /** Collect trait files that may contain project overrides. */
  const collectTraits = (directory) => {
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) collectTraits(file);
      else if (entry.isFile()) customFileCandidates.push(path.relative(moduleDir, file));
    }
  };
  collectTraits(path.join(moduleDir, 'ModuleTrait'));

  new Set(customFileCandidates).forEach((relPath) => {
    const fullPath = path.join(moduleDir, relPath);
    if (fs.existsSync(fullPath)) {
      if (fs.lstatSync(fullPath).isSymbolicLink()) throw new Error(`Customized export file must not be a symlink: ${fullPath}`);
      const content = fs.readFileSync(fullPath, 'utf8');
      if (!content.startsWith('// Auto-generated by scripts/storybook-to-divi.js') &&
          !content.startsWith('<?php\n// Auto-generated by scripts/storybook-to-divi.js')) {
        preserved[relPath] = content;
      }
    }
  });

  return preserved;
}

const preservedByModule = {};
componentDirs.forEach((componentDir) => {
  const pascalModuleName = toPascalCase(path.basename(componentDir));
  preservedByModule[pascalModuleName] = readPreservedFiles(
    path.join(outputBaseDir, pascalModuleName)
  );
  for (const relative of Object.keys(preservedByModule[pascalModuleName])) {
    customFiles.add(`${pascalModuleName}/${relative.split(path.sep).join('/')}`);
  }
});

// Preserve the shared module base across rebuilds.
const existingBaseModulePath = path.join(outputBaseDir, 'utils', 'Module.php');
const preservedBaseModule = fs.existsSync(existingBaseModulePath)
  ? fs.readFileSync(existingBaseModulePath, 'utf8')
  : null;

outputBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-divi-export-'));
const stageDir = outputBaseDir;
process.once('exit', () => fs.rmSync(stageDir, { recursive: true, force: true }));
const utilsDir = path.join(outputBaseDir, 'utils');
const baseModuleOutputPath = path.join(utilsDir, 'Module.php');

fs.mkdirSync(utilsDir, { recursive: true });
if (preservedBaseModule !== null) {
  safeWriteFile(baseModuleOutputPath, preservedBaseModule);
} else {
  const baseModuleOutput = renderTemplate(baseModuleTemplatePath, {
    __PHP_NAMESPACE__: phpNamespace,
  });
  if (baseModuleOutput) {
    safeWriteFile(baseModuleOutputPath, baseModuleOutput);
    console.log(`Scaffolded base module class at ${baseModuleOutputPath}`);
  } else {
    console.warn(`Missing template: ${baseModuleTemplatePath}`);
  }
}

/** Normalize component class-name metadata for Divi code generation. */
function normalizeClassnameRules(rawRules, defaultAttrPath = null) {
  if (!rawRules) return [];
  const list = Array.isArray(rawRules) ? rawRules : [rawRules];
  return list
    .map((entry) => {
      if (typeof entry === 'string') {
        return { class: entry };
      }
      if (!entry || typeof entry !== 'object') {
        return null;
      }
      const attr = entry.attr || defaultAttrPath || null;
      if (!attr && !entry.class) {
        return null;
      }
      return {
        ...(attr ? { attr } : {}),
        ...(entry.subPath ? { subPath: entry.subPath } : {}),
        ...(entry.asBoolean ? { asBoolean: true } : {}),
        ...(entry.when !== undefined ? { when: entry.when } : {}),
        ...(entry.notWhen !== undefined ? { notWhen: entry.notWhen } : {}),
        ...(entry.isEmpty !== undefined ? { isEmpty: entry.isEmpty } : {}),
        ...(entry.isNotEmpty !== undefined ? { isNotEmpty: entry.isNotEmpty } : {}),
        ...(entry.includes !== undefined ? { includes: entry.includes } : {}),
        ...(entry.all !== undefined ? { all: entry.all } : {}),
        ...(entry.any !== undefined ? { any: entry.any } : {}),
        ...(entry.template ? { template: entry.template } : {}),
        ...(entry.class ? { class: entry.class } : {}),
      };
    })
    .filter(Boolean);
}

const exportedModules = [];

componentDirs.forEach((componentDir) => {
  const componentName = path.basename(componentDir);
  const pascalModuleName = toPascalCase(componentName);
  const exportConstName = `${jsNamespace}Module${pascalModuleName}`;
  const exportMetadataName = `${jsNamespace}Module${pascalModuleName}Metadata`;
  const slug = componentName.toLowerCase();
  const snakeName = toSnakeCase(componentName);
  const shortcodeName = `et_pb_ca_${snakeName}`;
  const formattedTitle = toTitleCase(componentName);
  const formattedTitles = pluralizeTitle(formattedTitle);
  const outputDir = path.join(outputBaseDir, pascalModuleName);
  const settingsDir = path.join(outputDir, 'Settings');
  const moduleTraitDir = path.join(outputDir, 'ModuleTrait');
  const preservedFiles = preservedByModule[pascalModuleName] || {};

  const rawAttributes = JSON.parse(
    fs.readFileSync(path.join(componentDir, 'attributes.json'), 'utf8')
  );
  const rootAttrsConfig =
    rawAttributes.attrs && typeof rawAttributes.attrs === 'object' && !Array.isArray(rawAttributes.attrs)
      ? rawAttributes.attrs
      : {};
  if (rootAttrsConfig.active !== undefined && typeof rootAttrsConfig.active !== 'boolean') {
    throw new Error(`Root attrs.active must be a boolean in ${path.join(componentDir, 'attributes.json')}.`);
  }
  if (rootAttrsConfig.d4 !== undefined && typeof rootAttrsConfig.d4 !== 'string') {
    throw new Error(`Root attrs.d4 must be a string in ${path.join(componentDir, 'attributes.json')}.`);
  }
  const { module: _ignoredModule, attrs: _ignoredAttrs, ...attributes } = rawAttributes;

  const defaultsPath = path.join(componentDir, 'default-attributes.json');
  const defaultAttributes = fs.existsSync(defaultsPath)
    ? JSON.parse(fs.readFileSync(defaultsPath, 'utf8'))
    : {};

  const allKeys = Array.from(
    new Set([...Object.keys(defaultAttributes), ...Object.keys(attributes)])
  ).filter((key) => key !== 'module' && key !== 'attrs');

  const prefixCounts = buildPrefixCounts(allKeys, componentName);
  const groupContext = { componentName, prefixCounts };

  const diviAttributes = {
    module: structuredClone(baseModuleAttribute),
  };

  if (typeof rootAttrsConfig.id === 'string') {
    diviAttributes.id = {
      type: 'string',
      default: rootAttrsConfig.id,
    };
  }

  const diviDefaults = {};
  const editPropLines = [];
  const extractDescriptors = [];
  const mappedEntries = [];
  const attrPathMap = {};
  const classnameRules = [];

  // Track group creation order and per-group field priority counters
  const orderedGroupSlugs = [];
  /** Preserve the first-seen order of settings groups. */
  const registerGroupOrder = (slugName) => {
    if (slugName && !orderedGroupSlugs.includes(slugName)) {
      orderedGroupSlugs.push(slugName);
    }
  };
  const groupFieldPriorities = {};
  /** Use an explicit priority or allocate the next position in a group. */
  const nextFieldPriority = (groupSlug, explicitPriority) => {
    if (typeof explicitPriority === 'number') {
      return explicitPriority;
    }
    const key = groupSlug || 'mainSettings';
    groupFieldPriorities[key] = (groupFieldPriorities[key] || 0) + 1;
    return groupFieldPriorities[key];
  };

  allKeys.forEach((key) => {
    const attrMeta = attributes[key] || {};
    const mapped = mapAttribute(
      key,
      attrMeta,
      defaultAttributes,
      allKeys,
      attributes,
      groupContext
    );
    mappedEntries.push(mapped);
    attrPathMap[key] = mapped;

    const { targetAttr, settingSection, settingKey, item, defaultEntry, directSettingValue } = mapped;

    if (item && item.groupSlug) {
      registerGroupOrder(item.groupSlug);
    } else if (mapped.groupName && getGroupPanel(mapped.groupName) !== 'design') {
      registerGroupOrder(mapped.groupName);
    }

    const itemWithPriority = item
      ? {
          ...item,
          priority: nextFieldPriority(item.groupSlug, attrMeta.divi?.priority),
        }
      : undefined;

    if (!diviAttributes[targetAttr]) {
      diviAttributes[targetAttr] = {
        type: 'object',
        selector: '{{selector}}',
        childrenSanitizer: 'et_core_esc_previously',
        settings: {},
      };
    }

    const attrNodeConfig =
      attrMeta.attrs && typeof attrMeta.attrs === 'object' && !Array.isArray(attrMeta.attrs)
        ? attrMeta.attrs
        : {};

    if (typeof attrNodeConfig.id === 'string') {
      diviAttributes[targetAttr].id = attrNodeConfig.id;
    }

    const inferredAttrPath = mapped.attrModeBase
      ? mapped.attrModeBase.replace(/\?\./g, '.')
      : `${targetAttr}.${settingSection}`;
    const rawAttrClassnames = attrNodeConfig.classnames ?? attrMeta.divi?.classnames ?? attrMeta.classnames;
    if (rawAttrClassnames) {
      classnameRules.push(...normalizeClassnameRules(rawAttrClassnames, inferredAttrPath).map((rule) =>
        rule.attr ? {
          ...rule,
          ...(mapped.attrSubPath ? { subPath: mapped.attrSubPath } : {}),
          ...(mapped.asBoolean ? { asBoolean: true } : {}),
        } : rule
      ));
    }

    if (settingKey) {
      const existingSection = diviAttributes[targetAttr].settings[settingSection] || {};
      const existingSubEntry = existingSection[settingKey] || {};
      const nextSubEntry = directSettingValue !== undefined
        ? deepMerge(existingSubEntry, directSettingValue)
        : { item: itemWithPriority };

      diviAttributes[targetAttr].settings[settingSection] = {
        ...existingSection,
        [settingKey]: nextSubEntry,
      };
    } else {
      diviAttributes[targetAttr].settings[settingSection] = { item: itemWithPriority };
    }

    if (defaultEntry !== undefined) {
      diviDefaults[targetAttr] = deepMerge(diviDefaults[targetAttr] || {}, defaultEntry);
    }

    editPropLines.push(mapped.editProp);
    extractDescriptors.push({
      key,
      segments: mapped.extractSegments,
      fallback: mapped.extractFallback,
      asBoolean: Boolean(mapped.asBoolean),
    });
  });

  const rootRules = Array.isArray(rootAttrsConfig.classnames)
    ? rootAttrsConfig.classnames
    : rootAttrsConfig.classnames ? [rootAttrsConfig.classnames] : [];
  classnameRules.unshift(...rootRules.flatMap((rule) => {
    if (typeof rule === 'string') return normalizeClassnameRules(rule);
    const mapped = attrPathMap[rule.attr];
    if (!mapped) throw new Error(`Unknown root classname attribute "${rule.attr}" in ${componentDir}.`);
    const attr = mapped.attrModeBase.replace(/\?\./g, '.');
    return normalizeClassnameRules({
      ...rule,
      attr,
      subPath: mapped.attrSubPath,
      asBoolean: Boolean(mapped.asBoolean),
    });
  }));

  const projectAttributes = readProjectAttributes(resolveProjectOptions(projectOptions).rootDir);
  for (const rule of classnameRules) {
    const group = conditionGroup(rule);
    if (!group) continue;
    rule[group] = rule[group].map((condition) => {
      if (condition.source === 'project') {
        return { ...condition, projectValue: getProjectValue(projectAttributes, condition.attr) };
      }
      const mapped = attrPathMap[condition.attr];
      if (!mapped) throw new Error(`Unknown classname condition attribute "${condition.attr}" in ${componentDir}.`);
      return {
        ...condition,
        attr: mapped.attrModeBase.replace(/\?\./g, '.'),
        ...(mapped.attrSubPath ? { subPath: mapped.attrSubPath } : {}),
        ...(mapped.asBoolean ? { asBoolean: true } : {}),
      };
    });
  }

  // Collect conditional visibility rules from `if` declarations in attributes.json
  const contentConditions = [];
  const designConditions = [];

  mappedEntries.forEach((mapped) => {
    const meta = attributes[mapped.key] || {};
    if (!meta.if) return;

    const condition = resolveConditionMeta(meta.if, attrPathMap);
    if (!condition) return;

    const conditionalEntry = {
      ...mapped,
      condition,
    };

    if (mapped.panel === 'design') {
      designConditions.push(conditionalEntry);
    } else {
      contentConditions.push(conditionalEntry);
    }
  });

  const hasContentSettings = contentConditions.length > 0;
  const hasDesignSettings = designConditions.length > 0;

  // Assign groupType to each attribute's settings sections (excluding decoration)
  Object.entries(diviAttributes).forEach(([attrKey, attrDef]) => {
    if (attrKey === 'module' || attrKey === 'id' || !attrDef.settings) return;

    Object.entries(attrDef.settings).forEach(([sectionKey, sectionVal]) => {
      if (!sectionVal || typeof sectionVal !== 'object' || sectionKey === 'decoration') return;

      if (sectionKey === 'advanced') {
        const updatedAdvanced = {};
        Object.entries(sectionVal).forEach(([subKey, subVal]) => {
          if (!subVal || typeof subVal !== 'object') {
            updatedAdvanced[subKey] = subVal;
            return;
          }

          if ('items' in subVal && subVal.items && typeof subVal.items === 'object') {
            const subItemCount = Object.keys(subVal.items).length;
            updatedAdvanced[subKey] = {
              groupType: subItemCount > 1 ? 'group-items' : 'group-item',
              ...subVal,
            };
          } else if ('item' in subVal) {
            updatedAdvanced[subKey] = {
              groupType: 'group-item',
              ...subVal,
            };
          } else {
            updatedAdvanced[subKey] = subVal;
          }
        });
        attrDef.settings.advanced = updatedAdvanced;
        return;
      }

      if ('item' in sectionVal) {
        attrDef.settings[sectionKey] = {
          groupType: 'group-item',
          ...sectionVal,
        };
        return;
      }

      const entryKeys = Object.keys(sectionVal).filter((k) => k !== 'groupType' && k !== 'items');
      const count = entryKeys.length;
      if (count === 0) return;

      if (count === 1) {
        const singleSubKey = entryKeys[0];
        const singleSubVal = sectionVal[singleSubKey];
        attrDef.settings[sectionKey] = {
          groupType: 'group-item',
          [singleSubKey]: singleSubVal,
        };
      } else {
        const items = {};
        entryKeys.forEach((subKey) => {
          const subVal = sectionVal[subKey];
          items[subKey] = subVal && typeof subVal === 'object' && 'item' in subVal
            ? subVal.item
            : subVal;
        });
        attrDef.settings[sectionKey] = {
          groupType: 'group-items',
          items,
        };
      }
    });
  });

  const settingsGroups = buildSettingsGroups(diviAttributes, orderedGroupSlugs);

  const moduleJson = {
    name: `${moduleNamespace}/${slug}`,
    ...(rootAttrsConfig.d4 !== undefined ? { d4Shortcode: rootAttrsConfig.d4 } : {}),
    title: formattedTitle,
    titles: formattedTitles,
    moduleIcon: `${moduleNamespace}/module-logo`,
    moduleClassName: shortcodeName,
    moduleOrderClassName: shortcodeName,
    category: 'module',
    ...(rootAttrsConfig.active !== undefined ? { active: rootAttrsConfig.active } : {}),
    ...(Object.keys(settingsGroups).length > 0
      ? { settings: { groups: settingsGroups } }
      : {}),
    attributes: diviAttributes,
  };

  const conversionOutlineData = buildConversionOutlineData(mappedEntries, attributes);
  const decoratedElements = getDecoratedElementNames(diviAttributes);

  const jsxFile = resolveJsxEntry(componentDir, componentName, slug);
  const sourceJsxPath = path.join(componentDir, jsxFile);
  const componentImportLine = buildComponentImportStatement(
    sourceJsxPath,
    pascalModuleName,
    jsxFile
  );

  const editJsx = buildEditJsx({
    componentImportLine,
    pascalModuleName,
    editPropLines,
    decoratedElements,
  });

  const moduleIndexJs = buildModuleIndexJs({
    exportConstName,
    exportMetadataName,
    hasContentSettings,
    hasDesignSettings,
    hasStyles: fs.existsSync(path.join(componentDir, 'styles.scss')),
  });

  const generatedClassnamesResult = buildModuleClassnamesJs(classnameRules);
  const generatedClassnamesJs =
    typeof generatedClassnamesResult === 'string'
      ? generatedClassnamesResult
      : generatedClassnamesResult?.js || '';
  const generatedClassnamesPhp = buildPhpClassnameSnippets(classnameRules);

  const generatedStylesResult = buildModuleStylesJs(decoratedElements);
  const generatedStylesJsx =
    typeof generatedStylesResult === 'string'
      ? generatedStylesResult
      : generatedStylesResult?.js || generatedStylesResult?.jsx || '';

  const generatedScriptDataResult = buildModuleScriptDataJs();
  const generatedScriptDataJsx =
    typeof generatedScriptDataResult === 'string'
      ? generatedScriptDataResult
      : generatedScriptDataResult?.js || generatedScriptDataResult?.jsx || '';

  const templateReplacements = {
    __PHP_NAMESPACE__: phpNamespace,
    __PHP_CONST_PREFIX__: phpConstPrefix,
    __COMPONENT_NAME__: pascalModuleName,
    __MODULE_SLUG__: slug,
    __SHORTCODE_NAME__: shortcodeName,
    __PROP_EXTRACTIONS_JSON__: JSON.stringify(extractDescriptors).replace(/\\/g, '\\\\').replace(/'/g, "\\'"),
    __ALL_KEYS_JSON__: JSON.stringify(allKeys).replace(/\\/g, '\\\\').replace(/'/g, "\\'"),
    __PHP_CUSTOM_CLASSNAMES__: generatedClassnamesPhp,
    __ELEMENT_STYLES_PHP__: buildPhpElementStylesSnippet(decoratedElements) || '',
  };

  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(moduleTraitDir, { recursive: true });
  safeWriteFile(path.join(outputDir, 'module.json'), JSON.stringify(moduleJson, null, 2));
  safeWriteFile(
    path.join(outputDir, 'module-default-render-attributes.json'),
    JSON.stringify(diviDefaults, null, 2)
  );
  safeWriteFile(
    path.join(outputDir, 'conversion-outline.json'),
    formatConversionOutlineJson(conversionOutlineData)
  );
  safeWriteFile(path.join(outputDir, 'edit.jsx'), editJsx);
  safeWriteFile(path.join(outputDir, 'index.js'), moduleIndexJs);

  // Write or preserve module-classnames.js
  const customSourceClassnamesPath = path.join(componentDir, 'module-classnames.js');
  const classnamesJsOutputPath = path.join(outputDir, 'module-classnames.js');
  if (fs.existsSync(customSourceClassnamesPath)) {
    customFiles.add(`${pascalModuleName}/module-classnames.js`);
    sourceOverrides.add(`${pascalModuleName}/module-classnames.js`);
    fs.copyFileSync(customSourceClassnamesPath, classnamesJsOutputPath);
  } else if (preservedFiles['module-classnames.js']) {
    safeWriteFile(classnamesJsOutputPath, preservedFiles['module-classnames.js']);
  } else if (generatedClassnamesJs) {
    safeWriteFile(classnamesJsOutputPath, generatedClassnamesJs);
  }

  // Write or preserve module-styles.jsx
  const customSourceStylesPath = path.join(componentDir, 'module-styles.jsx');
  const stylesJsxOutputPath = path.join(outputDir, 'module-styles.jsx');
  if (fs.existsSync(customSourceStylesPath)) {
    customFiles.add(`${pascalModuleName}/module-styles.jsx`);
    sourceOverrides.add(`${pascalModuleName}/module-styles.jsx`);
    fs.copyFileSync(customSourceStylesPath, stylesJsxOutputPath);
  } else if (preservedFiles['module-styles.jsx']) {
    safeWriteFile(stylesJsxOutputPath, preservedFiles['module-styles.jsx']);
  } else if (generatedStylesJsx) {
    safeWriteFile(stylesJsxOutputPath, generatedStylesJsx);
  }

  // Write or preserve module-script-data.jsx
  const customSourceScriptDataPath = path.join(componentDir, 'module-script-data.jsx');
  const scriptDataJsxOutputPath = path.join(outputDir, 'module-script-data.jsx');
  if (fs.existsSync(customSourceScriptDataPath)) {
    customFiles.add(`${pascalModuleName}/module-script-data.jsx`);
    sourceOverrides.add(`${pascalModuleName}/module-script-data.jsx`);
    fs.copyFileSync(customSourceScriptDataPath, scriptDataJsxOutputPath);
  } else if (preservedFiles['module-script-data.jsx']) {
    safeWriteFile(scriptDataJsxOutputPath, preservedFiles['module-script-data.jsx']);
  } else if (generatedScriptDataJsx) {
    safeWriteFile(scriptDataJsxOutputPath, generatedScriptDataJsx);
  }

  const moduleClassFileName = `${pascalModuleName}.php`;
  const moduleOutput = renderTemplate(moduleTemplatePath, templateReplacements);
  if (moduleOutput) {
    safeWriteFile(path.join(outputDir, moduleClassFileName), moduleOutput);
  } else {
    console.warn(`Missing template: ${moduleTemplatePath}`);
  }

  const extractedPropsOutput = renderTemplate(extractedPropsTemplatePath, templateReplacements);
  if (extractedPropsOutput) {
    safeWriteFile(path.join(moduleTraitDir, 'ExtractedPropsTrait.php'), extractedPropsOutput);
  } else {
    console.warn(`Missing template: ${extractedPropsTemplatePath}`);
  }

  if (hasContentSettings || hasDesignSettings) {
    fs.mkdirSync(settingsDir, { recursive: true });
  }

  if (hasContentSettings) {
    const contentJsx = buildPanelSettingsFile('SettingsContent', contentConditions, diviAttributes);
    safeWriteFile(path.join(settingsDir, 'content.jsx'), contentJsx);
  }

  if (hasDesignSettings) {
    const designJsx = buildPanelSettingsFile('SettingsDesign', designConditions, diviAttributes);
    safeWriteFile(path.join(settingsDir, 'design.jsx'), designJsx);
  }

  // Write or preserve RenderCallbackTrait.php (compiled from component .html / .jsx when available)
  const customSourceRenderPath = path.join(componentDir, 'RenderCallbackTrait.php');
  const renderTraitRelPath = path.join('ModuleTrait', 'RenderCallbackTrait.php');
  const renderTraitPath = path.join(outputDir, renderTraitRelPath);
  if (fs.existsSync(customSourceRenderPath)) {
    customFiles.add(`${pascalModuleName}/${renderTraitRelPath.split(path.sep).join('/')}`);
    sourceOverrides.add(`${pascalModuleName}/${renderTraitRelPath.split(path.sep).join('/')}`);
    fs.copyFileSync(customSourceRenderPath, renderTraitPath);
  } else if (preservedFiles[renderTraitRelPath]) {
    safeWriteFile(renderTraitPath, preservedFiles[renderTraitRelPath]);
  } else {
    const compiledRenderOutput = buildRenderCallbackPhp({
      phpNamespace,
      pascalModuleName,
      componentDir,
      componentName,
      slug,
      jsxFile,
      allKeys,
      attributes,
      mappedEntries,
      decoratedElements,
      projectAttributes: readProjectAttributes(resolveProjectOptions(projectOptions).rootDir),
      componentRoots: resolveProjectOptions(projectOptions).roots,
    });
    if (compiledRenderOutput) {
      safeWriteFile(renderTraitPath, compiledRenderOutput);
    }
  }

  // Write or preserve ModuleClassnamesTrait.php
  const classnamesTraitRelPath = path.join('ModuleTrait', 'ModuleClassnamesTrait.php');
  const classnamesTraitPath = path.join(outputDir, classnamesTraitRelPath);
  if (preservedFiles[classnamesTraitRelPath]) {
    safeWriteFile(classnamesTraitPath, preservedFiles[classnamesTraitRelPath]);
  } else {
    const classnamesTraitOutput = renderTemplate(classnamesTraitTemplatePath, templateReplacements);
    if (classnamesTraitOutput) {
      safeWriteFile(classnamesTraitPath, classnamesTraitOutput);
    } else {
      console.warn(`Missing template: ${classnamesTraitTemplatePath}`);
    }
  }

  // Write or preserve ModuleStylesTrait.php
  const stylesTraitRelPath = path.join('ModuleTrait', 'ModuleStylesTrait.php');
  const stylesTraitPath = path.join(outputDir, stylesTraitRelPath);
  if (preservedFiles[stylesTraitRelPath]) {
    safeWriteFile(stylesTraitPath, preservedFiles[stylesTraitRelPath]);
  } else {
    const stylesTraitOutput = renderTemplate(stylesTraitTemplatePath, templateReplacements);
    if (stylesTraitOutput) {
      safeWriteFile(stylesTraitPath, stylesTraitOutput);
    } else {
      console.warn(`Missing template: ${stylesTraitTemplatePath}`);
    }
  }

  // Write or preserve ModuleScriptDataTrait.php
  const scriptDataTraitRelPath = path.join('ModuleTrait', 'ModuleScriptDataTrait.php');
  const scriptDataTraitPath = path.join(outputDir, scriptDataTraitRelPath);
  if (preservedFiles[scriptDataTraitRelPath]) {
    safeWriteFile(scriptDataTraitPath, preservedFiles[scriptDataTraitRelPath]);
  } else {
    const scriptDataTraitOutput = renderTemplate(scriptDataTraitTemplatePath, templateReplacements);
    if (scriptDataTraitOutput) {
      safeWriteFile(scriptDataTraitPath, scriptDataTraitOutput);
    } else {
      console.warn(`Missing template: ${scriptDataTraitTemplatePath}`);
    }
  }

  if (fs.existsSync(sourceJsxPath)) copyComponentFiles(componentDir, outputDir, jsxFile, {
    sharedStylesRoot: path.join(resolveProjectOptions(projectOptions).srcDir, 'styles'),
    sharedStyles,
    richTextKeys: Object.keys(attributes).filter((key) => attributes[key]?.divi?.type === 'richtext'),
    componentRoots: resolveProjectOptions(projectOptions).roots,
  });
  else {
    throw new Error(`Missing component JSX file: ${sourceJsxPath}`);
  }

  exportedModules.push({
    slug,
    pascalModuleName,
    exportConstName,
    exportMetadataName,
    phpClassName: `${phpNamespace}\\Modules\\${pascalModuleName}\\${pascalModuleName}`,
  });
  console.log(`Generated "${moduleNamespace}/${slug}"`);
});

if (!isSingleComponent && exportedModules.length > 0) {
  const hookNamespace = `${jsNamespace}DiviExtension`;
  const moduleImports = exportedModules.map(
    ({ pascalModuleName, exportConstName, exportMetadataName }) =>
      `import { ${exportConstName}, ${exportMetadataName} } from './${pascalModuleName}/index.js';`
  );
  const registerCalls = exportedModules.map(
    ({ exportConstName, exportMetadataName }) =>
      `    registerModule(${exportMetadataName}, ${exportConstName});`
  );

  const modulesLoaderJs = [
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    "import { addAction } from '@wordpress/hooks';",
    "import { registerModule } from '@divi/module-library';",
    ...moduleImports,
    '',
    '// Wait for Divi to register its module library store before registering modules.',
    'addAction(',
    "  'divi.moduleLibrary.registerModuleLibraryStore.after',",
    `  '${hookNamespace}',`,
    '  () => {',
    ...registerCalls,
    '  }',
    ');',
    '',
  ].join('\n');

  safeWriteFile(path.join(outputBaseDir, 'modules.js'), modulesLoaderJs);
  console.log(`Updated module registration at ${path.join(outputBaseDir, 'modules.js')}`);

  const moduleClasses = exportedModules.map(({ phpClassName }) => phpClassName);
  const modulesLoaderOutput = renderTemplate(modulesLoaderTemplatePath, {
    __PHP_NAMESPACE__: phpNamespace,
    __MODULE_CLASSES_JSON__: JSON.stringify(moduleClasses).replace(/\\/g, '\\\\'),
  });
  if (modulesLoaderOutput) {
    safeWriteFile(path.join(outputBaseDir, 'modules.php'), modulesLoaderOutput);
    console.log(`Updated PHP module loader at ${path.join(outputBaseDir, 'modules.php')}`);
  } else {
    console.warn(`Missing template: ${modulesLoaderTemplatePath}`);
  }
}

const projectDirectory = getExportProjectDirectory(destinationBaseDir);
publishExport(stageDir, destinationBaseDir, {
  clean: cleanFlag,
  single: isSingleComponent,
  moduleNames: exportedModules.map(({ pascalModuleName }) => pascalModuleName),
  customFiles,
  sourceOverrides,
  sharedStyles,
  entryPoint: isSingleComponent ? undefined : [
    '// Auto-generated by scripts/storybook-to-divi.js — safe to overwrite',
    'import "./styles/builder.scss";',
    `import ${JSON.stringify(`./${path.basename(destinationBaseDir)}/modules.js`)};`,
    '',
  ].join('\n'),
  webpackConfig: isSingleComponent ? undefined : fs.readFileSync(
    path.join(templatesDir, 'webpack.divi.config.js.tpl'), 'utf8'
  ).replace('__BUILDER_ENTRY__', JSON.stringify(
    `./${path.relative(projectDirectory, path.join(path.dirname(destinationBaseDir), 'index.js')).split(path.sep).join('/')}`
  )),
});
console.log(`Exported ${exportedModules.length} module(s) to ${destinationBaseDir}`);

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import * as sass from 'sass';
import { viteFinal } from '../src/vite.js';
import { addNestedRule, addRule, parseStyles, removeRule, updateRule, validateSelector } from '../src/addons/scss-builder/model.js';
import { compilePreview, registerScssMiddleware } from '../src/utils/scssApi.js';
import { SCSS_PREVIEW_EVENT, SCSS_PREVIEW_CLEAR_EVENT, SCSS_PREVIEW_READY_EVENT } from '@caweb/storybook/addons/shared/events.js';

test('story changes load only a matching or explicitly configured SCSS directory', async () => {
  const { parseAsync } = await import('@babel/core');
  const formSource = fs.readFileSync(new URL('../src/addons/attribute-builder/formModel.js', import.meta.url), 'utf8');
  const config = fs.readFileSync(new URL('../src/addons/attribute-builder/builder.json', import.meta.url), 'utf8');
  const moduleSource = formSource.replace("import builderConfig from './builder.json';", `const builderConfig = ${config};`)
    .replace("'../../utils/interpolation.js'", JSON.stringify(new URL('../src/utils/interpolation.js', import.meta.url).href));
  const { guessDirFromTitle } = await import(`data:text/javascript,${encodeURIComponent(moduleSource)}`);
  const source = fs.readFileSync(new URL('../src/addons/scss-builder/index.jsx', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const panel = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'ScssBuilderPanel');
  const targetDir = panel.body.body.flatMap((node) => node.declarations || [])
    .find((declaration) => declaration.id.name === 'targetDir')?.init;
  assert.ok(targetDir, 'SCSS target directory must be derived from story metadata');
  const resolveTargetDir = Function('attributeTarget', 'storyTitle', 'guessDirFromTitle',
    `return ${source.slice(targetDir.start, targetDir.end)};`);
  const effect = panel.body.body.find((node) => node.type === 'ExpressionStatement' &&
    node.expression.type === 'CallExpression' && node.expression.callee.name === 'useEffect' &&
    source.slice(node.start, node.end).includes('setComponentDir(dir)'));
  assert.ok(effect, 'SCSS directory selection effect must exist');
  const runEffect = Function(
    'useEffect', 'storyTitle', 'storyId', 'targetDir', 'setComponentDir', 'setLoadedDir',
    'setSource', 'setSaved', 'setRevision', 'setSelected', 'setBusy', 'setStatus', 'load', 'loadSequence',
    source.slice(effect.start, effect.end),
  );
  const previous = globalThis.__CAWEB_STORYBOOK_OPTIONS__;
  try {
    for (const [title, options, expected, target] of [
      ['Settings', undefined, ''],
      ['Typography/Color Schemes', undefined, ''],
      ['Components/Deprecated/Card', undefined, 'src/components/card'],
      ['Semantics/Header/Navigation', undefined, 'src/semantics/header/navigation'],
      ['Settings', { defaultDirs: { scss: 'src/components/panel' } }, 'src/components/panel'],
      ['Components/Card', undefined, 'src/components/other', { scope: 'component', componentDir: 'src/components/other' }],
    ]) {
      globalThis.__CAWEB_STORYBOOK_OPTIONS__ = options;
      const updates = {};
      const loads = [];
      const sequence = { current: 1 };
      let cleanup;
      const directory = resolveTargetDir(target, title, guessDirFromTitle);
      runEffect(
        (callback) => { cleanup = callback(); }, title, 'story', directory,
        (value) => { updates.directory = value; }, (value) => { updates.loaded = value; },
        (value) => { updates.source = value; }, (value) => { updates.saved = value; },
        (value) => { updates.revision = value; }, (value) => { updates.selected = value; },
        (value) => { updates.busy = value; }, (value) => { updates.status = value; },
        (dir) => loads.push(dir), sequence,
      );
      assert.equal(updates.directory, expected, title);
      assert.deepEqual(loads, expected ? [expected] : [], title);
      assert.deepEqual([updates.loaded, updates.source, updates.saved, updates.revision, updates.selected], ['', '', '', '', -1]);
      if (!expected) {
        assert.equal(updates.busy, false);
        assert.match(updates.status, /Enter a directory and select Load/);
      }
      cleanup();
      assert.equal(sequence.current, 2);
    }
  } finally {
    if (previous === undefined) delete globalThis.__CAWEB_STORYBOOK_OPTIONS__;
    else globalThis.__CAWEB_STORYBOOK_OPTIONS__ = previous;
  }
});

test('selector validation rejects malformed syntax before structured changes and preserves supported SCSS selectors', () => {
  const source = '.card { color: red; }';
  const parent = parseStyles(source)[0];
  for (const selector of ['.card >', '& >', '.card,, .title', '[broken', '.foo..bar', '???',
    '.card { color: blue; }', ':is(.card, .title >)', ':not()', 'button&']) {
    assert.match(validateSelector(selector), /Invalid selector/);
    assert.throws(() => addRule(source, selector, [], 'caweb-card'), /Invalid selector/);
    assert.throws(() => addNestedRule(source, parent.offset, selector, [], 'caweb-card'), /Invalid selector/);
    assert.throws(() => updateRule(source, parent.offset, selector, parent.declarations, 'caweb-card'), /Invalid selector/);
  }
  for (const selector of ['&.center', '> [class*="ca-gov-icon-"]', '.card, .title',
    ':is(.card, .title)', ':host', ':nth-child(2n + 1)', '.\\31 23', '%card', ".#{'card'} .title",
    '.card /* note */ .title', '&-title']) {
    assert.equal(validateSelector(selector), null, selector);
  }
});

test('structured edits preserve imports, nesting, comments, variables, and existing markers', () => {
  const source = "@import 'core';\n\n// scss-docs-start card\n.card {\n  $local: 1;\n  color: red;\n  // hover note\n  &:hover { color: blue; }\n}\n// scss-docs-end card\n";
  const rules = parseStyles(source);
  assert.equal(rules.length, 2);
  const result = updateRule(source, rules[1].offset, '&:focus', [{ ...rules[1].declarations[0], value: 'green' }], 'caweb-card');
  assert.equal(result, source.replace('&:hover { color: blue;', '&:focus { color: green;'));
});

test('generated rule comments remain inside docs markers, follow selector edits, and are removed with rules', () => {
  const source = addRule('', '.card .title:hover', [{ property: 'color', value: 'red' }], 'caweb-card');
  assert.match(source, /^\/\/ scss-docs-start caweb-card-title-hover\n\/\/ Styles for \.card\.\n/);
  assert.match(source, /  \/\/ Styles for \.title\.\n  \.title/);
  assert.match(source, /    \/\/ Styles for &:hover\.\n    &:hover/);
  const selected = parseStyles(source).at(-1);
  const updated = updateRule(source, selected.offset, '&:focus', selected.declarations, 'caweb-card');
  assert.match(updated, /\/\/ Styles for &:focus\.\n    &:focus/);
  assert.doesNotMatch(updated, /Styles for &:hover/);
  assert.equal(sass.compileString(updated).css, sass.compileString('.card .title:focus { color: red; }').css);
  const current = parseStyles(updated).at(-1);
  assert.equal(updateRule(updated, current.offset, current.selector, current.declarations, 'caweb-card'), updated);
  const parent = parseStyles(updated)[0];
  const nested = addNestedRule(updated, parent.offset, '.footer', [{ property: 'display', value: 'flex' }], 'caweb-card');
  assert.match(nested, /  \/\/ Styles for \.footer\.\n  \.footer/);
  const removed = removeRule(nested, parseStyles(nested).find((rule) => rule.selector === '.footer').offset, 'caweb-card');
  assert.doesNotMatch(removed, /footer/);
  assert.equal(sass.compileString(removed).css, sass.compileString(updated).css);
});

test('existing explanatory rule comments are preserved without adding duplicate descriptions', () => {
  const source = '// scss-docs-start card\n.card {\n  // Keep headings centered.\n  .title { color: red; }\n}\n// scss-docs-end card\n';
  const rule = parseStyles(source)[1];
  const updated = updateRule(source, rule.offset, '.heading', rule.declarations, 'caweb-card');
  assert.equal(updated, source.replace('.title', '.heading'));
});

test('new and previously unmarked rules receive docs markers', () => {
  const source = '@import "core";\n\n.card { color: red; }\n';
  const rule = parseStyles(source)[0];
  const result = updateRule(source, rule.offset, '.card', [{ ...rule.declarations[0], value: 'blue' }], 'caweb-card');
  assert.match(result, /\/\/ scss-docs-start caweb-card-root\n\/\/ Styles for \.card\.\n\.card \{ color: blue; \}\n\/\/ scss-docs-end caweb-card-root/);
  const added = addRule(result, '.new', [{ property: 'display', value: 'grid' }], 'caweb-card');
  assert.match(added, /scss-docs-start caweb-card-new/);
  assert.throws(() => parseStyles('.broken {'), /Unclosed block/);
});

test('component-based section names avoid collisions without renaming existing markers', () => {
  const source = '// scss-docs-start caweb-profilebanner-root\n// scss-docs-end caweb-profilebanner-root\n' +
    '// scss-docs-start caweb-scss-builder-1\n.old {}\n// scss-docs-end caweb-scss-builder-1\n';
  const first = addRule(source, '.profilebanner', [], 'caweb-profilebanner');
  assert.ok(first.startsWith(source));
  assert.match(first, /scss-docs-start caweb-profilebanner-root-2\n\/\/ Styles for \.profilebanner\.\n\.profilebanner/);
  assert.match(first, /scss-docs-end caweb-profilebanner-root-2/);
  const second = addRule(first, '.profilebanner', [], 'caweb-profilebanner');
  assert.match(second, /scss-docs-start caweb-profilebanner-root-3/);
  const unrelated = '// scss-docs-start caweb-profilebanner-root-extra\n// scss-docs-end caweb-profilebanner-root-extra\n';
  assert.match(addRule(unrelated, '.profilebanner', [], 'caweb-profilebanner'),
    /scss-docs-start caweb-profilebanner-root\n\/\/ Styles for \.profilebanner\.\n\.profilebanner/);
  assert.throws(() => addRule('', '.profilebanner', [], ''), /section name is required/);
});

test('section descriptions follow selectors, states, and enclosing at-rules', () => {
  for (const [selector, prefix, expected] of [
    ['.profilebanner', 'caweb-profilebanner', 'root'],
    ['.profilebanner .title', 'caweb-profilebanner', 'title'],
    ['.profilebanner-title', 'caweb-profilebanner', 'title'],
    ['.profilebanner:hover', 'caweb-profilebanner', 'hover'],
    ['.profilebanner .title:focus-visible', 'caweb-profilebanner', 'title-focus-visible'],
    ['.profile-banner__title', 'caweb-profile-banner', 'title'],
    ['.card-body, .card-footer', 'caweb-card', 'body-footer'],
    ['[aria-expanded="true"]', 'caweb-card', 'aria-expanded-true'],
    ['*', 'caweb-card', 'root'],
  ]) {
    const result = addRule('', selector, [{ property: 'color', value: 'red' }], prefix);
    assert.ok(result.startsWith(`// scss-docs-start ${prefix}-${expected}\n`), result);
    assert.ok(result.endsWith(`// scss-docs-end ${prefix}-${expected}\n`), result);
    assert.equal(sass.compileString(result).css, sass.compileString(`${selector} { color: red; }`).css);
  }
  const source = '@media (min-width: 768px) {\n  .profilebanner { color: red; }\n}\n';
  const rule = parseStyles(source)[0];
  const result = updateRule(source, rule.offset, rule.selector,
    [{ ...rule.declarations[0], value: 'blue' }], 'caweb-profilebanner');
  assert.match(result, /scss-docs-start caweb-profilebanner-media-min-width-768px\n@media/);
  assert.match(result, /scss-docs-end caweb-profilebanner-media-min-width-768px/);
});

test('new rules use SCSS nesting without changing compiled selectors or declaration order', () => {
  for (const selector of [
    '.card .title',
    '.card > .title',
    '.card + .card .title',
    '.card ~ .card .title:hover::before',
    '.card:is(.wide, .narrow) > [data-label="a b"]:hover',
    '.card .title, .page .title',
    '.card /* selector note */ .title',
    ".#{'card'} .title",
  ]) {
    const result = addRule('', selector, [{ property: 'color', value: 'red', important: true }], 'caweb-card');
    assert.equal(sass.compileString(result).css, sass.compileString(`${selector} { color: red !important; }`).css, selector);
    if (selector === '.card .title') {
      assert.match(result, /\.card \{\n  \/\/ Styles for \.title\.\n  \.title \{\n    color: red !important;\n  \}\n\}/);
    }
    if (selector.includes(', .page') || selector.includes('#{')) {
      assert.equal(parseStyles(result)[0].selector, selector);
    }
    if (selector.includes('/*')) assert.ok(result.includes(`${selector} {`), result);
  }
  assert.throws(() => addRule('', '.card .title >', [], 'caweb-card'), /trailing combinators/);
});

test('applying nested rules preserves cascade position, comments, variables, and existing sections', () => {
  const source = '// scss-docs-start original\n.card { .title { color: red; } }\n// scss-docs-end original\n' +
    '.page .title { color: blue; }\n// last rule\n.card .title { $tone: green; color: red; &:hover { color: purple; } }\n';
  const rule = parseStyles(source).at(-2);
  assert.equal(rule.selector, '.card .title');
  const result = updateRule(source, rule.offset, rule.selector,
    [{ ...rule.declarations[0], value: '$tone' }], 'caweb-card');
  assert.equal(sass.compileString(result).css, sass.compileString(source.replace('$tone: green; color: red;', '$tone: green; color: $tone;')).css);
  assert.ok(result.startsWith(source.slice(0, rule.offset)));
  assert.match(result, /scss-docs-start caweb-card-title\n\.card \{\n  \/\/ Styles for \.title\.\n  \.title \{/);
  assert.match(result, /\$tone: green;/);
  assert.match(result, /&:hover/);
  const repeated = updateRule(result, parseStyles(result).at(-2).offset, '.title',
    parseStyles(result).at(-2).declarations, 'caweb-card');
  assert.equal(repeated, result);
  const appended = addRule(source, '.card .title', [{ property: 'color', value: 'green' }], 'caweb-card');
  assert.ok(appended.startsWith(source));
  assert.equal(sass.compileString(appended).css, sass.compileString(`${source}\n.card .title { color: green; }`).css);
});

test('removing a declaration or nested rule preserves surrounding comments and other nodes', () => {
  const source = '// scss-docs-start card\n.card {\n  color: red;\n  // spacing\n  padding: 1rem;\n  &:hover { color: blue; }\n}\n// scss-docs-end card\n';
  const rules = parseStyles(source);
  const updated = updateRule(source, rules[0].offset, '.card', [rules[0].declarations[1]], 'caweb-card');
  assert.equal(updated, source.replace('  color: red;\n', '').replace('.card {', '// Styles for .card.\n.card {'));
  const nested = parseStyles(updated)[1];
  const removed = removeRule(updated, nested.offset, 'caweb-card');
  assert.equal(removed, updated.replace('  &:hover { color: blue; }\n', ''));
  const unmarked = '.card {\n  &:hover { color: red; }\n}\n';
  const wrapped = removeRule(unmarked, parseStyles(unmarked)[1].offset, 'caweb-card');
  assert.match(wrapped, /scss-docs-start caweb-card-root\n\.card \{/);
});

test('new declarations end with a semicolon before nested rules', () => {
  const source = '// scss-docs-start card\n.card {\n  &:hover { color: red; }\n}\n// scss-docs-end card\n';
  const rule = parseStyles(source)[0];
  const updated = updateRule(source, rule.offset, rule.selector, [{ property: 'display', value: 'grid' }], 'caweb-card');
  assert.match(updated, /display: grid;/);
  assert.ok(updated.indexOf('display: grid;') < updated.indexOf('&:hover'));
});

test('new declarations follow existing properties and precede nested rules and their comments', () => {
  const source = '// scss-docs-start card\n.card {\n  .card-header {\n    .card-title {\n' +
    '      font-weight: normal;\n      font-size: 1.25rem;\n' +
    '      // heading icon\n      > [class*="ca-gov-icon-"] {\n' +
    '        margin-right: .5rem;\n        font-size: 36px;\n        vertical-align: middle;\n' +
    '      }\n    }\n  }\n}\n// scss-docs-end card\n';
  const selected = parseStyles(source).find((rule) => rule.selector === '.card-title');
  const updated = updateRule(source, selected.offset, selected.selector, [
    ...selected.declarations,
    { property: 'display', value: 'flex' },
    { property: 'justify-content', value: 'space-between' },
  ], 'caweb-card');
  const expected = source.replace('      font-size: 1.25rem;\n',
    '      font-size: 1.25rem;\n      display: flex;\n      justify-content: space-between;\n')
    .replace('    .card-title {', '    // Styles for .card-title.\n    .card-title {');
  assert.equal(updated, expected);
  assert.equal(sass.compileString(updated).css, sass.compileString(expected).css);
  const saved = parseStyles(updated).find((rule) => rule.selector === '.card-title');
  assert.equal(updateRule(updated, saved.offset, saved.selector, saved.declarations, 'caweb-card'), updated);
});

test('new declarations precede nested at-rules without relocating existing declarations or variables', () => {
  const source = '// scss-docs-start card\n.card {\n  $tone: red;\n' +
    '  // responsive child\n  @media (min-width: 30rem) { color: $tone; }\n' +
    '  color: blue;\n  &:hover { color: green; }\n}\n// scss-docs-end card\n';
  const selected = parseStyles(source)[0];
  const updated = updateRule(source, selected.offset, selected.selector, [
    ...selected.declarations, { property: 'display', value: 'flex', important: true },
  ], 'caweb-card');
  assert.equal(updated, source.replace('  // responsive child',
    '  display: flex !important;\n  // responsive child').replace('.card {', '// Styles for .card.\n.card {'));
  assert.equal(sass.compileString(updated).css,
    sass.compileString(source.replace('  // responsive child', '  display: flex !important;\n  // responsive child')).css);
});

test('nested additions preserve parent declarations, existing children, markers, and surrounding rule order', () => {
  const source = '// scss-docs-start card\n.card {\n  $tone: red;\n  color: $tone;\n' +
    '  // existing child\n  .old { display: block; }\n}\n// scss-docs-end card\n.page .title { color: blue; }\n';
  for (const selector of ['.title', '&:hover', '> .icon', '.title:hover', '.title, .subtitle']) {
    const parent = parseStyles(source)[0];
    const result = addNestedRule(source, parent.offset, selector,
      [{ property: 'color', value: '$tone', important: true }], 'caweb-card');
    assert.equal(sass.compileString(result).css,
      sass.compileString(source.replace('\n}\n// scss-docs-end card',
        `\n  ${selector} { color: $tone !important; }\n}\n// scss-docs-end card`)).css);
    assert.ok(result.startsWith(source.slice(0, source.indexOf('\n}\n'))));
    assert.ok(result.endsWith('// scss-docs-end card\n.page .title { color: blue; }\n'));
    assert.equal((result.match(/scss-docs-start/g) || []).length, 1);
    assert.match(parseStyles(result)[0].block, /color: \$tone;[\s\S]*\.old[\s\S]*!important/);
  }
});

test('nested additions support deeper parents and mark unmarked at-rule sections', () => {
  const source = '@media (min-width: 768px) {\n  .card {\n    .title { color: red; }\n  }\n}\n.other { color: blue; }\n';
  const parent = parseStyles(source)[1];
  const result = addNestedRule(source, parent.offset, '&:hover',
    [{ property: 'color', value: 'green' }], 'caweb-card');
  assert.equal(sass.compileString(result).css, sass.compileString(source.replace(
    '.title { color: red; }', '.title { color: red; &:hover { color: green; } }')).css);
  assert.match(result, /scss-docs-start caweb-card-media-min-width-768px\n@media/);
  assert.match(result, /\n      &:hover \{\n        color: green;\n      \}\n    \}/);
  assert.throws(() => addNestedRule(source, -1, '.child', [], 'caweb-card'), /no longer exists/);
  assert.throws(() => addNestedRule(source, parent.offset, '', [], 'caweb-card'), /selector is required/);
  assert.throws(() => addNestedRule(source, parent.offset, '.child', [{ property: 'color', value: '' }], 'caweb-card'),
    /property and a value/);
});

test('output pane and declaration rows adapt to wide and narrow panels', async () => {
  const { parseAsync, transformAsync } = await import('@babel/core');
  const React = await import('react');
  const styles = await import('../src/addons/scss-builder/styles.js');
  const config = JSON.parse(fs.readFileSync(new URL('../src/addons/scss-builder/builder.json', import.meta.url), 'utf8'));
  const source = fs.readFileSync(new URL('../src/addons/scss-builder/index.jsx', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const declaration = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'ScssBuilderPanel');
  const selectionEffect = declaration.body.body.find((node) => node.type === 'ExpressionStatement' &&
    node.expression.type === 'CallExpression' && node.expression.callee.name === 'useEffect' &&
    source.slice(node.start, node.end).includes('setSelector(rule.selector)'));
  const { code } = await transformAsync(source.slice(declaration.start, declaration.end), {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const find = (element, predicate) => {
    if (!React.isValidElement(element)) return null;
    if (predicate(element)) return element;
    for (const child of React.Children.toArray(element.props.children)) {
      const match = find(child, predicate);
      if (match) return match;
    }
    return null;
  };
  for (const isWide of [true, false]) {
    const draft = '.card { color: red; }';
    const state = [isWide, 'src/components/other', 'src/components/card', draft, draft, 'revision', '', '', false, -1, '.new', [{ property: 'display', value: 'grid' }], false];
    const updates = [];
    let index = 0;
    const dependencies = {
      React,
      useStorybookApi: () => ({ getCurrentStoryData: () => ({ id: 'card', title: 'Components/Card' }) }),
      guessDirFromTitle: () => 'src/components/card',
      addons: { getElements: () => ({}) },
      types: { PANEL: 'panel' },
      useRef: () => ({ current: null }),
      useState: () => {
        const slot = index++;
        return [state[slot], (value) => { updates[slot] = value; }];
      },
      useMemo: (fn) => fn(),
      useCallback: (fn) => fn,
      useEffect: () => {},
      config,
      parseStyles,
      validateSelector,
      addRule,
      addNestedRule,
      updateRule,
      removeRule,
      ...styles,
    };
    const Panel = Function(...Object.keys(dependencies), `let nextOwner = 0;\n${code}\nreturn ScssBuilderPanel;`)(...Object.values(dependencies));
    const synchronizeSelection = () => Function(
      'useEffect', 'parsed', 'selected', 'editing', 'setSelector', 'setDeclarations', 'setSelected', 'setEditing',
      source.slice(selectionEffect.start, selectionEffect.end),
    )(
      (callback) => callback(), { rules: parseStyles(state[3]) }, state[9], state[12],
      (value) => { updates[10] = value; }, (value) => { updates[11] = value; },
      (value) => { updates[9] = value; }, (value) => { updates[12] = value; },
    );
    const tree = Panel({});
    const toolbar = find(tree, (element) => element.type === 'div' && element.props.style === styles.componentToolbarStyle);
    assert.equal(toolbar.props.style.alignItems, 'flex-end');
    assert.ok(find(toolbar, (element) => element.type === 'input' && element.props.value === 'src/components/other'));
    const toolbarActions = find(toolbar, (element) => element.type === 'div' && element.props.style === styles.componentActionsStyle);
    for (const label of ['Load', 'Save', 'Discard']) {
      assert.ok(find(toolbarActions, (element) => element.type === 'button' && element.props.children === label));
    }
    assert.equal(find(toolbar, (element) => element.type === 'input' && element.props.type === 'checkbox'), null);
    const panes = find(tree, (element) => element.type === 'div' && element.props.style?.flexDirection === (isWide ? 'row' : 'column'));
    assert.ok(panes);
    assert.equal(panes.props.style.alignItems, 'start');
    const textarea = find(panes, (element) => element.type === 'textarea' && element.props['aria-label'] === 'SCSS source');
    assert.equal(textarea.props.value, draft);
    assert.equal(textarea.props.wrap, 'off');
    assert.equal(textarea.props.style.resize, 'vertical');
    assert.equal(textarea.props.style.flex, 'none');
    textarea.props.onChange({ target: { value: '.card { color: blue; }' } });
    assert.equal(updates[3], '.card { color: blue; }');
    const output = find(panes, (element) => element.type === 'fieldset' && element.props.style?.flexDirection === 'column');
    assert.equal(output.props.style.flex, isWide ? '1 1 0%' : 'none');
    const declarationRow = find(panes, (element) => element.type === 'div' && element.props.style === styles.rowStyle);
    const [property, value, actions] = React.Children.toArray(declarationRow.props.children);
    assert.equal(declarationRow.props.style.display, 'grid');
    assert.equal(declarationRow.props.style.gridTemplateColumns, 'minmax(0, 1fr)');
    assert.deepEqual([property, value].map((label) => React.Children.toArray(label.props.children)[0]), ['Property', 'Value']);
    for (const label of [property, value]) {
      assert.equal(label.type, 'label');
      assert.equal(find(label, (element) => element.type === 'input' && element.props.type === 'checkbox'), null);
    }
    const important = find(actions, (element) => element.type === 'input' && element.props.type === 'checkbox');
    assert.equal(important.props.checked, false);
    important.props.onChange({ target: { checked: true } });
    assert.deepEqual(updates[11](state[11]), [{ property: 'display', value: 'grid', important: true }]);
    find(actions, (element) => element.type === 'button' && element.props['aria-label'] === 'Remove declaration 1')
      .props.onClick();
    assert.deepEqual(updates[11](state[11]), []);
    find(tree, (element) => element.type === 'button' && element.props.children === 'Add rule').props.onClick();
    assert.match(updates[3], /scss-docs-start caweb-card-new\n\/\/ Styles for \.new\.\n\.new/);
    assert.doesNotMatch(updates[3], /caweb-other|caweb-scss-builder/);
    assert.equal(updates[9], 1);
    assert.equal(updates[6], 'Rule updated in the SCSS draft.');
    state[9] = 0;
    state[10] = '.card .title';
    state[12] = true;
    index = 0;
    const editing = Panel({});
    find(editing, (element) => element.type === 'button' && element.props.children === 'Apply rule').props.onClick();
    assert.equal(updates[9], 1, 'Keep the edited declaration rule selected after adding a nesting wrapper');
    assert.match(updates[3], /scss-docs-start caweb-card-title\n\/\/ Styles for \.card\.\n\.card \{\n  \/\/ Styles for \.title\.\n  \.title/);
    state[10] = '';
    state[11] = [];
    state[12] = false;
    index = 0;
    const parent = Panel({});
    const block = find(parent, (element) => element.type === 'textarea' && element.props['aria-label'] === 'Selected rule SCSS');
    assert.equal(block.props.readOnly, true);
    assert.equal(block.props.value, draft);
    const nestedField = find(parent, (element) => element.type === 'label' &&
      React.Children.toArray(element.props.children)[0] === 'Nested selector');
    assert.equal(find(nestedField, (element) => element.type === 'input').props.value, '');
    assert.equal(find(parent, (element) => element.type === 'div' && element.props.style === styles.rowStyle), null);
    assert.equal(find(parent, (element) => element.type === 'button' && element.props.children === 'Add nested rule').props.disabled, true);
    find(parent, (element) => element.type === 'button' && element.props.children === 'Edit selected rule').props.onClick();
    assert.equal(updates[12], true);
    state[12] = true;
    synchronizeSelection();
    assert.equal(updates[10], '.card');
    assert.deepEqual(updates[11], parseStyles(draft)[0].declarations);
    index = 0;
    const editMode = Panel({});
    find(editMode, (element) => element.type === 'button' && element.props.children === 'Back to adding nested rules').props.onClick();
    assert.equal(updates[12], false);
    state[12] = false;
    synchronizeSelection();
    assert.equal(updates[10], '');
    assert.deepEqual(updates[11], []);
    find(parent, (element) => element.type === 'select').props.onChange({ target: { value: '0' } });
    assert.equal(updates[9], 0);
    assert.equal(updates[10], '');
    assert.deepEqual(updates[11], []);
    assert.equal(updates[12], false);
    state[10] = '.title';
    state[11] = [{ property: 'color', value: 'blue' }];
    updates[9] = undefined;
    index = 0;
    const nesting = Panel({});
    find(nesting, (element) => element.type === 'button' && element.props.children === 'Add nested rule').props.onClick();
    assert.equal(updates[9], undefined, 'Keep the parent selected when adding a child');
    assert.equal(updates[6], 'Nested rule added to the SCSS draft.');
    assert.equal(sass.compileString(updates[3]).css,
      sass.compileString('.card { color: red; .title { color: blue; } }').css);
    state[3] = updates[3];
    synchronizeSelection();
    assert.equal(updates[10], '', 'Clear the nested selector after adding a child');
    assert.deepEqual(updates[11], [], 'Clear child declarations without changing the parent');
    for (const mode of ['new', 'nested', 'edit']) {
      state[9] = mode === 'new' ? -1 : 0;
      state[12] = mode === 'edit';
      state[10] = '.title >';
      index = 0;
      const invalid = Panel({});
      const action = mode === 'new' ? 'Add rule' : mode === 'edit' ? 'Apply rule' : 'Add nested rule';
      assert.equal(find(invalid, (element) => element.type === 'button' && element.props.children === action).props.disabled, true);
      assert.equal(find(invalid, (element) => element.type === 'input' && element.props.value === '.title >').props['aria-invalid'], true);
      assert.match(find(invalid, (element) => element.props.role === 'alert').props.children, /trailing combinators/);
      state[10] = '.title';
      index = 0;
      const corrected = Panel({});
      assert.equal(find(corrected, (element) => element.type === 'button' && element.props.children === action).props.disabled, false);
      assert.equal(find(corrected, (element) => element.props.role === 'alert'), null);
    }
  }
});

/** Create an SCSS entry and component stylesheet in a disposable project. */
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-scss-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const components = path.join(root, 'components');
  const component = path.join(components, 'card');
  fs.mkdirSync(component, { recursive: true });
  const target = path.join(component, 'styles.scss');
  const entry = path.join(root, 'index.scss');
  fs.writeFileSync(target, '$color: red;\n.card { color: $color; }\n');
  fs.writeFileSync(entry, "@import 'components/card/styles';\n.other { color: black; }\n");
  return { root, components, component, target, entry };
}

test('live preview compiles the entire entry with the unsaved stylesheet replacing the original', async (t) => {
  const { root, target, entry } = fixture(t);
  const source = addRule('$color: blue;\n', '.card .title:hover', [{ property: 'color', value: '$color' }], 'caweb-card');
  const css = await compilePreview({
    entry, target, source, loadPaths: [root],
  });
  assert.match(source, /\.card \{\n  \/\/ Styles for \.title\.\n  \.title \{\n    \/\/ Styles for &:hover\.\n    &:hover/);
  assert.match(css, /\.card \.title:hover\s*\{\s*color: blue;/);
  assert.doesNotMatch(css, /color: red/);
  assert.match(css, /\.other\s*\{\s*color: black;/);
  assert.match(fs.readFileSync(target, 'utf8'), /red/);
});

test('live preview resolves draft assets relative to their Sass source', async (t) => {
  const { root, target, entry } = fixture(t);
  const css = await compilePreview({
    entry, target, source: '.card { background: url("./image.png#icon"); }', loadPaths: [root],
  });
  assert.ok(css.includes(encodeURIComponent(path.join(path.dirname(target), 'image.png'))));
  assert.match(css, /#icon/);
});

test('live preview appends a draft when the selected entry does not include its component', async (t) => {
  const { root, target, entry } = fixture(t);
  fs.writeFileSync(entry, '$tone: blue;\n.other { color: black; }\n');
  const css = await compilePreview({ entry, target, source: '.card { color: $tone; }', loadPaths: [root] });
  assert.match(css, /\.card\s*\{\s*color: blue;/);
  assert.match(css, /\.other\s*\{\s*color: black;/);
  assert.doesNotMatch(css, /color: red/);
});

test('middleware compiles drafts with an allowed selected palette and rejects other entries', async (t) => {
  const { root, components, component, entry } = fixture(t);
  const themes = path.join(root, 'themes');
  fs.mkdirSync(themes);
  fs.writeFileSync(path.join(themes, 'blue.scss'), '$tone: blue;\n@import "@src/index";\n');
  fs.symlinkSync(entry, path.join(themes, 'linked.scss'));
  const routes = {};
  const router = Object.fromEntries(['get', 'post', 'put'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }]));
  registerScssMiddleware(router, { rootDir: root, roots: [components], entry, srcDir: root,
    loadPaths: [root], scssPreviewRoots: [themes] });
  const call = async (previewEntry) => {
    const req = Readable.from([JSON.stringify({ componentDir: component, entry: previewEntry,
      source: '.card { color: $tone; }' })]);
    let response;
    const res = { setHeader() {}, end(value) { response = JSON.parse(value); } };
    await routes['post /__caweb/scss/preview'](req, res);
    return { status: res.statusCode, body: response };
  };
  const result = await call('themes/blue.scss');
  assert.equal(result.status, 200);
  assert.match(result.body.css, /\.card\s*\{\s*color: blue;/);
  assert.doesNotMatch(result.body.css, /color: red/);
  assert.equal((await call('index.scss')).status, 403);
  assert.equal((await call('themes/linked.scss')).status, 403);
  assert.equal((await call('../outside.scss')).status, 403);
});

test('middleware rejects stale saves and escaping symlinks and writes only the requested stylesheet', async (t) => {
  const { root, components, component, target, entry } = fixture(t);
  const routes = {};
  const router = Object.fromEntries(['get', 'post', 'put'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }]));
  registerScssMiddleware(router, { roots: [components], entry, loadPaths: [root], assetRoots: [components] });
  const call = async (method, url, data) => {
    const req = Readable.from(data.body ? [JSON.stringify(data.body)] : []);
    req.query = data.query || {};
    let response;
    const res = { setHeader() {}, end(value) { response = Buffer.isBuffer(value) ? value : JSON.parse(value); } };
    await routes[`${method} ${url}`](req, res);
    return { status: res.statusCode, body: response };
  };
  const loaded = await call('get', '/__caweb/scss', { query: { componentDir: component } });
  assert.equal(loaded.status, 200);
  const stale = await call('put', '/__caweb/scss', { body: { componentDir: component, source: '.a { color: blue; }', revision: 'stale' } });
  assert.equal(stale.status, 409);
  assert.match(fs.readFileSync(target, 'utf8'), /red/);
  const invalid = await call('put', '/__caweb/scss', { body: { componentDir: component, source: '.a {', revision: loaded.body.revision } });
  assert.notEqual(invalid.status, 200);
  assert.match(fs.readFileSync(target, 'utf8'), /red/);
  const nested = addRule('', '.card .title', [{ property: 'color', value: 'blue' }], 'caweb-card');
  const previewed = await call('post', '/__caweb/scss/preview', { body: { componentDir: component, source: nested } });
  assert.equal(previewed.status, 200);
  assert.equal(previewed.body.stylesheet, path.relative(process.cwd(), fs.realpathSync(target)).split(path.sep).join('/'));
  assert.match(previewed.body.css, /\.card \.title\s*\{\s*color: blue;/);
  assert.match(fs.readFileSync(target, 'utf8'), /red/);
  const saved = await call('put', '/__caweb/scss', { body: { componentDir: component, source: nested, revision: loaded.body.revision } });
  assert.equal(saved.status, 200);
  assert.equal(fs.readFileSync(target, 'utf8'), nested);
  const outside = path.join(root, 'outside');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'styles.scss'), '.outside {}');
  fs.symlinkSync(outside, path.join(components, 'linked'));
  const escaped = await call('get', '/__caweb/scss', { query: { componentDir: path.join(components, 'linked') } });
  assert.equal(escaped.status, 403);
  const image = path.join(component, 'image.png');
  fs.writeFileSync(image, 'image');
  const asset = await call('get', '/__caweb/scss/asset', { query: { file: image } });
  assert.equal(asset.status, 200);
  assert.equal(asset.body.toString(), 'image');
  const outsideImage = path.join(outside, 'image.png');
  fs.writeFileSync(outsideImage, 'outside');
  const forbidden = await call('get', '/__caweb/scss/asset', { query: { file: outsideImage } });
  assert.equal(forbidden.status, 403);
});

test('Storybook Vite config keeps shared aliases and Sass load paths', async (t) => {
  const { root } = fixture(t);
  const { createServer } = await import('vite');
  const styles = path.join(root, 'src', 'styles');
  const components = path.join(root, 'src', 'components', 'card');
  const header = path.join(root, 'src', 'semantics', 'header');
  const branding = path.join(header, 'branding');
  const docs = path.join(root, 'src', 'docs');
  fs.mkdirSync(styles, { recursive: true });
  fs.mkdirSync(components, { recursive: true });
  fs.mkdirSync(branding, { recursive: true });
  fs.mkdirSync(docs, { recursive: true });
  fs.writeFileSync(path.join(styles, '_colors.scss'), '$color: rebeccapurple;\n');
  fs.writeFileSync(path.join(components, 'styles.scss'), '@use "colors"; .card { color: colors.$color; }\n');
  fs.writeFileSync(path.join(header, 'header.html'),
    '<include src="./semantics/header/branding/branding.html" locals=\'{"label":"California"}\'></include>');
  fs.writeFileSync(path.join(branding, 'branding.html'), '<strong>{{label}}</strong>');
  fs.writeFileSync(path.join(docs, 'notes.md'), '# Story notes');
  const config = await viteFinal({ root, configFile: false, logLevel: 'silent' }, { rootDir: root });
  const server = await createServer({
    ...config,
    configFile: false,
    server: { middlewareMode: true },
    appType: 'custom',
  });
  t.after(() => server.close());
  const transformed = await server.transformRequest('/src/components/card/styles.scss');
  assert.match(transformed.code, /rebeccapurple/);
  const transformedHtml = await server.transformRequest('/src/semantics/header/header.html');
  assert.match(transformedHtml.code, /<strong>California<\/strong>/);
  const transformedMarkdown = await server.transformRequest('/src/docs/notes.md');
  assert.match(transformedMarkdown.code, /# Story notes/);
  assert.equal(config.resolve.alias['@src'], path.join(root, 'src'));
  assert.equal(config.resolve.alias['@components'], path.join(root, 'src', 'components'));
});

test('SCSS Builder sends unsaved previews with their stylesheet identity and resends on canvas readiness', async () => {
  const { parseAsync } = await import('@babel/core');
  const source = fs.readFileSync(new URL('../src/addons/scss-builder/index.jsx', import.meta.url), 'utf8');
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const panel = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'ScssBuilderPanel');
  const effect = panel.body.body.find((node) => node.type === 'ExpressionStatement' &&
    node.expression.type === 'CallExpression' && node.expression.callee.name === 'useEffect' &&
    source.slice(node.start, node.end).includes("request('/__caweb/scss/preview'"));
  const handlers = new Map();
  const events = [];
  const channel = {
    on(name, handler) { if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(handler); },
    off(name, handler) { handlers.get(name)?.delete(handler); },
    emit(name, payload) {
      if (name === SCSS_PREVIEW_EVENT) events.push(payload);
      handlers.get(name)?.forEach((handler) => handler(payload));
    },
  };
  let timer;
  let cleanup;
  const requests = [];
  const errors = [];
  const entries = [];
  let changes = 0;
  const preview = { css: '.card { color: blue; }', stylesheet: 'src/components/card/styles.scss' };
  const dependencies = {
    useEffect: (callback) => { cleanup = callback(); },
    addons: { getChannel: () => channel }, owners: new Map(), owner: { current: 'owner' },
    storyId: 'story', dirty: true, parsed: { error: '' },
    source: '.card { color: blue; }', loadedDir: 'src/components/card', previewEntry: '', previewRevision: 0,
    setPreviewEntry: (entry) => entries.push(entry),
    setPreviewRevision: (update) => { changes = update(changes); },
    config: { previewDelayMs: 0 }, setPreviewError: (error) => errors.push(error),
    setTimeout: (callback) => { timer = callback; return 1; }, clearTimeout() {},
    request: async (url, options) => { requests.push({ url, body: JSON.parse(options.body) }); return preview; },
    SCSS_PREVIEW_EVENT, SCSS_PREVIEW_CLEAR_EVENT, SCSS_PREVIEW_READY_EVENT,
  };
  Function(...Object.keys(dependencies), source.slice(effect.start, effect.end))(...Object.values(dependencies));
  assert.equal(events.length, 0);
  await timer();
  assert.deepEqual(requests, [{ url: '/__caweb/scss/preview', body: {
    componentDir: 'src/components/card', source: '.card { color: blue; }', entry: '',
  } }]);
  assert.deepEqual(events, [{ storyId: 'story', ownerId: 'owner', ...preview, entry: '' }]);
  channel.emit(SCSS_PREVIEW_READY_EVENT, { storyId: 'story' });
  assert.equal(events.length, 2);
  assert.deepEqual(events[1], events[0]);
  channel.emit(SCSS_PREVIEW_READY_EVENT, { storyId: 'story', entry: 'src/styles/colorschemes/delta.scss', changed: true });
  assert.deepEqual(entries, ['src/styles/colorschemes/delta.scss']);
  channel.emit(SCSS_PREVIEW_READY_EVENT, { storyId: 'story', entry: '', changed: true });
  assert.equal(changes, 1);
  cleanup();
  channel.emit(SCSS_PREVIEW_READY_EVENT, { storyId: 'story' });
  assert.equal(events.length, 2);
  assert.deepEqual(errors, ['', '']);
});

test('live preview disables duplicate component styles, survives HMR, and restores media without clearing other owners', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const source = fs.readFileSync(new URL('../src/addons/scss-builder/livePreviewDecorator.jsx', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
  const { code } = await transformAsync(source, {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const handlers = new Map();
  const readyEvents = [];
  const channel = {
    on(name, fn) { if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(fn); },
    off(name, fn) { handlers.get(name)?.delete(fn); },
    emit(name, value) {
      if (name === SCSS_PREVIEW_CLEAR_EVENT && value.error) errors.push(value.error);
      if (name === SCSS_PREVIEW_READY_EVENT && !value.request) readyEvents.push(value);
      handlers.get(name)?.forEach((fn) => fn(value));
    },
  };
  const errors = [];
  const head = {
    children: [],
    append(node) {
      this.children = this.children.filter((child) => child !== node);
      this.children.push(node);
    },
    get lastElementChild() { return this.children.at(-1); },
  };
  const makeStyle = (attributes = {}) => ({
    nodeType: 1,
    attributes: new Map(Object.entries(attributes)),
    getAttribute(name) { return this.attributes.get(name) ?? null; },
    hasAttribute(name) { return this.attributes.has(name); },
    setAttribute(name, value) { this.attributes.set(name, value); },
    removeAttribute(name) { this.attributes.delete(name); },
    remove() { head.children = head.children.filter((node) => node !== this); this.removed = true; },
  });
  const original = makeStyle({ 'data-caweb-main-styles': 'true', 'data-caweb-scss-entry': 'themes/default.scss' });
  const imported = makeStyle({ 'data-caweb-main-styles': 'true', media: 'screen' });
  const viteMain = makeStyle({ 'data-vite-dev-id': '/src/styles/index.scss' });
  const component = makeStyle({ 'data-caweb-stylesheet': 'src/components/card/styles.scss' });
  component.textContent = '.card { color: red; outline: 2px solid red; }';
  const viteComponent = makeStyle({ 'data-vite-dev-id': '/src/components/card/styles.scss' });
  const other = makeStyle({ 'data-caweb-stylesheet': 'src/components/panel/styles.scss' });
  const viteOther = makeStyle({ 'data-vite-dev-id': '/src/components/panel/styles.scss' });
  for (const node of [original, imported, viteMain, component, viteComponent, other, viteOther]) head.append(node);
  const document = {
    head,
    querySelectorAll(selector) { return head.children.filter((node) => selector === 'style[data-caweb-scss-entry]'
      ? node.hasAttribute('data-caweb-scss-entry') :
      node.hasAttribute('data-caweb-main-styles') || node.hasAttribute('data-caweb-stylesheet') ||
      node.hasAttribute('data-vite-dev-id')); },
    createElement() { return makeStyle(); },
  };
  let observer;
  let disconnected = false;
  class MutationObserver {
    constructor(callback) { observer = callback; }
    observe(target, options) {
      assert.equal(target, head);
      assert.deepEqual(options, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['data-caweb-scss-entry'] });
    }
    disconnect() { disconnected = true; }
  }
  let cleanup;
  const decorator = Function('globalThis', 'React', 'addons', 'useEffect', 'document', 'window', 'MutationObserver', 'SCSS_PREVIEW_EVENT',
    'SCSS_PREVIEW_CLEAR_EVENT', 'SCSS_PREVIEW_READY_EVENT', `${code}; return scssBuilderPreviewDecorator;`)(
    { __CAWEB_STORYBOOK_OPTIONS__: { entry: 'src/styles/index.scss' } },
    React, { getChannel: () => channel }, (effect) => { cleanup = effect(); }, document,
    { location: { href: 'http://localhost:6006/iframe.html' } }, MutationObserver,
    SCSS_PREVIEW_EVENT, SCSS_PREVIEW_CLEAR_EVENT, SCSS_PREVIEW_READY_EVENT);
  decorator(() => null, { id: 'story' });
  assert.equal(readyEvents.at(-1).entry, 'themes/default.scss');
  channel.emit(SCSS_PREVIEW_READY_EVENT, { storyId: 'story', request: true });
  assert.equal(readyEvents.at(-1).changed, false);
  const selected = makeStyle({ 'data-caweb-main-styles': 'true', 'data-caweb-scss-entry': 'themes/other.scss' });
  head.append(selected);
  observer([{ target: head, addedNodes: [selected], removedNodes: [] }]);
  assert.equal(readyEvents.at(-1).entry, 'themes/other.scss');
  assert.equal(readyEvents.at(-1).changed, true);
  channel.emit(SCSS_PREVIEW_EVENT, { storyId: 'story', ownerId: 'owner', entry: 'themes/default.scss',
    css: '.stale {}', stylesheet: 'src/components/card/styles.scss' });
  assert.equal(head.children.some((node) => node.hasAttribute('data-caweb-scss-preview')), false);
  selected.remove();
  observer([{ target: head, addedNodes: [], removedNodes: [selected] }]);
  assert.equal(readyEvents.at(-1).entry, 'themes/default.scss');
  channel.emit(SCSS_PREVIEW_EVENT, { storyId: 'story', ownerId: 'owner', css: '.card { color: blue; }',
    stylesheet: 'src/components/card/styles.scss' });
  const style = head.lastElementChild;
  for (const node of [original, imported, viteMain, component, viteComponent]) {
    assert.equal(node.getAttribute('media'), 'not all');
  }
  for (const node of [other, viteOther]) assert.equal(node.getAttribute('media'), null);
  assert.equal(style.textContent, '.card { color: blue; }');
  assert.match(component.textContent, /outline:/);
  channel.emit(SCSS_PREVIEW_EVENT, { storyId: 'unrelated', ownerId: 'owner', css: '.unrelated {}',
    stylesheet: 'src/components/card/styles.scss' });
  assert.equal(style.textContent, '.card { color: blue; }');
  const replacement = makeStyle({ 'data-caweb-stylesheet': 'src/components/card/styles.scss' });
  head.append(replacement);
  observer([]);
  assert.equal(replacement.getAttribute('media'), 'not all');
  assert.equal(head.lastElementChild, style);
  channel.emit(SCSS_PREVIEW_CLEAR_EVENT, { storyId: 'story', ownerId: 'other' });
  assert.equal(original.getAttribute('media'), 'not all');
  channel.emit(SCSS_PREVIEW_EVENT, { storyId: 'story', ownerId: 'second', css: '.second {}',
    stylesheet: 'src/components/panel/styles.scss' });
  assert.equal(component.getAttribute('media'), null);
  assert.equal(replacement.getAttribute('media'), null);
  assert.equal(other.getAttribute('media'), 'not all');
  channel.emit(SCSS_PREVIEW_CLEAR_EVENT, { storyId: 'story', ownerId: 'owner' });
  assert.equal(original.getAttribute('media'), 'not all');
  channel.emit(SCSS_PREVIEW_CLEAR_EVENT, { storyId: 'story', ownerId: 'second' });
  assert.equal(original.getAttribute('media'), null);
  assert.equal(imported.getAttribute('media'), 'screen');
  assert.equal(other.getAttribute('media'), null);
  assert.equal(style.removed, true);
  original.remove();
  imported.remove();
  viteMain.remove();
  channel.emit(SCSS_PREVIEW_EVENT, { storyId: 'story', ownerId: 'owner', css: '.card {}',
    stylesheet: 'src/components/card/styles.scss' });
  assert.match(errors.at(-1), /main stylesheet.*Restart Storybook/);
  assert.equal(component.getAttribute('media'), null);
  cleanup();
  assert.equal(disconnected, true);
});

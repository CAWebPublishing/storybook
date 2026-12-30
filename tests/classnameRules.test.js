import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { collectClassnameExpressions, evaluateClassnames, matchesCondition, validateClassnames } from '../src/utils/classnameRules.js';
import { conditionExpression, matchesVisibility, renameConditionAttribute, validateConditions, visibilityExpression } from '../src/utils/conditions.js';
import { validateVisibilityRule } from '../src/utils/classnameRules.js';
import { renderElementsToJsx, renderNodeToHtml, validateNode } from '../src/utils/elementsApi.js';
import { getClassRuleOperator, setClassRuleOperator, interpolateWithArgs, interpolatedTextExpression, previewableElements, previewHtml, previewJsx, resolveLiveHtmlAttrs } from '../src/addons/element-builder/treeModel.js';
import { projectAttribute, reactStyleObject, styleObjectExpression, validateStyle } from '../src/utils/interpolation.js';
import { withInnerText } from '../src/utils/elementContent.js';
import { itemContent, itemField, repeatItems, repeatProjectItems, scopedValue } from '../src/utils/itemBindings.js';
import { nestedProjectValues, nestedProps } from '../src/utils/nestedComponents.js';
import { LIVE_PREVIEW_EVENT, LIVE_PREVIEW_CLEAR_EVENT, LIVE_PREVIEW_READY_EVENT } from '@caweb/storybook/addons/shared/events.js';
import { getMetadataBindingKey, resolveTagName, sanitizeNodesForSave, validateBindings } from '@caweb/storybook/addons/element-builder/enforcement.js';
import { defaultDecorateStory } from 'storybook/internal/preview-api';

const layoutRules = [
  { notWhen: 'custom', template: 'card-{{value}}' },
  { when: 'custom', class: 'card-default' },
  { when: 'custom', template: 'extra-{{value}}' },
];
const attributes = {
  attrs: { classnames: ['card', { attr: 'layout', when: 'custom', class: 'custom-root' }] },
  layout: { attrs: { classnames: layoutRules } },
};

test('AND/OR classes and visibility agree across evaluators, previews, and generated JSX', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const renderLive = await loadLiveRenderer();
  const definitions = Object.fromEntries(['items', 'layout', 'tone'].map((key) =>
    [key, { label: key, description: key, type: key === 'items' ? 'array' : 'string' }]));
  const conditions = [{ attr: 'items', isNotEmpty: true }, { attr: 'layout', notWhen: 'custom' }];
  for (const group of ['all', 'any']) {
    const visibility = { [group]: conditions };
    const rule = { attr: 'tone', ...visibility, class: 'variant-{{value}}' };
    const node = { tag: 'div', attrs: { classnames: [rule] }, visibility, children: [] };
    assert.equal(validateNode(node, 'root', Object.keys(definitions)), null);
    const expressions = collectClassnameExpressions([rule]);
    const classes = Function('values', `return [${expressions.join(',')}].filter(Boolean);`);
    const predicate = Function('values', `return ${conditionExpression(visibility)};`);
    const components = [];
    for (const jsx of [previewJsx('example', [node], definitions), renderElementsToJsx('example', [node], definitions)]) {
      const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
      const { code } = await transformAsync(source, {
        babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
      });
      components.push(Function('React', 'defaultAttributes', `${code}; return Example;`)(React, {}));
    }
    for (const [values, all, any] of [
      [{ items: [false], layout: 'wide', tone: 'blue' }, true, true],
      [{ items: [], layout: 'wide', tone: 'blue' }, false, true],
      [{ items: [false], layout: 'custom', tone: 'blue' }, false, true],
      [{ items: [], layout: 'custom', tone: 'blue' }, false, false],
      [{ items: 'text', layout: 'custom', tone: 'blue' }, false, false],
      [{ items: null, layout: null }, false, false],
      [{}, false, false],
    ]) {
      const matches = group === 'all' ? all : any;
      const expected = matches ? ['variant-blue'] : [];
      assert.equal(matchesVisibility(visibility, values), matches);
      assert.equal(predicate(values), matches);
      assert.deepEqual(evaluateClassnames([rule], values), expected);
      assert.deepEqual(classes(values), expected);
      const markup = matches ? '<div class="variant-blue"></div>' : '';
      assert.equal(previewHtml([node], values, 0, definitions).trim(), markup);
      assert.equal(renderToStaticMarkup(renderLive(node, definitions, values, 'root', true)), markup);
      for (const Component of components) {
        assert.equal(renderToStaticMarkup(React.createElement(Component, values)), markup);
      }
    }
    assert.equal(renderNodeToHtml(node, 0, definitions), '<div></div>');
    assert.deepEqual(evaluateClassnames([{ [group]: conditions, class: 'variant-{{value}}' }],
      { items: [false], layout: 'wide', tone: 'green' }, 'tone'), ['variant-green']);
  }
});

test('groups preserve typed values, project/component collisions, and repeated item references', () => {
  const project = { enabled: true };
  const rule = { all: [
    { attr: 'project.enabled', source: 'project', when: true },
    { attr: 'project.enabled', when: false },
    { attr: 'item.tags', includes: 0 },
    { attr: 'item.tags', includes: false },
  ] };
  const predicate = Function('values', `return ${visibilityExpression(rule, project)};`);
  for (const [values, expected] of [
    [{ 'project.enabled': false, item: { tags: [0, false] } }, true],
    [{ 'project.enabled': true, item: { tags: [0, false] } }, false],
    [{ 'project.enabled': false, item: { tags: ['0', 'false'] } }, false],
    [{ 'project.enabled': false, item: {} }, false],
  ]) {
    assert.equal(matchesVisibility(rule, values, project), expected);
    assert.equal(predicate(values), expected);
  }
  assert.equal(validateVisibilityRule(rule, ['project.enabled', 'item.tags'], project), null);
  const classRule = { attr: 'project.enabled', source: 'project',
    all: [rule.all[1]], class: 'flag-{{value}}' };
  const classExpression = Function('values', `return ${collectClassnameExpressions([classRule], null, { project })[0]};`);
  assert.deepEqual(evaluateClassnames([classRule], { 'project.enabled': false }, null, { project }), ['flag-true']);
  assert.equal(classExpression({ 'project.enabled': false }), 'flag-true');
  assert.equal(classExpression({ 'project.enabled': true }), '');
  assert.deepEqual(renameConditionAttribute(rule, 'project.enabled', 'renamed').all, [
    rule.all[0], { attr: 'renamed', when: false }, ...rule.all.slice(2),
  ]);
  const projectOnly = { any: [{ attr: 'project.enabled', source: 'project', when: false }] };
  assert.equal(renderNodeToHtml({ tag: 'div', visibility: projectOnly }, 0, {}, project), '');
  assert.equal(visibilityExpression(projectOnly, project), '((false))');
});

test('malformed groups are rejected and removed from previews', () => {
  for (const group of [
    { all: [] }, { any: 'invalid' },
    { all: [{ attr: 'items', isEmpty: true }], any: [{ attr: 'items', isNotEmpty: true }] },
    { all: [{ attr: 'items', isEmpty: true }], when: true },
    { all: [{ isEmpty: true }] },
    { all: [{ attr: 'items', all: [{ attr: 'items', isEmpty: true }] }] },
    { any: [{ attr: 'items', includes: NaN }] },
    { all: [{ attr: 'items', source: 'project', isEmpty: true }] },
  ]) {
    assert.ok(validateConditions(group, 'rule'));
    const node = { tag: 'div', visibility: group, attrs: { classnames: [{ ...group, class: 'matched' }] } };
    assert.ok(validateNode(node, 'root', ['items']));
    const [preview] = previewableElements([node], ['items']);
    assert.equal(preview.visibility, undefined);
    assert.deepEqual(preview.attrs.classnames, []);
  }
  assert.equal(matchesVisibility({ all: [] }), false);
  assert.equal(conditionExpression({ any: [] }), 'false');
  assert.match(validateVisibilityRule({ all: [{ attr: 'missing', when: false }] }, ['items']), /Unknown/);
});

test('AND/OR styles and extra HTML attributes match across live, HTML, and generated JSX', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const renderLive = await loadLiveRenderer();
  const definitions = Object.fromEntries(['items', 'layout', 'tone'].map((key) =>
    [key, { label: key, description: key, type: key === 'items' ? 'array' : 'string' }]));
  const conditions = [{ attr: 'items', isNotEmpty: true }, { attr: 'layout', notWhen: 'custom' }];
  for (const group of ['all', 'any']) {
    const condition = { [group]: conditions };
    const node = { tag: 'div', attrs: { style: { color: { ...condition, value: '{{tone}}' } } },
      htmlAttrs: { title: { ...condition, value: '{{tone}}' }, hidden: { ...condition, value: true } }, children: [] };
    assert.equal(validateNode(node, 'root', definitions), null);
    const components = [];
    for (const jsx of [previewJsx('example', [node], definitions), renderElementsToJsx('example', [node], definitions)]) {
      const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
      const { code } = await transformAsync(source, {
        babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
      });
      components.push(Function('React', 'defaultAttributes', `${code}; return Example;`)(React, {}));
    }
    for (const [items, layout, all, any] of [
      [[false], 'wide', true, true], [[], 'wide', false, true],
      [[false], 'custom', false, true], [[], 'custom', false, false],
      ['not an array', 'custom', false, false], [null, null, false, false],
    ]) {
      const args = { items, layout, tone: 'blue' };
      const matched = group === 'all' ? all : any;
      assert.deepEqual(reactStyleObject(node.attrs.style, args), matched ? { color: 'blue' } : {});
      assert.deepEqual(resolveLiveHtmlAttrs(node.htmlAttrs, args), matched ? { title: 'blue', hidden: true } : {});
      for (const markup of [
        previewHtml([node], args, 0, definitions),
        renderToStaticMarkup(renderLive(node, definitions, args)),
        ...components.map((Component) => renderToStaticMarkup(React.createElement(Component, args))),
      ]) {
        assert.equal(/color:\s*blue/.test(markup), matched, markup);
        assert.equal(markup.includes('title="blue"'), matched, markup);
        assert.equal(/\shidden(?:[=\s>])/.test(markup), matched, markup);
      }
    }
    assert.equal(renderNodeToHtml(node, 0, definitions), '<div></div>');
  }
});

test('style and HTML groups validate mixed project/item bindings and reject malformed rows', () => {
  const project = { enabled: true };
  const group = { all: [
    { attr: 'project.enabled', source: 'project', when: true },
    { attr: 'project.enabled', when: false }, { attr: 'item.tags', includes: 0 },
  ], value: 'matched' };
  const node = { tag: 'a', repeat: 'items', attrs: { style: { color: group } }, htmlAttrs: { title: group }, children: [] };
  assert.equal(validateNode(node, 'root', ['items', 'project.enabled'], undefined, false, project), null);
  for (const [tags, expected] of [[[0], true], [['0'], false], [[], false]]) {
    const args = { 'project.enabled': false, item: { tags } };
    assert.deepEqual(reactStyleObject(node.attrs.style, args, project), expected ? { color: 'matched' } : {});
    assert.deepEqual(resolveLiveHtmlAttrs(node.htmlAttrs, args, project), expected ? { title: 'matched' } : {});
    assert.deepEqual(Function('values', `return ${styleObjectExpression(node.attrs.style, project)};`)(args),
      expected ? { color: 'matched' } : {});
  }
  const projectOnly = { any: [{ attr: 'project.enabled', source: 'project', when: true }], value: 'red' };
  assert.equal(renderNodeToHtml({ tag: 'div', attrs: { style: { color: projectOnly } },
    htmlAttrs: { title: projectOnly } }, 0, {}, project), '<div style="color: red" title="red"></div>');
  for (const invalid of [
    { all: [], value: 'red' }, { any: 'invalid', value: 'red' },
    { all: [{ attr: 'missing', when: true }], value: 'red' },
    { all: group.all, any: group.all, value: 'red' },
    { attr: 'project.enabled', all: group.all, value: 'red' },
    { all: [{ all: group.all }], value: 'red' },
    { all: [{ attr: 'project.missing', source: 'project', when: true }], value: 'red' },
  ]) {
    const invalidNode = { tag: 'div', attrs: { style: { color: invalid } }, htmlAttrs: { title: invalid } };
    assert.ok(validateStyle(invalidNode.attrs.style, ['project.enabled'], project));
    assert.ok(validateNode(invalidNode, 'root', ['project.enabled'], undefined, false, project));
    const [preview] = previewableElements([invalidNode], ['project.enabled'], undefined, false, project);
    assert.deepEqual(preview.attrs.style, {});
    assert.deepEqual(preview.htmlAttrs, {});
  }
});

/** Compile the preview module and return its renderer with test dependencies injected. */
async function loadLiveRenderer(ProjectChild) {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const source = fs.readFileSync(new URL('../src/addons/element-builder/livePreviewDecorator.jsx', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '').replace(/^export \{.*\} from .*;\n/gm, '').replace(/^export /gm, '')
    .replace('const Component = nestedModule(ref.moduleUrl);', 'const Component = ProjectChild || nestedModule(ref.moduleUrl);');
  const { code } = await transformAsync(source, {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  return Function('React', 'evaluateClassnames', 'matchesVisibility', 'interpolateWithArgs', 'resolveLiveHtmlAttrs', 'resolveTagName', 'getMetadataBindingKey', 'projectAttribute', 'reactStyleObject', 'withInnerText', 'itemContent', 'itemField', 'repeatItems', 'repeatProjectItems', 'scopedValue', 'nestedProps', 'nestedProjectValues', 'ProjectChild',
    `${code}; return renderLiveNode;`)(React, evaluateClassnames, matchesVisibility, interpolateWithArgs, resolveLiveHtmlAttrs, resolveTagName, getMetadataBindingKey, projectAttribute, reactStyleObject, withInnerText, itemContent, itemField, repeatItems, repeatProjectItems, scopedValue, nestedProps, nestedProjectValues, ProjectChild);
}

test('live preview passes project values to repeats and nested components independently of Controls', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const renderLive = await loadLiveRenderer((props) => React.createElement('span', null, props.title));
  const repeat = { tag: 'b', repeat: 'project.items', repeatSource: 'project', bind: 'item.label' };
  const nested = { id: 'one', tag: 'div', component: 'child', bindings: {
    title: { source: 'project', attr: 'project.title' },
  } };
  const project = { items: [{ label: 'Project item' }], title: 'Project title' };
  const values = { 'project.items': [{ label: 'Wrong' }], 'project.title': 'Wrong' };
  assert.match(renderToStaticMarkup(renderLive(repeat, {}, values, 'root', false, project)), /Project item/);
  assert.match(renderToStaticMarkup(renderLive(nested, {}, values, 'root', false, project, [{ id: 'one', moduleUrl: '/child' }])),
    /Project title/);
});

test('form and input tags render in live and generated element output', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const node = {
    tag: 'form', htmlAttrs: { action: '/search', method: 'get' },
    children: [{ tag: 'input', htmlAttrs: { type: 'search', name: 'q' }, children: [] }],
  };
  assert.equal(validateNode(node), null);
  for (const html of [previewHtml([node]), renderNodeToHtml(node),
    renderToStaticMarkup((await loadLiveRenderer())(node))]) {
    assert.match(html, /<form[^>]*action="\/search"[^>]*>/);
    assert.match(html, /<input[^>]*type="search"[^>]*name="q"/);
    assert.doesNotMatch(html, /<\/input>/);
    assert.match(html, /<\/form>/);
  }
  for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
    assert.match(jsx, /<form/);
    assert.match(jsx, /<input[^>]*\/>/);
    assert.match(jsx, /<\/form>/);
  }
});

test('inner-text position is consistent in saved HTML, live preview, and generated JSX', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const renderLive = await loadLiveRenderer();
  for (const textPosition of [0, 1, 2]) {
    for (const bind of ['', 'heading']) {
      const node = { tag: 'div', text: 'Inner', bind, textPosition, children: [
        { tag: 'span', text: 'First', children: [] },
        { tag: 'b', text: 'Last', children: [] },
      ] };
      const values = { heading: 'Bound' };
      const children = ['<span>First</span>', '<b>Last</b>'];
      const expected = `<div>${[...children.slice(0, textPosition), bind ? 'Bound' : 'Inner',
        ...children.slice(textPosition)].join('')}</div>`;
      assert.equal(previewHtml([node], values).replace(/\n\s*/g, ''), expected);
      assert.equal(renderToStaticMarkup(renderLive(node, {}, values)), expected);
      const saved = `<div>${[...children.slice(0, textPosition), 'Inner',
        ...children.slice(textPosition)].join('')}</div>`;
      assert.equal(renderNodeToHtml(node).replace(/\n\s*/g, ''), saved);
      for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
        const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
        const { code } = await transformAsync(source, {
          babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
        });
        const Component = Function('React', 'defaultAttributes', `${code}\nreturn Example;`)(React, {});
        assert.equal(renderToStaticMarkup(React.createElement(Component, values)).replace(' class=""', ''), expected);
      }
    }
  }
  for (const textPosition of [-1, 0.5, 3, '1']) {
    assert.match(validateNode({ tag: 'div', textPosition, children: [{ tag: 'span' }, { tag: 'b' }] }), /textPosition/);
  }
});

test('live element drafts resolve project bindings independently of Controls', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const renderLive = await loadLiveRenderer();
  const node = {
    tag: 'div', attrs: { id: '{{logo}}-{{project.logo}}', style: { opacity: '{{project.opacity}}' } },
    htmlAttrs: { title: '{{project.logo}}', hidden: '{{project.hidden}}' },
    text: '{{project.logo}}', children: [],
  };
  const html = renderToStaticMarkup(renderLive(node, {}, { logo: 'component' }, 'root', true,
    { logo: 'project', opacity: 0, hidden: false }));
  assert.match(html, /id="component-project"/);
  assert.match(html, /opacity:0/);
  assert.match(html, /title="project"/);
  assert.doesNotMatch(html, / hidden/);
  assert.match(html, />project<\/div>/);
});

test('Element Builder enforces compatible content, tag, and known binding keys', () => {
  const definitions = {
    title: { type: 'string', control: 'text' },
    count: { type: 'number', control: { type: 'number' } },
    show: { type: 'boolean', control: 'boolean' },
    image: { type: 'object', control: 'file' },
    data: { type: 'object', control: 'object' },
    choices: { type: 'array', control: 'multi-select' },
    inferred: { control: 'text' },
    heading: { type: 'string', control: 'select', options: ['h1', { value: 'h2', label: 'Heading 2' }] },
  };
  for (const key of ['title', 'count', 'inferred']) {
    assert.equal(validateBindings({ bind: key }, definitions), null);
  }
  for (const key of ['image', 'data', 'choices', 'show']) {
    assert.match(validateBindings({ bind: key }, definitions), /must produce string or number/);
    assert.equal(previewableElements([{ tag: 'p', bind: key }], definitions)[0].bind, '');
  }
  for (const field of ['bind', 'tagBind', 'classBind', 'metadataBind']) {
    assert.match(validateBindings({ [field]: 'missing' }, definitions), /Unknown/);
    assert.match(validateBindings({ [field]: 42 }, definitions), /must be a string/);
  }
  assert.equal(validateBindings({ classBind: 'show' }, definitions), null);
  for (const key of ['image', 'data', 'choices', 'show']) {
    assert.equal(validateBindings({ metadataBind: key }, definitions, { [key]: {} }), null);
  }
  assert.equal(validateBindings({ tagBind: 'heading' }, definitions, { heading: 'h2' }), null);
  assert.match(validateBindings({ tagBind: 'count' }, definitions), /must produce strings/);
  for (const value of ['bad tag', 'img', 2, {}, ['h1']]) {
    assert.match(validateBindings({ tagBind: 'heading' }, definitions, { heading: value }), /incompatible current value/);
    assert.match(validateBindings({ tagBind: 'heading' }, {
      ...definitions, heading: { type: 'string', options: [value] },
    }), /incompatible option/);
  }
  for (const value of [false, {}, ['text'], NaN]) {
    assert.match(validateBindings({ bind: 'title' }, definitions, { title: value }), /incompatible current value/);
  }
  for (const value of ['', null, undefined, 0, 'Text']) {
    assert.equal(validateBindings({ bind: 'title' }, definitions, { title: value }), null);
  }
  const node = { tag: 'p', children: [{ tag: 'span', bind: 'image' }] };
  assert.match(sanitizeNodesForSave([node], definitions).errors[0], /children\[0\].bind/);
  assert.equal(validateNode({ tag: 'p', visibility: { attr: 'show', when: true },
    classBind: 'show', attrs: { classnames: [{ when: true, class: 'shown' }] } }, 'root', definitions), null);
  const draft = { tag: 'p', bind: 'title', children: [] };
  const preview = previewableElements([draft], definitions, { title: {} })[0];
  assert.equal(preview.bind, '');
  assert.equal(draft.bind, 'title');
});

test('element middleware rejects incompatible bindings before writing any output', async (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-element-enforcement-')));
  const previous = process.cwd();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/example');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), JSON.stringify({
    title: { type: 'string', control: 'text' },
    image: { type: 'object', control: 'file' },
    heading: { type: 'string', options: ['h1', 'h2'] },
    badHeading: { type: 'string', options: ['h1', 'bad tag'] },
  }));
  try {
    process.chdir(root);
    const { registerElementsMiddleware } = await import(`@caweb/storybook/utils/elementsApi.js?enforcement=${Date.now()}`);
    let post;
    registerElementsMiddleware({ get() {}, post(_url, handler) { post = handler; } });
    const save = async (node) => {
      let payload;
      const res = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
      await post(Readable.from([JSON.stringify({ componentDir: dir, elements: [node] })]), res);
      return { status: res.statusCode, payload };
    };
    const valid = { tag: 'h2', bind: 'title', tagBind: 'heading', text: 'Saved', children: [] };
    assert.equal((await save(valid)).status, 200);
    const files = ['elements.json', 'example.html', 'example.jsx'];
    const before = files.map((file) => fs.readFileSync(path.join(dir, file), 'utf8'));
    for (const node of [
      { ...valid, bind: 'image' },
      { ...valid, bind: 'missing' },
      { ...valid, tagBind: 'badHeading' },
      { ...valid, children: [{ tag: 'span', bind: 'image' }] },
      { ...valid, htmlAttrs: { class: 'reserved' } },
      { ...valid, metadataBind: 'missing' },
    ]) {
      const result = await save(node);
      assert.equal(result.status, 400, result.payload.error);
      assert.ok(result.payload.error);
      assert.deepEqual(files.map((file) => fs.readFileSync(path.join(dir, file), 'utf8')), before);
    }
    const image = { tag: 'img', metadataBind: 'image', htmlAttrs: { src: '{{image}}' }, children: [] };
    assert.equal((await save(image)).status, 200);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'elements.json'), 'utf8')), [image]);
  } finally {
    process.chdir(previous);
  }
});

test('bound attribute IDs take precedence until unbound in previews and generated output', async () => {
  const node = { tag: 'p', bind: 'title', text: 'Heading', attrs: { id: 'local-id', classnames: ['local'] }, children: [] };
  const bound = { title: { attrs: { id: 'inherited-id', classnames: ['inherited'] } } };
  assert.match(previewHtml([node], {}, 0, bound), /id="inherited-id"/);
  assert.match(renderNodeToHtml(node, 0, bound), /class="local inherited" id="inherited-id"/);
  for (const jsx of [previewJsx('example', [node], bound), renderElementsToJsx('example', [node], bound)]) {
    assert.match(jsx, /id=\{"inherited-id"\}/);
    assert.doesNotMatch(jsx, /local-id/);
  }
  const unbound = { ...node, bind: '' };
  assert.match(previewHtml([unbound], {}, 0, bound), /id="local-id"/);
  assert.match(renderNodeToHtml(unbound, 0, bound), /class="local" id="local-id"/);
  const render = await loadLiveRenderer();
  assert.equal(render(node, bound).props.id, 'inherited-id');
  assert.equal(render(unbound, bound).props.id, 'local-id');
});

test('explicit metadata bindings inherit attrs independently of source and content bindings', async () => {
  const definitions = {
    image: { type: 'object', control: 'file', attrs: {
      classnames: ['image-class', { notWhen: '', class: 'has-image' }], id: 'image-id',
      style: { borderRadius: '4px', color: 'red' },
    } },
    title: { type: 'string', attrs: { classnames: ['title-class'], id: 'title-id' } },
  };
  const node = {
    tag: 'img', metadataBind: 'image', attrs: { classnames: ['local'], id: 'local-id', style: { color: 'blue' } },
    htmlAttrs: { src: '{{image}}', title: '{{title}}' }, children: [],
  };
  const values = { image: ['blob:example'], title: 'Photo' };
  const render = await loadLiveRenderer();
  const live = render(node, definitions, values);
  assert.equal(live.props.src, 'blob:example');
  assert.equal(live.props.className, 'local image-class has-image');
  assert.equal(live.props.id, 'image-id');
  assert.deepEqual(live.props.style, { borderRadius: '4px', color: 'blue' });
  for (const html of [
    previewHtml([node], values, 0, definitions, false),
    renderNodeToHtml(node, 0, definitions),
  ]) {
    assert.match(html, /image-class/);
    assert.match(html, /id="image-id"/);
    assert.match(html, /border-radius: 4px; color: blue/);
    assert.doesNotMatch(html, /title-class|title-id/);
  }
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  for (const jsx of [
    previewJsx('example', [{ tag: 'div', children: [node] }], definitions),
    renderElementsToJsx('example', [{ tag: 'div', children: [node] }], definitions),
  ]) {
    const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
    const { code } = await transformAsync(source, {
      babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
    });
    const Component = Function('React', 'defaultAttributes', `${code}; return Example;`)(React, {});
    const html = renderToStaticMarkup(React.createElement(Component, values));
    assert.match(html, /<img class="local image-class has-image" id="image-id" style="border-radius:4px;color:blue" src="blob:example" title="Photo"/);
  }
  const removed = { ...node, metadataBind: '' };
  const unbound = render(removed, definitions, values);
  assert.equal(unbound.props.className, 'local');
  assert.equal(unbound.props.id, 'local-id');
  assert.deepEqual(unbound.props.style, { color: 'blue' });
  const contentBound = { tag: 'p', bind: 'title', metadataBind: 'image', attrs: {}, children: [] };
  assert.equal(render(contentBound, definitions, values).props.id, 'image-id');
  assert.equal(render(contentBound, definitions, values).props.children, 'Photo');
  assert.equal(render({ ...contentBound, metadataBind: '' }, definitions, values).props.id, 'title-id');
  assert.deepEqual(node.attrs, { classnames: ['local'], id: 'local-id', style: { color: 'blue' } });
});

test('validates root and attribute rules without accepting malformed rules', () => {
  assert.equal(validateClassnames(attributes.attrs.classnames, { root: true }), null);
  assert.equal(validateClassnames(layoutRules), null);
  assert.match(validateClassnames([{ when: 'custom', class: 'card' }], { root: true }), /attr/);
  assert.match(validateClassnames([{ when: 'custom', class: 'card', template: 'x' }]), /either/);
  assert.match(validateClassnames([{ when: {}, class: 'card' }]), /string, number, or boolean/);
  assert.match(validateClassnames([{ when: 'custom', class: 'card', unknown: true }]), /unsupported/);
});

test('conditional styles share typed comparisons across live previews, HTML, and generated JSX', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const renderLive = await loadLiveRenderer();
  const definitions = {
    attrs: { style: { 'background-color': { attr: 'mode', when: 'danger', value: 'white' }, color: 'green' } },
    theme: { attrs: { style: {
      color: { attr: 'mode', notWhen: 'quiet', value: '{{accent}}' },
      '--gap': { attr: 'count', when: 0, value: '{{count}}' },
    } } },
  };
  const node = { tag: 'div', metadataBind: 'theme', children: [], attrs: { style: {
    color: { attr: 'enabled', when: false, notWhen: true, value: '{{accent}}' },
    display: 'flex',
    opacity: { attr: 'enabled', when: false, value: '{{count}}' },
  } } };
  const original = structuredClone({ node, definitions });
  const cases = [
    [{ mode: 'danger', enabled: false, count: 0, accent: 'red' },
      { backgroundColor: 'white', color: 'red', '--gap': 0, display: 'flex', opacity: 0 }],
    [{ mode: 'quiet', enabled: true, count: 1, accent: 'red' }, { display: 'flex' }],
    [{ mode: 'quiet', enabled: 'false', count: '0' }, { display: 'flex' }],
    [{ enabled: null, count: null }, { display: 'flex' }],
    [{}, { display: 'flex' }],
  ];
  const components = [];
  for (const jsx of [previewJsx('example', [node], definitions), renderElementsToJsx('example', [node], definitions)]) {
    const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
    const { code } = await transformAsync(source, {
      babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
    });
    components.push(Function('React', 'defaultAttributes', `${code}; return Example;`)(React, {}));
  }
  for (const [values, expected] of cases) {
    const live = renderLive(node, definitions, values, 'root', true);
    assert.deepEqual(live.props.style, expected);
    const markup = renderToStaticMarkup(React.createElement('div', { style: expected }));
    assert.equal(renderToStaticMarkup(live), markup);
    assert.equal(previewHtml([node], values, 0, definitions).replaceAll(': ', ':').replaceAll('; ', ';'), markup);
    for (const Component of components) {
      assert.equal(renderToStaticMarkup(React.createElement(Component, values)).replace(' class=""', ''), markup);
    }
  }
  assert.equal(renderNodeToHtml(node, 0, definitions), '<div style="display: flex"></div>');
  assert.deepEqual({ node, definitions }, original);
  const conditionalOnly = { opacity: { attr: 'count', when: 0, notWhen: 0, value: 1 } };
  assert.deepEqual(reactStyleObject(conditionalOnly, { count: 0 }), {});
  assert.deepEqual(Function('values', `return ${styleObjectExpression(conditionalOnly)};`)({ count: 0 }), {});
});

test('style validation rejects malformed rules and unknown controlling attributes', () => {
  assert.equal(validateStyle({ color: 'blue', opacity: 0,
    display: { attr: 'enabled', when: false, value: 'none' } }, ['enabled']), null);
  for (const rule of [
    {}, [], { attr: '', when: true, value: 'red' }, { attr: 'missing', when: true, value: 'red' },
    { attr: 'enabled', value: 'red' }, { attr: 'enabled', when: {}, value: 'red' },
    { attr: 'enabled', when: NaN, value: 'red' }, { attr: 'enabled', when: true },
    { attr: 'enabled', when: true, value: {} }, { attr: 'enabled', when: true, value: Infinity },
    { attr: 'enabled', when: true, value: 'red', extra: true },
  ]) {
    const style = { color: rule };
    assert.match(validateStyle(style, ['enabled']), /attrs.style/);
    assert.match(validateNode({ tag: 'div', attrs: { style } }, 'root', ['enabled']), /attrs.style/);
    const [preview] = previewableElements([{ tag: 'div', attrs: { style: { ...style, display: 'flex' } } }], ['enabled']);
    assert.deepEqual(preview.attrs.style, { display: 'flex' });
  }
  assert.throws(() => reactStyleObject({ color: { when: true } }, {}), /attr/);
  assert.throws(() => styleObjectExpression({ color: { attr: 'enabled', when: true } }), /value/);
});

test('evaluates every matching root and attribute rule, including falsy values', () => {
  assert.deepEqual(evaluateClassnames(attributes.attrs.classnames, { layout: 'custom' }), ['card', 'custom-root']);
  assert.deepEqual(evaluateClassnames(layoutRules, { layout: 'custom' }, 'layout'), ['card-default', 'extra-custom']);
  assert.deepEqual(evaluateClassnames(layoutRules, { layout: 'overstated' }, 'layout'), ['card-overstated']);
  assert.deepEqual(evaluateClassnames([{ when: false, template: 'value-{{value}}' }], { flag: false }, 'flag'), ['value-false']);
  assert.deepEqual(evaluateClassnames([{ when: false, class: 'value-{{value}}' }], { flag: false }, 'flag'), ['value-false']);
  assert.deepEqual(evaluateClassnames(layoutRules, {}, 'layout'), []);
  const expressions = collectClassnameExpressions(layoutRules, 'layout');
  const rendered = Function('values', `return [${expressions.join(',')}].filter(Boolean);`);
  assert.deepEqual(rendered({ layout: 'custom' }), ['card-default', 'extra-custom']);
});

test('element builder accepts and validates mixed element classnames', () => {
  const node = {
    tag: 'div',
    classBind: 'layout',
    attrs: {
      classnames: [
        'panel',
        { notWhen: 'custom', template: 'panel-{{value}}' },
        { when: 'custom', class: 'panel-custom' },
      ],
    },
    children: [],
  };
  assert.equal(validateNode(node, 'root', ['layout']), null);
  assert.match(validateNode({ ...node, classBind: '' }), /require a class rule attribute/);
  assert.match(validateNode(node, 'root', ['other']), /Unknown class rule attribute "layout"/);
  assert.equal(validateNode({ ...node, classBind: '', bind: 'layout' }, 'root', ['layout']), null);
  assert.match(validateNode({
    ...node,
    attrs: { classnames: [{ class: 'panel' }] },
  }), /requires when or notWhen/);
  assert.match(validateNode({
    ...node,
    attrs: { classnames: [{ when: {}, class: 'panel' }] },
  }), /string, number, or boolean/);
});

test('class operator selection preserves values and existing combined rules', () => {
  const rule = { attr: 'count', when: 0, notWhen: 1, class: 'match' };
  assert.equal(getClassRuleOperator(rule), 'both');
  assert.deepEqual(setClassRuleOperator(rule, 'when'), { attr: 'count', when: 0, class: 'match' });
  assert.deepEqual(setClassRuleOperator(rule, 'notWhen'), { attr: 'count', notWhen: 1, class: 'match' });
  assert.deepEqual(
    setClassRuleOperator({ attr: 'enabled', when: false, class: 'hidden' }, 'notWhen'),
    { attr: 'enabled', notWhen: false, class: 'hidden' }
  );
  assert.deepEqual(rule, { attr: 'count', when: 0, notWhen: 1, class: 'match' });
  const arrayRule = { attr: 'choices', includes: false, class: 'selected' };
  for (const operator of ['isEmpty', 'isNotEmpty']) {
    const next = setClassRuleOperator(arrayRule, operator);
    assert.deepEqual(next, { attr: 'choices', [operator]: true, class: 'selected' });
    assert.equal(getClassRuleOperator(next), operator);
    assert.deepEqual(setClassRuleOperator(next, 'includes'), { attr: 'choices', includes: '', class: 'selected' });
  }
  assert.deepEqual(setClassRuleOperator(arrayRule, 'when'), { attr: 'choices', when: false, class: 'selected' });
});

test('array class, style, and HTML attribute conditions agree across previews and generated JSX', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const renderLive = await loadLiveRenderer();
  const definitions = { choices: { type: 'array' } };
  for (const [condition, cases] of [
    [{ isEmpty: true }, [[[], true], [['x'], false], [null, false], ['', false]]],
    [{ isNotEmpty: true }, [[[], false], [[{}], true], [undefined, false]]],
    [{ includes: 0 }, [[[0], true], [['0'], false], [[false], false]]],
    [{ includes: false }, [[[false], true], [[0], false]]],
    [{ includes: '' }, [[[''], true], [[], false]]],
  ]) {
    const rule = { attr: 'choices', ...condition };
    const node = { tag: 'div', text: 'Content', attrs: {
      classnames: [{ ...rule, class: 'matched' }],
      style: { color: { ...rule, value: 'red' } },
    }, htmlAttrs: { title: { ...rule, value: 'matched' } }, children: [] };
    assert.equal(validateNode(node, 'root', definitions), null);
    const components = [];
    for (const jsx of [previewJsx('example', [node], definitions), renderElementsToJsx('example', [node], definitions)]) {
      const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
      const { code } = await transformAsync(source, {
        babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
      });
      components.push(Function('React', 'defaultAttributes', `${code}\nreturn Example;`)(React, {}));
    }
    for (const [choices, expected] of cases) {
      const args = { choices };
      for (const html of [previewHtml([node], args), renderToStaticMarkup(renderLive(node, definitions, args)),
        ...components.map((Component) => renderToStaticMarkup(React.createElement(Component, args)))]) {
        assert.equal(html.includes('class="matched"'), expected, html);
        assert.equal(/color:\s*red/.test(html), expected, html);
        assert.equal(html.includes('title="matched"'), expected, html);
      }
    }
    const projectRule = { ...rule, attr: 'project.choices', source: 'project', class: 'matched' };
    assert.deepEqual(evaluateClassnames([projectRule], {}, null, { project: { choices: cases[0][0] } }),
      cases[0][1] ? ['matched'] : []);
  }
  for (const condition of [
    { isEmpty: false }, { isNotEmpty: false }, { isEmpty: true, includes: '' },
    { includes: false, when: false }, { includes: {} }, { includes: NaN },
  ]) {
    const rule = { attr: 'choices', ...condition };
    assert.ok(validateClassnames([{ ...rule, class: 'matched' }], { root: true }));
    assert.ok(validateStyle({ color: { ...rule, value: 'red' } }));
    assert.match(validateNode({ tag: 'div', htmlAttrs: { title: { ...rule, value: 'matched' } } },
      'root', definitions), /attribute|condition/);
  }
});

test('element output omits binding markers while keeping content and tag bindings', () => {
  const node = {
    tag: 'h4',
    tagBind: 'headingLevel',
    bind: 'title',
    text: 'Fallback',
    attrs: { classnames: [] },
    children: [],
  };
  const html = renderNodeToHtml(node);
  const preview = previewHtml([node], { title: 'Heading', headingLevel: 'h2' });
  assert.equal(html, '<h4>Fallback</h4>');
  assert.equal(preview, '<h2>Heading</h2>');
  for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
    assert.doesNotMatch(jsx, /data-(?:tag-)?bind/);
    assert.match(jsx, /values\.title \|\| "Fallback"/);
    assert.match(jsx, /values\["headingLevel"\]/);
    assert.match(jsx, /<Tag0(?:\s|>)/);
  }
  assert.equal(node.bind, 'title');
  assert.equal(node.tagBind, 'headingLevel');
});

test('generated tag bindings share non-void string enforcement with live previews', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const node = { tag: 'h4', tagBind: 'heading', text: 'Heading', attrs: { classnames: ['heading'] }, children: [] };
  for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
    const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
    const { code } = await transformAsync(source, {
      babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
    });
    const Component = Function('React', 'defaultAttributes', `${code}; return Example;`)(React, {});
    for (const value of ['h2', ' H3 ', 'img', 'bad tag', 2, {}, undefined]) {
      const tag = resolveTagName('h4', value);
      assert.equal(renderToStaticMarkup(React.createElement(Component, { heading: value })),
        `<${tag} class="heading">Heading</${tag}>`);
    }
  }
});

test('element inner text interpolates control values in previews and generated JSX', () => {
  const text = 'Hello {{name}}, {{name}}: {{count}} / {{missing}} ` ${literal} \\';
  const values = { name: 'Ada', count: 0, missing: null };
  const expected = 'Hello Ada, Ada: 0 /  ` ${literal} \\';
  const node = { tag: 'p', text, attrs: { classnames: [] }, children: [] };
  const expression = interpolatedTextExpression(text);

  assert.equal(Function('values', `return ${expression};`)(values), expected);
  assert.equal(previewHtml([node], values), `<p>${expected}</p>`);
  assert.match(renderNodeToHtml(node), /\{\{name\}\}/);
  for (const jsx of [previewJsx('example', [node], {}, values), renderElementsToJsx('example', [node])]) {
    assert.ok(jsx.includes(`{${expression}}`));
  }
  assert.match(previewJsx('example', [node], {}, values), /"name":"Ada"/);
  assert.match(previewJsx('example', [node], {}, values), /"count":0/);
});

test('interpolated inner text remains a fallback for bound content and works with children', () => {
  const node = {
    tag: 'div',
    bind: 'title',
    text: 'Hello {{name}}',
    attrs: { classnames: [] },
    children: [{ tag: 'span', text: '{{count}}', attrs: { classnames: [] }, children: [] }],
  };
  const expression = interpolatedTextExpression(node.text);
  assert.match(previewHtml([node], { title: '', name: 'Ada', count: false }), /Hello Ada[\s\S]*<span>false<\/span>/);
  assert.match(previewHtml([node], { title: 'Welcome', name: 'Ada' }), />\n  Welcome/);
  for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
    assert.ok(jsx.includes(`{values.title || ${expression}}`));
    assert.ok(jsx.includes(`{${interpolatedTextExpression('{{count}}')}}`));
  }
});

test('generated JSX renders interpolated text and bound fallbacks', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const node = {
    tag: 'div',
    bind: 'title',
    text: 'Hello "{{name}}" ` ${literal} \\ {{missing}}',
    attrs: { classnames: [] },
    children: [{ tag: 'span', text: '{{count}}', attrs: { classnames: [] }, children: [] }],
  };
  const values = { title: '', name: '<Ada>', count: false };

  for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
    const source = jsx
      .replace(/^import .*;\n/gm, '')
      .replace('export default function', 'function');
    const result = await transformAsync(source, {
      babelrc: false,
      configFile: false,
      presets: [['@babel/preset-react', { runtime: 'classic' }]],
    });
    const Component = Function('React', 'defaultAttributes', `${result.code}\nreturn Example;`)(React, {});
    const render = (props) => renderToStaticMarkup(React.createElement(Component, props));
    assert.ok(render(values).includes('Hello &quot;&lt;Ada&gt;&quot; ` ${literal} \\ <span>false</span>'));
    assert.ok(render({ ...values, title: 'Welcome' }).includes('Welcome<span>false</span>'));
  }
});

test('element visibility validates rules and omits unmatched subtrees from HTML previews', () => {
  const child = {
    tag: 'span', text: 'Child', attrs: { classnames: [] }, children: [],
    visibility: { attr: 'count', notWhen: 0 },
  };
  const node = {
    tag: 'div', text: 'Parent', attrs: { classnames: [] }, children: [child],
    visibility: { attr: 'show', when: true },
  };
  const keys = ['show', 'count'];
  assert.equal(validateNode(node, 'root', keys), null);
  assert.equal(previewHtml([node], { show: false, count: 1 }), '');
  assert.equal(previewHtml([node], { show: null, count: 1 }), '');
  assert.equal(previewHtml([node], { show: true, count: 0 }), '<div>\n  Parent\n</div>');
  assert.equal(previewHtml([node], { show: true }), '<div>\n  Parent\n</div>');
  assert.match(previewHtml([node], { show: true, count: 1 }), /<span>Child<\/span>/);
  assert.match(renderNodeToHtml(node), /<span>Child<\/span>/);
  const falseCondition = { ...node, children: [], visibility: { attr: 'show', when: false } };
  assert.equal(previewHtml([falseCondition], { show: false }), '<div>Parent</div>');
  assert.equal(previewHtml([falseCondition], { show: 0 }), '');

  for (const visibility of [
    { attr: '', when: true },
    { attr: 'unknown', when: true },
    { attr: 'show' },
    { attr: 'show', when: NaN },
    { attr: 'show', when: true, extra: true },
    null,
  ]) {
    const invalid = { ...node, visibility };
    assert.match(validateNode(invalid, 'root', keys), /visibility/i);
    const [preview] = previewableElements([invalid], keys);
    assert.equal(preview.visibility, undefined);
    assert.match(previewHtml([preview], { count: 1 }), /Parent/);
  }
});

test('project visibility matches in live, HTML, and generated JSX previews', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const renderLive = await loadLiveRenderer();
  const args = { 'project.flag': 'conflicting Control' };
  const cases = [
    [{ attr: 'project.flag', source: 'project', when: false }, false, true],
    [{ attr: 'project.flag', source: 'project', when: false }, 0, false],
    [{ attr: 'project.flag', source: 'project', notWhen: 'other' }, null, false],
    [{ attr: 'project.flag', source: 'project', isEmpty: true }, [], true],
    [{ attr: 'project.flag', source: 'project', isNotEmpty: true }, [0], true],
    [{ attr: 'project.flag', source: 'project', includes: 0 }, ['0'], false],
    [{ attr: 'project.flag', source: 'project', includes: 0 }, [0], true],
  ];
  for (const [visibility, value, expected] of cases) {
    const node = { tag: 'div', text: 'Visible', visibility, children: [] };
    const project = { flag: value };
    assert.equal(validateNode(node, 'root', {}, args, false, project), null);
    assert.deepEqual(previewableElements([node], {}, args, false, project)[0].visibility, visibility);
    assert.equal(previewHtml([node], args, 0, {}, true, project).includes('Visible'), expected);
    assert.equal(renderNodeToHtml(node, 0, {}, project).includes('Visible'), expected);
    assert.equal(renderToStaticMarkup(renderLive(node, {}, args, 'root', true, project)).includes('Visible'), expected);
    for (const source of [previewJsx('example', [node], {}, args, project), renderElementsToJsx('example', [node], {}, project)]) {
      const code = source.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
      const result = await transformAsync(code, {
        babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
      });
      const Component = Function('React', 'defaultAttributes', `${result.code}\nreturn Example;`)(React, {});
      assert.equal(renderToStaticMarkup(React.createElement(Component, args)).includes('Visible'), expected);
    }
  }
  const missing = { tag: 'div', visibility: { attr: 'project.missing', source: 'project', when: true }, children: [] };
  assert.match(validateNode(missing, 'root', {}, args, false, {}), /Unknown visibility attribute/);
  assert.equal(previewableElements([missing], {}, args, false, {})[0].visibility, undefined);
  assert.throws(() => previewHtml([missing], args), /Unknown project attribute/);
  const component = { tag: 'div', text: 'Component', visibility: { attr: 'project.flag', when: 'control' } };
  const values = { 'project.flag': 'control' };
  assert.equal(validateNode(component, 'root', { 'project.flag': {} }, values, false, { flag: 'other' }), null);
  assert.match(previewHtml([component], values, 0, {}, true, { flag: 'other' }), /Component/);
  assert.match(renderToStaticMarkup(renderLive(component, {}, values, 'root', true, { flag: 'other' })), /Component/);
  const projectRule = { ...component, visibility: { ...component.visibility, source: 'project' } };
  assert.match(validateNode(projectRule, 'root', { 'project.flag': {} }, values, false, {}), /Unknown visibility attribute/);
  assert.doesNotMatch(previewJsx('example', [projectRule], {}, values, { flag: 'control' }), /Live Controls args/);
});

test('live preview uses project content and tag bindings instead of similarly named Controls', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const renderLive = await loadLiveRenderer();
  const node = {
    tag: 'div', tagBind: 'project.heading', tagBindSource: 'project',
    bind: 'project.title', bindSource: 'project', text: 'Fallback', children: [],
  };
  assert.equal(renderToStaticMarkup(renderLive(node, {}, {
    'project.heading': 'h3', 'project.title': 'Control',
  }, 'root', true, { heading: 'h2', title: 'Project' })), '<h2>Project</h2>');
});

test('array visibility matches typed members and empty arrays across previews and generated JSX', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const renderLive = await loadLiveRenderer();
  const definitions = { choices: { type: 'array' } };
  const cases = [
    { rule: { attr: 'choices', isEmpty: true }, values: [
      [[], true], [[''], false], [null, false], ['not an array', false], [undefined, false],
    ] },
    { rule: { attr: 'choices', isNotEmpty: true }, values: [
      [[], false], [[''], true], [[{}], true], [null, false], ['not an array', false], [undefined, false],
    ] },
    { rule: { attr: 'choices', includes: 0 }, values: [
      [[0], true], [['0'], false], [[false], false], [[], false], [null, false], ['0', false],
    ] },
    { rule: { attr: 'choices', includes: false }, values: [
      [[false], true], [[0], false], [[{ value: false }], false],
    ] },
  ];
  for (const { rule, values } of cases) {
    const node = { tag: 'div', text: 'Visible', visibility: rule, children: [] };
    assert.equal(validateNode(node, 'root', definitions), null);
    const components = [];
    for (const source of [previewJsx('example', [node], definitions), renderElementsToJsx('example', [node], definitions)]) {
      const stripped = source.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
      const result = await transformAsync(stripped, {
        babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
      });
      components.push(Function('React', 'defaultAttributes', `${result.code}\nreturn Example;`)(React, {}));
    }
    for (const [value, expected] of values) {
      const args = { choices: value };
      assert.equal(matchesCondition(rule, args), expected);
      assert.equal(previewHtml([node], args).includes('Visible'), expected);
      assert.equal(renderToStaticMarkup(renderLive(node, definitions, args)).includes('Visible'), expected);
      for (const Component of components) {
        assert.equal(renderToStaticMarkup(React.createElement(Component, args)).includes('Visible'), expected);
      }
    }
  }
  for (const visibility of [
    { attr: 'choices', isEmpty: false },
    { attr: 'choices', isNotEmpty: false },
    { attr: 'choices', isEmpty: true, isNotEmpty: true },
    { attr: 'choices', isNotEmpty: true, when: true },
    { attr: 'choices', isEmpty: true, includes: 'x' },
    { attr: 'choices', includes: 'x', when: true },
    { attr: 'choices', includes: {} },
    { attr: 'choices', includes: NaN },
  ]) {
    const node = { tag: 'div', visibility };
    assert.match(validateNode(node, 'root', definitions), /visibility/i);
    assert.equal(previewableElements([node], definitions)[0].visibility, undefined);
  }
});

test('generated JSX evaluates root and nested element visibility', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const node = {
    tag: 'div', text: '', attrs: { classnames: [] },
    visibility: { attr: 'show', when: true },
    children: [{
      tag: 'span', text: '{{label}}', attrs: { classnames: [] }, children: [],
      visibility: { attr: 'count', notWhen: 0 },
    }],
  };

  for (const nodes of [[node], [{ tag: 'hr', attrs: { classnames: [] }, children: [] }, node]]) {
    for (const jsx of [previewJsx('example', nodes), renderElementsToJsx('example', nodes)]) {
      const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
      const result = await transformAsync(source, {
        babelrc: false,
        configFile: false,
        presets: [['@babel/preset-react', { runtime: 'classic' }]],
      });
      const Component = Function('React', 'defaultAttributes', `${result.code}\nreturn Example;`)(React, {});
      const render = (props) => renderToStaticMarkup(React.createElement(Component, props));
      assert.doesNotMatch(render({ show: false, count: 2, label: 'Visible' }), /<div|Visible/);
      assert.doesNotMatch(render({ show: true, count: 0, label: 'Visible' }), /<span|Visible/);
      assert.doesNotMatch(render({ show: true, count: null, label: 'Visible' }), /<span|Visible/);
      assert.match(render({ show: true, count: 2, label: 'Visible' }), /<span>Visible<\/span>/);
    }
  }
});

test('live preview requests the draft on iframe mount and renders its visibility and text', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const source = fs.readFileSync(new URL('../src/addons/element-builder/livePreviewDecorator.jsx', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace(/^export \{.*\} from .*;\n/gm, '')
    .replace(/^export /gm, '');
  const result = await transformAsync(source, {
    babelrc: false,
    configFile: false,
    presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const handlers = new Map();
  const channel = {
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(handler);
    },
    off(event, handler) { handlers.get(event)?.delete(handler); },
    emit(event, payload) { handlers.get(event)?.forEach((handler) => handler(payload)); },
  };
  const node = {
    tag: 'div', visibility: { attr: 'show', when: true },
    text: 'Hello {{name}}', attrs: { classnames: ['name-{{name}}'] }, children: [],
  };
  let state = null;
  let cleanup;
  const useState = () => [state, (value) => { state = typeof value === 'function' ? value(state) : value; }];
  const useEffect = (effect) => { if (!cleanup) cleanup = effect(); };
  channel.on(LIVE_PREVIEW_READY_EVENT, ({ storyId }) => {
    channel.emit(LIVE_PREVIEW_EVENT, {
      storyId, elements: [node], args: { show: true, name: 'Ada' },
    });
  });
  const decorator = Function(
    'React', 'addons', 'useEffect', 'useState', 'evaluateClassnames', 'matchesVisibility', 'interpolateWithArgs', 'resolveLiveHtmlAttrs', 'resolveTagName', 'getMetadataBindingKey', 'projectAttribute',
    'LIVE_PREVIEW_EVENT', 'LIVE_PREVIEW_CLEAR_EVENT', 'LIVE_PREVIEW_READY_EVENT', 'reactStyleObject', 'withInnerText', 'itemContent', 'itemField', 'repeatItems', 'repeatProjectItems', 'scopedValue',
    `${result.code}\nreturn elementBuilderPreviewDecorator;`
  )(React, { getChannel: () => channel }, useEffect, useState, evaluateClassnames, matchesVisibility, interpolateWithArgs, resolveLiveHtmlAttrs, resolveTagName, getMetadataBindingKey, projectAttribute, LIVE_PREVIEW_EVENT, LIVE_PREVIEW_CLEAR_EVENT, LIVE_PREVIEW_READY_EVENT, reactStyleObject, withInnerText, itemContent, itemField, repeatItems, repeatProjectItems, scopedValue);
  const context = { id: 'example', args: {} };
  /** Wrap the story as a component-level decorator would. */
  const wrapper = (Story) => React.createElement(React.Fragment, null,
    React.createElement('header', null, 'Page header'),
    React.createElement(Story),
    React.createElement('footer', null, 'Page footer'));
  const decorated = defaultDecorateStory(
    (storyContext) => storyContext.originalStoryFn(storyContext.args, storyContext),
    [wrapper, decorator]
  );
  const render = () => {
    const html = renderToStaticMarkup(decorated({ ...context,
      originalStoryFn: () => React.createElement('p', null, 'Saved story') }));
    assert.ok(html.startsWith('<header>Page header</header>'));
    assert.ok(html.endsWith('<footer>Page footer</footer>'));
    return html.replace('<header>Page header</header>', '').replace('<footer>Page footer</footer>', '');
  };
  render();
  assert.equal(render(), '<div class="name-Ada">Hello Ada</div>');
  context.args = { show: true, name: 'Changed in Controls' };
  assert.equal(render(), '<div class="name-Changed in Controls">Hello Changed in Controls</div>');
  context.args = {};
  channel.emit(LIVE_PREVIEW_EVENT, {
    storyId: 'example', elements: [node], args: { show: false, name: 'Ada' },
  });
  assert.equal(render(), '');
  const withChild = {
    ...node,
    children: [{ tag: 'a', text: 'New element', htmlAttrs: { href: '/{{name}}', 'aria-label': 'New {{name}}' }, children: [] }],
  };
  channel.emit(LIVE_PREVIEW_EVENT, {
    storyId: 'example', ownerId: 'editing-builder', elements: [withChild], args: { show: true, name: 'Ada' },
  });
  assert.equal(render(), '<div class="name-Ada">Hello Ada<a href="/Ada" aria-label="New Ada">New element</a></div>');
  channel.emit(LIVE_PREVIEW_CLEAR_EVENT, { storyId: 'example', ownerId: 'other-builder' });
  assert.equal(render(), '<div class="name-Ada">Hello Ada<a href="/Ada" aria-label="New Ada">New element</a></div>');
  channel.emit(LIVE_PREVIEW_CLEAR_EVENT, { storyId: 'example', ownerId: 'editing-builder' });
  assert.equal(render(), '<p>Saved story</p>');
  channel.emit(LIVE_PREVIEW_EVENT, { storyId: 'example', elements: [] });
  assert.equal(render(), '');
  channel.emit(LIVE_PREVIEW_EVENT, {
    storyId: 'example',
    elements: [{ tag: 'a', repeat: 'links', bind: 'item.label', htmlAttrs: {
      href: '{{item.href}}', target: { attr: 'item.external', when: true, value: '_blank' },
    }, children: [
      { tag: 'span', text: ' external', visibility: { attr: 'item.external', when: true }, children: [] },
    ] }],
    args: { links: [
      { label: 'Docs', href: '/docs', external: true },
      { label: 'Contact', href: '/contact', external: false },
    ] },
  });
  assert.equal(render(), '<a href="/docs" target="_blank">Docs<span> external</span></a><a href="/contact">Contact</a>');
  cleanup();
});

test('live HTML attributes match JSX binding and boolean semantics', () => {
  const attrs = {
    tabindex: '0',
    disabled: '{{disabled}}',
    readonly: 'false',
    required: '',
    href: '/{{path}}',
    class: 'reserved',
    'bad name': 'invalid',
  };
  assert.deepEqual(resolveLiveHtmlAttrs(attrs, { disabled: false, path: 'example' }), {
    tabIndex: '0',
    disabled: false,
    readOnly: false,
    required: true,
    href: '/example',
  });
  assert.equal(resolveLiveHtmlAttrs(attrs, { disabled: true }).disabled, true);
});

test('Element Builder applies attrs.style to the corresponding element in previews and generated JSX', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const node = {
    tag: 'div',
    attrs: { style: { color: 'rebeccapurple', opacity: 0.5, 'margin-top': '4px' } },
    children: [],
  };
  assert.match(previewHtml([node]), /style="color: rebeccapurple; opacity: 0.5; margin-top: 4px"/);
  assert.match(renderNodeToHtml(node), /style="color: rebeccapurple; opacity: 0.5; margin-top: 4px"/);

  const renderLiveNode = await loadLiveRenderer();
  const expected = '<div style="color:rebeccapurple;opacity:0.5;margin-top:4px"></div>';
  assert.equal(renderToStaticMarkup(renderLiveNode(node)), expected);
  const generated = renderElementsToJsx('example', [node]);
  assert.match(generated, /style=\{\{"color": "rebeccapurple", "opacity": 0\.5, "marginTop": "4px"\}\}/);
  const source = generated.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
  const { code } = await transformAsync(source, {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const Component = Function('React', 'defaultAttributes', `${code}\nreturn Example;`)(React, {});
  assert.equal(renderToStaticMarkup(React.createElement(Component)), expected.replace('<div ', '<div class="" '));
});

test('Element Builder resolves style placeholders from Controls without changing templates', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const node = { tag: 'div', attrs: { style: {
    'background-color': '{{contentBgColor}}', opacity: '{{opacity}}',
    marginTop: 'calc({{spacing}} * 1px)', color: '{{missing}}',
  } }, children: [] };
  const original = JSON.stringify(node);
  const renderLive = await loadLiveRenderer();
  const components = [];
  for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
    const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
    const { code } = await transformAsync(source, {
      babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
    });
    components.push(Function('React', 'defaultAttributes', `${code}\nreturn Example;`)(React, {}));
  }
  for (const contentBgColor of ['blue', '#bb1d1d']) {
    const values = { contentBgColor, opacity: 0, spacing: 4 };
    const live = renderLive(node, {}, values);
    assert.deepEqual(live.props.style, {
      backgroundColor: contentBgColor, opacity: 0, marginTop: 'calc(4 * 1px)',
    });
    const html = previewHtml([node], values);
    assert.ok(html.includes(`background-color: ${contentBgColor}`));
    assert.doesNotMatch(html, /\{\{/);
    for (const Component of components) {
      const rendered = renderToStaticMarkup(React.createElement(Component, values));
      assert.ok(rendered.includes(`background-color:${contentBgColor}`));
      assert.ok(rendered.includes('opacity:0'));
      assert.doesNotMatch(rendered, /\{\{/);
    }
  }
  assert.equal(JSON.stringify(node), original);
  assert.match(renderNodeToHtml(node), /\{\{contentBgColor\}\}/);
});

test('Element Builder omits empty style values and attributes across previews and generated output', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const renderLive = await loadLiveRenderer();
  /** Exercise post-update cleanup without deleting a populated style or another attribute. */
  const checkStyleCleanup = (ref) => {
    const attributes = new Map([['style', ''], ['data-test', 'keep']]);
    const element = { getAttribute: (name) => attributes.get(name) ?? null,
      removeAttribute: (name) => attributes.delete(name) };
    ref(element);
    assert.equal(attributes.has('style'), false);
    assert.equal(attributes.get('data-test'), 'keep');
    attributes.set('style', 'color: red;');
    ref(element);
    assert.equal(attributes.get('style'), 'color: red;');
    ref(null);
  };
  const definitions = {
    attrs: { style: { backgroundColor: '' } },
    theme: { attrs: { style: { color: 'red' } } },
  };
  const rule = { attr: 'layout', when: 'none', value: '{{titleColor}}' };
  const styles = [
    { color: rule },
    { color: '{{titleColor}}', '--empty': '{{titleColor}}' },
    { color: ' \t ', '--empty': '', outlineColor: null },
    { color: { ...rule, value: '' } },
    { color: rule, opacity: { attr: 'layout', when: 'none', value: '{{opacity}}' }, display: 'flex' },
  ];
  for (const [index, style] of styles.entries()) {
    const node = { tag: 'div', metadataBind: 'theme', attrs: { style }, children: [] };
    const original = JSON.stringify(node);
    const mixed = index === styles.length - 1;
    const expectedStyle = mixed ? { opacity: 0, display: 'flex' } : {};
    const expectedMarkup = mixed ? '<div style="opacity:0;display:flex"></div>' : '<div></div>';
    const components = [];
    for (const jsx of [previewJsx('example', [node], definitions), renderElementsToJsx('example', [node], definitions)]) {
      if (index === 2 || index === 3) assert.doesNotMatch(jsx, /style=/);
      const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
      const { code } = await transformAsync(source, {
        babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
      });
      components.push(Function('React', 'defaultAttributes', `${code}; return Example;`)(React, {}));
    }
    for (const titleColor of [undefined, null, '', ' \t\n ']) {
      const values = { layout: 'none', titleColor, opacity: 0 };
      assert.deepEqual(reactStyleObject(style, values), expectedStyle);
      assert.deepEqual(Function('values', `return ${styleObjectExpression(style)};`)(values), expectedStyle);
      const live = renderLive(node, definitions, values, 'root', true);
      assert.equal(Object.hasOwn(live.props, 'style'), mixed);
      checkStyleCleanup(live.ref);
      assert.equal(renderToStaticMarkup(live), expectedMarkup);
      assert.equal(previewHtml([node], values, 0, definitions).replaceAll(': ', ':').replaceAll('; ', ';'), expectedMarkup);
      for (const Component of components) {
        const element = Component(values);
        assert.deepEqual(element.props.style || {}, expectedStyle);
        if (index !== 2 && index !== 3) checkStyleCleanup(element.ref);
        assert.equal(renderToStaticMarkup(element).replace(' class=""', ''), expectedMarkup);
      }
    }
    assert.equal(JSON.stringify(node), original);
    if (!mixed && index !== 1) assert.equal(renderNodeToHtml(node, 0, definitions), '<div></div>');
  }
});

test('element class rules use their selected attribute in previews and generated JSX', () => {
  const rules = [
    'card',
    { when: 'custom', class: 'card-default' },
    { notWhen: 'custom', template: 'card-{{value}}' },
  ];
  const node = { tag: 'div', classBind: 'layout', bind: 'title', attrs: { classnames: rules }, children: [] };
  for (const [layout, expected] of [['custom', 'card-default'], ['standout', 'card-standout']]) {
    const values = { layout, title: 'Heading' };
    assert.match(previewHtml([node], values), new RegExp(`class="card ${expected}"`));
    for (const jsx of [previewJsx('example', [node]), renderElementsToJsx('example', [node])]) {
      const expressions = jsx.split('className={[')[1].split('].filter(Boolean)')[0];
      const classes = Function('values', `return [${expressions}].filter(Boolean).join(' ');`)(values);
      assert.equal(classes, `card ${expected}`);
    }
  }
});

test('static element classes interpolate Controls without changing conditional or attribute classes', async () => {
  const { transformAsync } = await import('@babel/core');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const node = {
    tag: 'div',
    attrs: { classnames: [
      'card',
      'style-{{layout}}-{{count}}-{{enabled}}',
      '{{missing}}',
      'literal-`-${expression}-\\-{{layout}}',
      { attr: 'layout', when: 'wide', class: 'condition-{{value}}-{{enabled}}' },
    ] },
    children: [],
  };
  const definitions = { attrs: { classnames: ['root-{{layout}}'], id: 'root-{{layout}}' } };
  const values = { layout: 'wide', count: 0, enabled: false, missing: null };
  const expected = 'root-wide card style-wide-0-false literal-`-${expression}-\\-wide condition-wide-{{enabled}}';
  assert.equal(previewHtml([node], values, 0, definitions), `<div class="${expected}" id="root-wide"></div>`);
  assert.match(renderNodeToHtml(node), /style-\{\{layout\}\}-\{\{count\}\}/);
  const escapedNode = { tag: 'div', attrs: { classnames: ['value-{{value}}', '{{absent}}'] }, children: [] };
  assert.equal(previewHtml([escapedNode], { value: '"&<>' }), '<div class="value-&quot;&amp;&lt;&gt;"></div>');

  const preview = previewJsx('example', [node], definitions, values);
  assert.match(preview, /"layout":"wide"/);
  assert.match(preview, /"count":0/);
  assert.match(preview, /"enabled":false/);
  for (const jsx of [preview, renderElementsToJsx('example', [node], definitions)]) {
    const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
    const result = await transformAsync(source, {
      babelrc: false,
      configFile: false,
      presets: [['@babel/preset-react', { runtime: 'classic' }]],
    });
    const Component = Function('React', 'defaultAttributes', `${result.code}\nreturn Example;`)(React, {});
    assert.equal(renderToStaticMarkup(React.createElement(Component, values)), `<div class="${expected}" id="root-wide"></div>`);
  }
  const renderLiveNode = await loadLiveRenderer();
  assert.equal(
    renderToStaticMarkup(renderLiveNode(node, definitions, values, 'root', true)),
    `<div class="${expected}" id="root-wide"></div>`
  );
});

test('element class rules can bind different attributes and preserve legacy bindings', () => {
  const nodes = [{
    tag: 'div',
    classBind: 'layout',
    attrs: { classnames: [
      'card',
      { when: 'custom', class: 'card-default' },
      { attr: 'visible', when: false, class: 'is-hidden' },
      { attr: 'count', when: 0, notWhen: 1, template: 'count-{{value}}' },
    ] },
    children: [],
  }];
  const keys = ['layout', 'visible', 'count'];
  assert.equal(validateNode(nodes[0], 'root', keys), null);
  const values = { layout: 'custom', visible: false, count: 0 };
  assert.match(previewHtml(nodes, values), /class="card card-default is-hidden count-0"/);
  for (const jsx of [previewJsx('example', nodes), renderElementsToJsx('example', nodes)]) {
    const expressions = jsx.split('className={[')[1].split('].filter(Boolean)')[0];
    assert.equal(
      Function('values', `return [${expressions}].filter(Boolean).join(' ');`)(values),
      'card card-default is-hidden count-0'
    );
  }
  assert.match(validateNode({ ...nodes[0], attrs: { classnames: [{ attr: 'missing', when: true, class: 'x' }] } }, 'root', keys), /Unknown/);
  assert.match(validateNode({ ...nodes[0], attrs: { classnames: [{ attr: 'count', when: NaN, class: 'x' }] } }, 'root', keys), /finite number/);
});

test('incomplete class entries are excluded from previews but remain invalid for saving', () => {
  const node = {
    tag: 'div',
    attrs: { classnames: ['card', '', { attr: 'layout', when: 'custom', class: '' }, { attr: 'layout', when: 'custom', class: 'valid' }] },
    children: [],
  };
  assert.match(validateNode(node, 'root', ['layout']), /classnames/);
  const [preview] = previewableElements([node], ['layout']);
  assert.equal(node.attrs.classnames.length, 4);
  assert.deepEqual(preview.attrs.classnames, ['card', { attr: 'layout', when: 'custom', class: 'valid' }]);
  assert.match(previewHtml([preview], { layout: 'custom' }), /class="card valid"/);
});

test('builder preserves mixed class rules when editing root and attribute definitions', async () => {
  const source = fs.readFileSync(new URL('../src/addons/attribute-builder/formModel.js', import.meta.url), 'utf8');
  const config = fs.readFileSync(new URL('../src/addons/attribute-builder/builder.json', import.meta.url), 'utf8');
  const moduleSource = source.replace("import builderConfig from './builder.json';", `const builderConfig = ${config};`)
    .replace("'../../utils/interpolation.js'", JSON.stringify(new URL('../src/utils/interpolation.js', import.meta.url).href));
  const model = await import(`data:text/javascript,${encodeURIComponent(moduleSource)}`);
  const rootForm = model.rootAttrsToForm(attributes.attrs, 'Card');
  assert.deepEqual(model.formToRootAttrs(rootForm), attributes.attrs);
  const definition = { label: 'Layout', type: 'string', attrs: attributes.layout.attrs };
  const form = model.attributeToForm('layout', definition, 'custom');
  assert.deepEqual(model.formToPayload(form).definition.attrs, definition.attrs);
  assert.throws(() => model.parseAttrsFields('[{"when":', '', ''), SyntaxError);
  assert.deepEqual(model.parseAttrsFields('[&>span]:block', '', ''), {
    classnames: '[&>span]:block',
  });
});

test('element builder applies conditional root classes without unbound attribute classes', () => {
  const nodes = [{ tag: 'div', attrs: { classnames: [] }, children: [] }];
  const html = previewHtml(nodes, { layout: 'custom' }, 0, attributes);
  assert.match(html, /class="card custom-root"/);
  const preview = previewJsx('example', nodes, attributes);
  const generated = renderElementsToJsx('example', nodes, attributes);
  for (const jsx of [preview, generated]) {
    assert.match(jsx, /values\["layout"\] === "custom"/);
    assert.doesNotMatch(jsx, /"card-default"|extra-\{\{value\}\}/);
  }
});

test('root and bound child classes stay on their respective elements across outputs', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { transformAsync } = await import('@babel/core');
  const definitions = {
    attrs: { classnames: ['card', 'card-{{layout}}', { attr: 'layout', when: 'wide', class: 'wide-root' }] },
    image: { attrs: { classnames: ['card-image-top'] } },
    title: { attrs: { classnames: ['card-title'] } },
    unused: { attrs: { classnames: [{ when: true, class: 'unused-class' }] } },
  };
  const node = {
    tag: 'div', attrs: { classnames: ['local-root'] }, children: [
      { tag: 'img', metadataBind: 'image', attrs: { classnames: [] }, children: [] },
      { tag: 'h4', bind: 'title', attrs: { classnames: [] }, children: [] },
    ],
  };
  const values = { layout: 'wide', title: 'Heading', unused: true, className: 'extra-root' };
  const expected = '<div class="card card-wide wide-root local-root extra-root"><img class="card-image-top"/><h4 class="card-title">Heading</h4></div>';
  assert.equal(
    previewHtml([node], values, 0, definitions).replace('<img class="card-image-top">', '<img class="card-image-top"/>').replace(/\n\s*/g, ''),
    expected
  );
  const renderLiveNode = await loadLiveRenderer();
  assert.equal(renderToStaticMarkup(renderLiveNode(node, definitions, values, 'root', true)), expected);
  for (const jsx of [previewJsx('example', [node], definitions, values), renderElementsToJsx('example', [node], definitions)]) {
    const source = jsx.replace(/^import .*;\n/gm, '').replace('export default function', 'function');
    const { code } = await transformAsync(source, {
      babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
    });
    const Component = Function('React', 'defaultAttributes', `${code}\nreturn Example;`)(React, {});
    assert.equal(renderToStaticMarkup(React.createElement(Component, values)), expected);
  }
});


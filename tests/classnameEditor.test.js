import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { build } from 'esbuild';
import { evaluateClassnames, validateClassnames } from '../src/utils/classnameRules.js';

/** Bundle the editor components and form model for lightweight tree-based tests. */
async function loadEditor() {
  const result = await build({
    stdin: {
      contents: `export { HtmlAttrsSection, OptionsAndConditionSection } from '../src/addons/attribute-builder/sections.jsx';
export { ClassnamesEditor } from '../src/addons/shared/ClassnamesEditor.jsx';
export { attributeToForm, rootAttrsToForm, formToPayload, formToRootAttrs } from '../src/addons/attribute-builder/formModel.js';`,
      resolveDir: import.meta.dirname,
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, external: ['react'],
  });

  const react = {
    ...React,
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect() {},
  };
  const module = { exports: {} };
  Function('require', 'module', 'exports', result.outputFiles[0].text)(
    (name) => { assert.equal(name, 'react'); return react; }, module, module.exports
  );
  return module.exports;
}

/** Render the editor component tree and expose controls for direct event testing. */
function mountEditor(model, initial, attrKeys = [], componentDir = '', diviEnabled = false, projectKeys = [], section = 'HtmlAttrsSection') {
  const form = initial;
  let tree;
  let components;
  // Expand function components recursively so the test can interact with native controls.
  const expand = (node) => {
    if (Array.isArray(node)) return node.map(expand);
    if (!React.isValidElement(node)) return node;
    if (typeof node.type === 'function') {
      components.push(node);
      return expand(node.type(node.props));
    }
    return { type: node.type, props: { ...node.props, children: expand(node.props.children) } };
  };
  const render = () => {
    components = [];
    tree = expand(model[section]({
      form, attrKeys, projectKeys, componentDir, diviEnabled, update: (field, value) => { form[field] = value; },
    }));
  };
  const find = (predicate) => {
    const visit = (node) => {
      if (Array.isArray(node)) return node.flatMap(visit);
      if (!node || typeof node !== 'object') return [];
      return [...(predicate(node) ? [node] : []), ...visit(node.props?.children)];
    };
    return visit(tree);
  };
  const control = (label) => {
    const labels = find((node) => node.type === 'label' &&
      (Array.isArray(node.props.children) ? node.props.children : [node.props.children])
        .filter((child) => typeof child === 'string' || typeof child === 'number').join('') === label);
    assert.equal(labels.length, 1, `Expected one ${label}`);
    return labels[0].props.children.find((child) => child && typeof child === 'object');
  };
  const change = (label, value) => {
    control(label).props.onChange({ target: { value } });
    render();
  };
  const button = (label) => find((node) => node.type === 'button' && node.props.children === label)[0];
  render();
  return { form, render, find, control, change, button, components: () => components };
}

test('Attribute Builder selects project attributes for Control visibility', async () => {
  const model = await loadEditor();
  const form = model.attributeToForm('title', { label: 'Title', description: 'Title', type: 'string' }, '');
  const editor = mountEditor(model, form, ['project.enabled'], '', false, ['project.enabled'], 'OptionsAndConditionSection');
  const select = () => editor.find((node) => node.type === 'select' &&
    JSON.stringify(node.props.children).includes('project:project.enabled'))[0];
  select().props.onChange({ target: { value: 'project:project.enabled' } });
  editor.render();
  form.ifOperator = 'eq';
  form.ifValueText = 'true';
  assert.deepEqual(model.formToPayload(form).definition.if, {
    arg: 'project.enabled', source: 'project', eq: true,
  });
  select().props.onChange({ target: { value: 'key:project.enabled' } });
  assert.deepEqual(model.formToPayload(form).definition.if, { arg: 'project.enabled', eq: true });
});

test('Attribute Builder offers project attributes for root and individual classname rules', async () => {
  const model = await loadEditor();
  for (const root of [true, false]) {
    const rule = { ...(root ? { attr: 'theme' } : {}), when: 'dark', class: 'dark' };
    const form = root ? model.rootAttrsToForm({ classnames: [rule] }, 'Content') :
      model.attributeToForm('theme', { label: 'Theme', description: 'Theme', attrs: { classnames: [rule] } }, '');
    const editor = mountEditor(model, form, ['theme'], '', false, ['project.theme']);
    editor.change('Attribute', 'project:project.theme');
    const attrs = root ? model.formToRootAttrs(form) : model.formToPayload(form).definition.attrs;
    assert.deepEqual(attrs.classnames[0], { attr: 'project.theme', source: 'project', when: 'dark', class: 'dark' });
  }
});

test('Attribute Builder classname fields keep their reconciliation identity while typing', async () => {
  const model = await loadEditor();
  for (const root of [false, true]) {
    const rule = { ...(root ? { attr: 'layout' } : {}), when: 'custom', class: 'card-custom' };
    const attrs = { classnames: ['card', rule] };
    const form = root ? model.rootAttrsToForm(attrs, 'Content') : model.attributeToForm('layout', {
      label: 'Layout', description: 'Card style', type: 'string', attrs,
    }, 'default');
    const editor = mountEditor(model, form, ['layout']);
    const field = () => editor.components().find((node) => node.type.name === 'AttributeClassnamesField');
    const original = field();
    assert.ok(original);
    for (const label of ['Class name', 'Class name (optional {{value}})']) {
      for (const value of ['c', 'ca', 'card-hover']) {
        editor.change(label, value);
        assert.equal(editor.control(label).props.value, value);
        assert.equal(field().type, original.type, 'Typing must not replace the component and remount its focused input');
        assert.equal(field().key, original.key);
      }
    }
  }
});

test('classname remove buttons keep their natural height and remove the selected entry', async () => {
  const model = await loadEditor();
  const form = model.rootAttrsToForm({ classnames: ['first', 'second'] }, 'Content');
  const editor = mountEditor(model, form);
  const remove = editor.find((node) => node.type === 'button' && node.props['aria-label'] === 'Remove class 2')[0];
  assert.equal(remove.props.style.alignSelf, 'flex-end');
  remove.props.onClick();
  assert.deepEqual(model.formToRootAttrs(form).classnames, ['first']);
});

test('shared classname editors center the content-width Add Class button and retain its action', async () => {
  const model = await loadEditor();
  for (const root of [false, true]) {
    const form = root ? model.rootAttrsToForm({ classnames: ['first'] }, 'Content') :
      model.attributeToForm('title', { label: 'Title', description: 'Title', attrs: { classnames: ['first'] } }, '');
    const editor = mountEditor(model, form);
    const add = editor.button('+ Add Class');
    assert.equal(add.props.style.justifySelf, 'center');
    assert.equal(add.props.style.width, 'auto');
    add.props.onClick();
    assert.deepEqual((root ? model.formToRootAttrs(form) : model.formToPayload(form).definition.attrs).classnames, ['first', '']);
  }
});

test('root attrs preserve active defaults and explicit values', async () => {
  const model = await loadEditor();
  const form = model.rootAttrsToForm({ id: 'card' }, 'Content');
  assert.equal(form.attrsActive, true);
  assert.deepEqual(model.formToRootAttrs(form), { id: 'card' });
  form.attrsActive = false;
  assert.deepEqual(model.formToRootAttrs(form), { id: 'card', active: false });
  const inactive = model.rootAttrsToForm({ id: 'card', active: false }, 'Content');
  inactive.attrsActive = true;
  assert.deepEqual(model.formToRootAttrs(inactive), { id: 'card', active: true });
});

test('root attrs expose and save the Divi 4 shortcode without changing individual attrs', async () => {
  const model = await loadEditor();
  const form = model.rootAttrsToForm({ id: 'card', d4: 'et_pb_ca_card', active: false }, 'Content');
  const editor = mountEditor(model, form, [], '', true);
  const field = () => editor.find((node) => node.type === 'input' && node.props.placeholder === 'et_pb_ca_example')[0];
  assert.equal(field().props.value, 'et_pb_ca_card');
  field().props.onChange({ target: { value: 'et_pb_ca_new_card' } });
  assert.deepEqual(model.formToRootAttrs(form), { id: 'card', active: false, d4: 'et_pb_ca_new_card' });
  form.attrsD4 = '';
  assert.deepEqual(model.formToRootAttrs(form), { id: 'card', active: false });
  const attribute = mountEditor(model, model.attributeToForm('title', {
    label: 'Title', description: 'Title', type: 'string',
  }, ''));
  assert.equal(attribute.find((node) => node.type === 'input' && node.props.placeholder === 'et_pb_ca_example').length, 0);
});

test('root Divi shortcode is hidden when the addon is disabled', async () => {
  const model = await loadEditor();
  const form = model.rootAttrsToForm({ d4: 'et_pb_ca_card' }, 'Content');
  const editor = mountEditor(model, form);
  assert.equal(editor.find((node) => node.type === 'input' && node.props.value === 'et_pb_ca_card').length, 0);
  const malformed = model.attributeToForm('title', {
    label: 'Title', description: 'Title', divi: { d4: { name: false, expand: 42 } },
  }, '');
  assert.doesNotThrow(() => model.formToPayload(malformed));
});

test('root Divi shortcode placeholder follows the target directory without saving a value', async () => {
  const model = await loadEditor();
  for (const [componentDir, placeholder] of [
    ['src/components/feature-panel', 'et_pb_ca_feature_panel'],
    ['src/components/new-card/', 'et_pb_ca_new_card'],
    ['C:\\project\\components\\ExamplePanel', 'et_pb_ca_example_panel'],
    ['', 'et_pb_ca_example'],
  ]) {
    const form = model.rootAttrsToForm({}, 'Content');
    const editor = mountEditor(model, form, [], componentDir, true);
    const field = editor.find((node) => node.type === 'input' && node.props.placeholder === placeholder)[0];
    assert.ok(field, componentDir);
    assert.equal(field.props.value, '');
    assert.equal(model.formToRootAttrs(form), null);
  }
});

test('Attribute Builder pretty-prints style JSON on blur without rewriting invalid edits', async () => {
  const model = await loadEditor();
  const style = { color: { attr: 'enabled', when: false, value: '{{color}}' }, opacity: 0 };
  for (const root of [false, true]) {
    const form = root ? model.rootAttrsToForm({ style }, 'Content') : model.attributeToForm('title', {
      label: 'Title', description: 'Heading', attrs: { style },
    }, '');
    const editor = mountEditor(model, form, ['enabled', 'color', 'title']);
    const input = () => editor.find((node) => node.type === 'textarea' && node.props.value === form.attrsStyleText)[0];
    const compact = JSON.stringify(style);
    input().props.onChange({ target: { value: compact } });
    editor.render();
    assert.equal(input().props.value, compact);
    input().props.onBlur();
    editor.render();
    assert.equal(input().props.value, JSON.stringify(style, null, 2));
    assert.deepEqual((root ? model.formToRootAttrs(form) : model.formToPayload(form).definition.attrs).style, style);
    for (const raw of ['{"color":', '{"color":{"when":true}}']) {
      input().props.onChange({ target: { value: raw } });
      editor.render();
      input().props.onBlur();
      editor.render();
      assert.equal(input().props.value, raw);
      assert.ok(editor.find((node) => node.type === 'small' && node.props.role === 'status').length);
    }
    input().props.onChange({ target: { value: '' } });
    editor.render();
    input().props.onBlur();
    editor.render();
    assert.equal(input().props.value, '');
    assert.equal(editor.find((node) => node.type === 'small' && node.props.role === 'status').length, 0);
  }
});

test('root and individual style JSON fields accept AND/OR groups and flag unknown members', async () => {
  const model = await loadEditor();
  for (const root of [false, true]) {
    const form = root ? model.rootAttrsToForm({}, 'Content') :
      model.attributeToForm('theme', { label: 'Theme', description: 'Theme' }, '');
    const editor = mountEditor(model, form, ['items', 'layout', 'theme']);
    const input = () => editor.find((node) => node.type === 'textarea' && node.props.value === form.attrsStyleText)[0];
    for (const group of ['all', 'any']) {
      const style = { opacity: { [group]: [
        { attr: 'items', isNotEmpty: true }, { attr: 'layout', notWhen: 'custom' },
      ], value: 0 } };
      input().props.onChange({ target: { value: JSON.stringify(style) } });
      editor.render();
      input().props.onBlur();
      editor.render();
      assert.equal(input().props.value, JSON.stringify(style, null, 2));
      assert.deepEqual((root ? model.formToRootAttrs(form) : model.formToPayload(form).definition.attrs).style, style);
      assert.equal(editor.find((node) => node.type === 'small' && node.props.role === 'status').length, 0);
      style.opacity[group][0].attr = 'missing';
      input().props.onChange({ target: { value: JSON.stringify(style) } });
      editor.render();
      assert.ok(editor.find((node) => node.type === 'small' && node.props.role === 'status').length);
    }
  }
});

test('inherited classname editors disable fields and expose no add or remove actions', async () => {
  const model = await loadEditor();
  const { renderToStaticMarkup } = await import('react-dom/server');
  const markup = renderToStaticMarkup(React.createElement(model.ClassnamesEditor, {
    entries: ['inherited', { when: true, class: 'active' }],
    readOnly: true, defaultAttribute: 'showTitle', allowAttributeSelection: false,
    validateEntry: (entry) => validateClassnames([entry]),
  }));
  assert.match(markup, /<fieldset disabled=""/);
  assert.match(markup, /value="inherited"/);
  assert.match(markup, /value="active"/);
  assert.doesNotMatch(markup, /<button|Add Class|Remove class/);
});

test('Attribute Builder adds and edits typed conditional classes using its owning attribute', async () => {
  const model = await loadEditor();
  const editor = mountEditor(model, model.attributeToForm('layout', {
    label: 'Layout', description: 'Card style', type: 'string', attrs: { classnames: 'card' },
  }, 'default'), ['layout']);
  editor.button('+ Add Class').props.onClick();
  editor.render();
  editor.change('Class 2 type', 'conditional');
  editor.change('Class name (optional {{value}})', 'card-{{value}}');
  editor.change('When equal to value', 'custom');
  assert.equal(editor.find((node) => node.type === 'label' && node.props.children?.[0] === 'Attribute').length, 0);
  let rules = model.formToPayload(editor.form).definition.attrs.classnames;
  assert.deepEqual(rules, ['card', { when: 'custom', class: 'card-{{value}}' }]);
  assert.deepEqual(evaluateClassnames(rules, { layout: 'custom' }, 'layout'), ['card', 'card-custom']);
  editor.change('Operator', 'notWhen');
  editor.change('When not equal to value type', 'boolean');
  editor.change('When not equal to value', 'false');
  rules = model.formToPayload(editor.form).definition.attrs.classnames;
  assert.deepEqual(rules[1], { notWhen: false, class: 'card-{{value}}' });
  editor.change('When not equal to value type', 'number');
  editor.find((node) => node.type === 'input' && node.props.inputMode === 'decimal')[0].props.onChange({ target: { value: '0' } });
  editor.render();
  assert.equal(model.formToPayload(editor.form).definition.attrs.classnames[1].notWhen, 0);
  editor.find((node) => node.type === 'input' && node.props.inputMode === 'decimal')[0].props.onChange({ target: { value: '' } });
  editor.render();
  assert.equal(editor.control('When not equal to value type').props.value, 'number');
  assert.notEqual(validateClassnames(model.formToPayload(editor.form).definition.attrs.classnames), null);
  editor.find((node) => node.type === 'button' && node.props['aria-label'] === 'Remove class 2')[0].props.onClick();
  editor.render();
  assert.deepEqual(model.formToPayload(editor.form).definition.attrs.classnames, ['card']);
});

test('root class rules retain template and combined conditions, and require a known target', async () => {
  const model = await loadEditor();
  const rule = { attr: 'layout', when: 'custom', notWhen: 'hidden', template: 'card-{{value}}' };
  const editor = mountEditor(model, model.rootAttrsToForm({ classnames: ['card', rule] }, 'Content'), ['layout', 'showTitle']);
  assert.equal(editor.control('Operator').props.value, 'both');
  assert.deepEqual(model.formToRootAttrs(editor.form).classnames, ['card', rule]);
  editor.change('Class name (optional {{value}})', 'variant-{{value}}');
  assert.deepEqual(model.formToRootAttrs(editor.form).classnames[1], { ...rule, template: 'variant-{{value}}' });
  editor.change('Attribute', 'missing');
  assert.ok(editor.find((node) => node.props?.role === 'status').some((node) =>
    node.props.children.includes('Unknown controlling attribute')));
  editor.change('Attribute', 'showTitle');
  editor.change('Operator', 'when');
  editor.change('When equal to value type', 'boolean');
  editor.change('When equal to value', 'true');
  const rules = model.formToRootAttrs(editor.form).classnames;
  assert.deepEqual(rules[1], { attr: 'showTitle', when: true, template: 'variant-{{value}}' });
  assert.equal(validateClassnames(rules, { root: true }), null);
});

test('root and individual classname editors preserve template bindings while editing AND/OR groups', async () => {
  const model = await loadEditor();
  for (const root of [false, true]) {
    const rule = { ...(root ? { attr: 'layout' } : {}), notWhen: 'custom', template: 'card-{{value}}' };
    const form = root ? model.rootAttrsToForm({ classnames: [rule] }, 'Content') :
      model.attributeToForm('layout', { label: 'Layout', description: 'Layout', attrs: { classnames: [rule] } }, '');
    const editor = mountEditor(model, form, ['layout', 'items']);
    const rules = () => (root ? model.formToRootAttrs(form) : model.formToPayload(form).definition.attrs).classnames;
    editor.change('Match', 'all');
    assert.deepEqual(rules()[0].all, [{ attr: 'layout', notWhen: 'custom' }]);
    editor.button('+ Add condition').props.onClick();
    editor.render();
    editor.change('Condition 2 attribute', 'component:items');
    editor.change('Condition 2 operator', 'isNotEmpty');
    const grouped = { ...(root ? { attr: 'layout' } : {}), template: 'card-{{value}}',
      all: [{ attr: 'layout', notWhen: 'custom' }, { attr: 'items', isNotEmpty: true }] };
    assert.deepEqual(rules(), [grouped]);
    assert.equal(validateClassnames(rules(), { root }), null);
    editor.change('Match', 'any');
    assert.deepEqual(rules(), [{ ...(root ? { attr: 'layout' } : {}), template: grouped.template, any: grouped.all }]);
    editor.find((node) => node.type === 'button' && node.props['aria-label'] === 'Remove condition 2')[0].props.onClick();
    editor.render();
    editor.change('Match', 'single');
    assert.deepEqual(rules(), [{ attr: 'layout', notWhen: 'custom', template: 'card-{{value}}' }]);
  }
});

test('root and attribute classname editors save array operators and hide unused values', async () => {
  const model = await loadEditor();
  for (const root of [false, true]) {
    const rule = { ...(root ? { attr: 'choices' } : {}), when: false, class: 'selected' };
    const form = root ? model.rootAttrsToForm({ classnames: [rule] }, 'Content') :
      model.attributeToForm('choices', { label: 'Choices', description: 'Choices', type: 'array',
        attrs: { classnames: [rule] } }, []);
    const editor = mountEditor(model, form, ['choices']);
    const rules = () => (root ? model.formToRootAttrs(form) : model.formToPayload(form).definition.attrs).classnames;
    for (const operator of ['isEmpty', 'isNotEmpty']) {
      editor.change('Operator', operator);
      assert.deepEqual(rules(), [{ ...(root ? { attr: 'choices' } : {}), [operator]: true, class: 'selected' }]);
      assert.equal(editor.components().filter((node) => node.type.name === 'RuleValueInput').length, 0);
      assert.equal(validateClassnames(rules(), { root }), null);
    }
    editor.change('Operator', 'includes');
    editor.change('When array includes value type', 'boolean');
    editor.change('When array includes value', 'false');
    assert.deepEqual(rules(), [{ ...(root ? { attr: 'choices' } : {}), includes: false, class: 'selected' }]);
    assert.deepEqual(evaluateClassnames(rules(), { choices: [false] }, 'choices'), ['selected']);
    editor.change('Operator', 'notWhen');
    assert.equal(rules()[0].notWhen, false);
    assert.equal(Object.hasOwn(rules()[0], 'includes'), false);
  }
});

test('Control visibility emptiness operators hide the value and persist true', async () => {
  const model = await loadEditor();
  const form = model.attributeToForm('title', { label: 'Title', description: 'Title' }, '');
  form.ifArg = 'choices';
  form.ifValueText = 'false';
  const editor = mountEditor(model, form, ['choices'], '', false, [], 'OptionsAndConditionSection');
  for (const operator of ['isEmpty', 'isNotEmpty']) {
    form.ifOperator = operator;
    editor.render();
    assert.equal(editor.find((node) => node.type === 'input' && node.props.value === 'false').length, 0);
    assert.deepEqual(model.formToPayload(form).definition.if, { arg: 'choices', [operator]: true });
  }
  form.ifOperator = 'includes';
  editor.render();
  assert.equal(editor.find((node) => node.type === 'input' && node.props.value === 'false').length, 1);
  assert.deepEqual(model.formToPayload(form).definition.if, { arg: 'choices', includes: false });
});

test('incomplete classes and malformed legacy JSON show errors instead of disappearing', async () => {
  const model = await loadEditor();
  const editor = mountEditor(model, model.attributeToForm('layout', {
    label: 'Layout', description: 'Card style', type: 'string',
  }, ''), ['layout']);
  editor.button('+ Add Class').props.onClick();
  editor.render();
  assert.ok(editor.find((node) => node.props?.role === 'status').length);
  const rules = model.formToPayload(editor.form).definition.attrs.classnames;
  assert.notEqual(validateClassnames(rules), null);
  editor.form.attrsClassnamesText = '[{"when":';
  editor.render();
  assert.equal(editor.find((node) => node.type === 'textarea')[0].props.value, '[{"when":');
  assert.ok(editor.find((node) => node.props?.role === 'status').length);
});

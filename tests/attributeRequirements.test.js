import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { validateAttributeRequirements } from '@caweb/storybook/utils/attributeRequirements.js';
import { buildSchema, validateAttributesFile } from '../src/schema/attributes.js';

test('attribute requirements reject empty keys, labels, and descriptions', () => {
  const valid = { label: 'Title', description: 'The card title.' };
  assert.deepEqual(validateAttributeRequirements('title', valid), []);
  assert.match(validateAttributeRequirements('  ', valid)[0], /key/);
  assert.match(validateAttributeRequirements('attrs', valid)[0], /key/);
  assert.match(validateAttributeRequirements('title', { name: 'Title', description: valid.description })[0], /label/);
  assert.match(validateAttributeRequirements('title', { ...valid, description: ' \n ' })[0], /description/);
});

test('generated and checked-in schemas require nonblank keys, labels, and descriptions', () => {
  const checkedIn = JSON.parse(fs.readFileSync(new URL('../schemas/attributes.schema.json', import.meta.url), 'utf8'));
  for (const schema of [buildSchema(), checkedIn]) {
    assert.deepEqual(schema.additionalProperties.required, ['label', 'description']);
    for (const constraint of [
      schema.propertyNames,
      schema.additionalProperties.properties.label,
      schema.additionalProperties.properties.description,
    ]) {
      assert.equal(constraint.minLength, 1);
      assert.equal(new RegExp(constraint.pattern).test(' \t'), false);
      assert.equal(new RegExp(constraint.pattern).test('valid'), true);
    }
    assert.equal(schema.properties.attrs.type, 'object');
    assert.deepEqual(schema.properties.attrs.properties.active, { type: 'boolean', default: true });
    assert.deepEqual(schema.properties.attrs.properties.d4, {});
    assert.equal(schema.additionalProperties.properties.attrs.properties.active, undefined);
    assert.equal(schema.additionalProperties.properties.attrs.properties.d4, undefined);
  }
  assert.deepEqual(buildSchema({ divi: true }).properties.attrs.properties.d4, { type: 'string' });
});

test('attribute saves accept array conditions and reject invalid or mixed operators', async (t) => {
  const { registerAttributesMiddleware } = await import('../src/utils/attributesApi.js');
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-array-conditions-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/example');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), JSON.stringify({
    choices: { label: 'Choices', description: 'Choices', type: 'array' },
  }));
  let post;
  registerAttributesMiddleware({ get() {}, post(url, handler) {
    if (url === '/__caweb/attributes') post = handler;
  }, put() {}, delete() {} }, { rootDir: root });
  let created = false;
  const save = async (condition) => {
    let payload;
    const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    const definition = { label: 'Title', description: 'Title',
      if: { arg: 'choices', ...condition },
      attrs: { classnames: [{ ...condition, class: 'matched' }],
        style: { color: { attr: 'choices', ...condition, value: 'red' } } },
    };
    await post(Readable.from([JSON.stringify({ componentDir: dir, key: 'title', definition,
      ...(created ? { previousKey: 'title' } : {}) })]), response);
    if (response.statusCode === 200) created = true;
    return { status: response.statusCode, payload };
  };
  for (const condition of [{ isEmpty: true }, { isNotEmpty: true }, { includes: false }, { includes: 0 }]) {
    const result = await save(condition);
    assert.equal(result.status, 200, JSON.stringify(result.payload));
    assert.deepEqual(result.payload.attributes.title.if, { arg: 'choices', ...condition });
    assert.deepEqual(validateAttributesFile(path.join(dir, 'attributes.json'), { rootDir: root }), []);
  }
  for (const condition of [{ isEmpty: false }, { isNotEmpty: true, includes: '' }, { includes: {} }]) {
    const result = await save(condition);
    assert.equal(result.status, 400, JSON.stringify(result.payload));
    assert.ok(result.payload.error);
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(new URL('../schemas/attributes.schema.json', import.meta.url), 'utf8')), buildSchema());
});

test('root active state moves story titles transactionally and restores them on reactivation and undo', async (t) => {
  const { registerAttributesMiddleware } = await import('../src/utils/attributesApi.js');
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-deprecated-story-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/card');
  fs.mkdirSync(dir, { recursive: true });
  const attrsPath = path.join(dir, 'attributes.json');
  const story = path.join(dir, 'card.stories.jsx');
  const second = path.join(dir, 'card-extra.stories.tsx');
  fs.writeFileSync(attrsPath, '{"attrs":{"id":"card"}}\n');
  const source = "export default { title: 'Components/Card', component: Card };\n";
  const typed = 'const meta = { title: "Components/Groups/Card" } satisfies Meta;\nexport default meta;\n';
  fs.writeFileSync(story, source);
  fs.writeFileSync(second, typed);
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root, divi: true });
  /** Send a root-attribute request through the middleware. */
  const request = async (method, route, body) => {
    let payload;
    const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    await routes[`${method} ${route}`](Readable.from([JSON.stringify({ componentDir: dir, ...body })]), response);
    return { status: response.statusCode, payload };
  };
  const post = (rootAttrs) => request('post', '/__caweb/attributes', { rootAttrs });
  assert.equal((await post({ active: 'false' })).status, 400);
  assert.equal((await post({ d4: 123 })).status, 400);
  const savedD4 = await post({ id: 'card', d4: 'et_pb_ca_card' });
  assert.equal(savedD4.status, 200);
  assert.equal(savedD4.payload.attributes.attrs.d4, 'et_pb_ca_card');
  assert.deepEqual(validateAttributesFile(attrsPath), []);
  assert.equal((await request('post', '/__caweb/attributes', {
    key: 'other', definition: { label: 'Other', description: 'Other', attrs: { d4: 'shortcode' } },
  })).status, 400);
  assert.equal(fs.readFileSync(story, 'utf8'), source);
  assert.equal((await request('post', '/__caweb/attributes', {
    key: 'other', definition: { label: 'Other', description: 'Other', attrs: { active: false } },
  })).status, 400);
  const inactive = await post({ id: 'card', active: false });
  assert.equal(inactive.status, 200);
  assert.deepEqual(inactive.payload.storyTitleUpdates.toSorted((a, b) => a.file.localeCompare(b.file)), [
    { file: 'src/components/card/card-extra.stories.tsx', oldTitle: 'Components/Groups/Card', newTitle: 'Components/Groups/Deprecated/Card' },
    { file: 'src/components/card/card.stories.jsx', oldTitle: 'Components/Card', newTitle: 'Components/Deprecated/Card' },
  ]);
  assert.equal(fs.readFileSync(story, 'utf8'), source.replace('Components/Card', 'Components/Deprecated/Card'));
  assert.equal(fs.readFileSync(second, 'utf8'), typed.replace('Groups/Card', 'Groups/Deprecated/Card'));
  assert.deepEqual(validateAttributesFile(attrsPath), []);
  const unchanged = await post({ id: 'card', active: false });
  assert.equal(unchanged.status, 200);
  assert.deepEqual(unchanged.payload.storyTitleUpdates, []);
  assert.equal(fs.readFileSync(story, 'utf8'), source.replace('Components/Card', 'Components/Deprecated/Card'));
  const active = await post({ id: 'card' });
  assert.equal(active.status, 200);
  assert.equal(active.payload.storyTitleUpdates.find((item) => item.file.endsWith('/card.stories.jsx')).newTitle, 'Components/Card');
  assert.equal(fs.readFileSync(story, 'utf8'), source);
  assert.equal(fs.readFileSync(second, 'utf8'), typed);
  assert.equal((await post({ active: false })).status, 200);
  const deleted = await request('delete', '/__caweb/attributes', { key: 'attrs' });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.payload.storyTitleUpdates.find((item) => item.file.endsWith('/card.stories.jsx')).newTitle, 'Components/Card');
  assert.equal(fs.readFileSync(story, 'utf8'), source);
  const restored = await request('post', '/__caweb/attributes/restore', { restoreToken: deleted.payload.restoreToken });
  assert.equal(restored.status, 200);
  assert.equal(restored.payload.storyTitleUpdates.find((item) => item.file.endsWith('/card.stories.jsx')).newTitle, 'Components/Deprecated/Card');
  assert.equal(fs.readFileSync(story, 'utf8'), source.replace('Components/Card', 'Components/Deprecated/Card'));
  const before = fs.readFileSync(attrsPath, 'utf8');
  fs.writeFileSync(second, 'export default { title: getTitle() };\n');
  const failed = await post({ active: true });
  assert.equal(failed.status, 409);
  assert.match(failed.payload.error, /static default-export title/);
  assert.equal(fs.readFileSync(attrsPath, 'utf8'), before);
  assert.equal(fs.readFileSync(story, 'utf8'), source.replace('Components/Card', 'Components/Deprecated/Card'));
  fs.writeFileSync(attrsPath, JSON.stringify({ attrs: { active: 'no' } }));
  assert.match(validateAttributesFile(attrsPath)[0], /active.*boolean/);
  fs.writeFileSync(attrsPath, JSON.stringify({ attrs: { d4: false } }));
  assert.match(validateAttributesFile(attrsPath, { divi: true })[0], /d4.*string/);
  fs.writeFileSync(attrsPath, JSON.stringify({ item: { label: 'Item', description: 'Item', attrs: { d4: 'shortcode' } } }));
  assert.match(validateAttributesFile(attrsPath)[0], /Unknown.*d4/);
  fs.writeFileSync(attrsPath, JSON.stringify({ item: { label: 'Item', description: 'Item', attrs: { active: false } } }));
  assert.match(validateAttributesFile(attrsPath)[0], /Unknown.*active/);
});

test('inactive state requires local stories with safely editable titles', async (t) => {
  const { prepareStoryDeprecation } = await import('../src/utils/storyDeprecation.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-deprecated-empty-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.throws(() => prepareStoryDeprecation(dir, false), /No story files/);
  const file = path.join(dir, 'example.stories.js');
  for (const source of [
    'export default { title: value };',
    "export default { title: 'Examples/Item', ...other };",
    "export default { title: 'Examples/Item', title: 'Examples/Other' };",
  ]) {
    fs.writeFileSync(file, source);
    assert.throws(() => prepareStoryDeprecation(dir, false), /Cannot safely update/);
    assert.equal(fs.readFileSync(file, 'utf8'), source);
  }
});

test('schema generation validation reports missing fields and allows root attrs', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-attribute-schema-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'attributes.json');
  fs.writeFileSync(file, JSON.stringify({
    attrs: { id: 'card' },
    ' ': { label: 'Title', description: 'Title text' },
    missing: { name: 'Name only' },
    valid: { label: 'Valid', description: 'Valid description' },
  }));
  const errors = validateAttributesFile(file);
  assert.equal(errors.length, 3);
  assert.ok(errors.some((error) => error.includes('attribute key')));
  assert.ok(errors.some((error) => error.includes('label')));
  assert.ok(errors.some((error) => error.includes('description')));
  fs.writeFileSync(file, JSON.stringify({ attrs: { id: 'card' }, title: { label: 'Title', description: 'Title text' } }));
  assert.deepEqual(validateAttributesFile(file), []);
});

test('conditional style metadata validates before saving and preserves references on rename and deletion', async (t) => {
  const { registerAttributesMiddleware } = await import('../src/utils/attributesApi.js');
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-style-rules-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/card');
  const file = path.join(dir, 'attributes.json');
  fs.mkdirSync(dir, { recursive: true });
  const mode = { label: 'Mode', description: 'Card mode', type: 'string' };
  const rule = { attr: 'mode', when: 'danger', value: '{{accent}}' };
  fs.writeFileSync(file, JSON.stringify({
    mode, theme: { label: 'Theme', description: 'Card theme', attrs: { style: { color: rule } } },
  }));
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root });
  /** Send a metadata request through the source middleware. */
  const request = async (method, body) => {
    let payload;
    const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    await routes[`${method} /__caweb/attributes`](Readable.from([JSON.stringify({ componentDir: dir, ...body })]), response);
    return { status: response.statusCode, payload };
  };
  for (const invalid of [{ ...rule, attr: 'missing' }, { ...rule, when: {} }, { attr: 'mode', when: 'danger' }]) {
    const before = fs.readFileSync(file, 'utf8');
    for (const body of [
      { rootAttrs: { style: { color: invalid } } },
      { key: 'newTheme', definition: { label: 'Theme', description: 'New theme', attrs: { style: { color: invalid } } } },
    ]) {
      const result = await request('post', body);
      assert.equal(result.status, 400);
      assert.match(result.payload.error, /attrs.style/);
      assert.equal(fs.readFileSync(file, 'utf8'), before);
    }
  }
  assert.equal((await request('post', { rootAttrs: { style: { color: rule, display: 'flex' } } })).status, 200);
  assert.deepEqual(validateAttributesFile(file), []);
  const renamed = await request('post', { previousKey: 'mode', key: 'variant', definition: mode });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.payload.attributes.attrs.style.color.attr, 'variant');
  assert.equal(renamed.payload.attributes.theme.attrs.style.color.attr, 'variant');
  assert.equal(renamed.payload.attributes.attrs.style.color.value, '{{accent}}');
  assert.deepEqual(validateAttributesFile(file), []);
  const before = fs.readFileSync(file, 'utf8');
  assert.equal((await request('delete', { key: 'variant' })).status, 400);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal((await request('post', { rootAttrs: { style: { display: 'flex' } } })).status, 200);
  assert.equal((await request('delete', { key: 'variant' })).status, 400);
  assert.equal((await request('delete', { key: 'theme' })).status, 200);
  assert.equal((await request('delete', { key: 'variant' })).status, 200);
  fs.writeFileSync(file, JSON.stringify({ attrs: { style: { color: rule } } }));
  assert.match(validateAttributesFile(file)[0], /Unknown controlling attribute/);
});

test('grouped classname and style metadata validates saves and preserves component/project references', async (t) => {
  const { registerAttributesMiddleware } = await import('../src/utils/attributesApi.js');
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-class-groups-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/card');
  const file = path.join(dir, 'attributes.json');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(root, 'attributes.json'), JSON.stringify({ mode: 'wide' }));
  const mode = { label: 'Mode', description: 'Card mode', type: 'string' };
  const rule = { all: [
    { attr: 'mode', notWhen: 'custom' }, { attr: 'project.mode', source: 'project', when: 'wide' },
  ], class: 'matched' };
  const style = { opacity: { all: rule.all, value: 0 } };
  fs.writeFileSync(file, JSON.stringify({ mode, theme: { label: 'Theme', description: 'Theme' } }));
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root });
  /** Submit grouped metadata through the actual save/delete middleware. */
  const request = async (method, body) => {
    let payload;
    const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    await routes[`${method} /__caweb/attributes`](Readable.from([JSON.stringify({ componentDir: dir, ...body })]), response);
    return { status: response.statusCode, payload };
  };
  assert.equal((await request('post', { rootAttrs: { classnames: [{ attr: 'theme', ...rule }], style } })).status, 200);
  assert.equal((await request('post', { key: 'theme', previousKey: 'theme',
    definition: { label: 'Theme', description: 'Theme', attrs: { classnames: [rule], style } } })).status, 200);
  assert.deepEqual(validateAttributesFile(file, { rootDir: root }), []);
  const before = fs.readFileSync(file, 'utf8');
  assert.equal((await request('delete', { key: 'mode' })).status, 400);
  assert.equal((await request('post', { rootAttrs: { classnames: [{ attr: 'theme', all: [], class: 'invalid' }] } })).status, 400);
  assert.equal((await request('post', { rootAttrs: { style: { opacity: { all: [], value: 0 } } } })).status, 400);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  const renamed = await request('post', { previousKey: 'mode', key: 'variant', definition: mode });
  assert.equal(renamed.status, 200);
  for (const attrs of [renamed.payload.attributes.attrs, renamed.payload.attributes.theme.attrs]) {
    assert.deepEqual(attrs.classnames[0].all, [
      { attr: 'variant', notWhen: 'custom' }, rule.all[1],
    ]);
    assert.deepEqual(attrs.style.opacity.all, attrs.classnames[0].all);
  }
  assert.deepEqual(validateAttributesFile(file, { rootDir: root }), []);
  assert.equal((await request('delete', { key: 'variant' })).status, 400);
  const renamedStyle = renamed.payload.attributes.attrs.style;
  assert.equal((await request('post', { rootAttrs: { style: renamedStyle } })).status, 200);
  assert.equal((await request('post', { key: 'theme', previousKey: 'theme',
    definition: { label: 'Theme', description: 'Theme', attrs: { style: renamedStyle } } })).status, 200);
  const blocked = await request('delete', { key: 'variant' });
  assert.equal(blocked.status, 400);
  assert.match(blocked.payload.error, /Remove style rules/);
});

test('attribute builder marks all three inputs as required', async () => {
  const { parseAsync, transformAsync } = await import('@babel/core');
  const React = await import('react');
  const source = fs.readFileSync(new URL('../src/addons/attribute-builder/sections.jsx', import.meta.url), 'utf8');
  const config = JSON.parse(fs.readFileSync(new URL('../src/addons/attribute-builder/builder.json', import.meta.url), 'utf8'));
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const field = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'renderField');
  const headingDeclaration = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'FieldHeading');
  const { code: headingCode } = await transformAsync(source.slice(headingDeclaration.start, headingDeclaration.end), {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const FieldHeading = Function('React', 'fieldMeta', `${headingCode}; return FieldHeading;`)(
    React, (name) => config.fields[name]);
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { code } = await transformAsync(source.slice(field.start, field.end), {
    babelrc: false, configFile: false, presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  const renderField = Function('React', 'fieldMeta', 'FieldHeading', 'fieldStyle', 'inputStyle', `${code}; return renderField;`)(
    React, (name) => config.fields[name], FieldHeading, {}, {});
  const form = { key: '', label: '', description: '' };
  for (const name of Object.keys(form)) {
    const element = renderField(name, form, () => {});
    const [heading, input] = React.Children.toArray(element.props.children);
    assert.equal(heading.props.suffix, ' (required)');
    assert.equal(heading.props.required, true);
    const markup = renderToStaticMarkup(heading);
    assert.match(markup, new RegExp(`<span><span aria-hidden="true" style="color:#b42318">\\*</span>\u00a0${config.fields[name].label}`));
    assert.equal(input.props.required, true);
    if (name === 'key') assert.equal(input.props.placeholder, config.fields.key.placeholder);
    if (name !== 'description') {
      const pattern = new RegExp(`^(?:${input.props.pattern})$`);
      assert.equal(pattern.test('  '), false);
      assert.equal(pattern.test('Title'), true);
    }
  }
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(FieldHeading, { name: 'type' })), /aria-hidden="true"/);
});

test('middleware rejects invalid definitions and leaves root attrs editable', async (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-attribute-api-')));
  const previous = process.cwd();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'src/components/card');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'attributes.json'), '{}');
  try {
    process.chdir(root);
    const { registerAttributesMiddleware } = await import(`../src/utils/attributesApi.js?test=${Date.now()}`);
    const routes = {};
    const router = Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
      [method, (url, handler) => { routes[`${method} ${url}`] = handler; }]));
    registerAttributesMiddleware(router);
    const request = async (method, body) => {
      const req = Readable.from([JSON.stringify({ componentDir: dir, ...body })]);
      let payload;
      const res = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
      await routes[`${method} /__caweb/attributes`](req, res);
      return { status: res.statusCode, payload };
    };
    const post = (body) => request('post', body);
    for (const body of [
      { key: ' ', definition: { label: 'Title', description: 'Text' } },
      { key: 'title', definition: { name: 'Title', description: 'Text' } },
      { key: 'title', definition: { label: 'Title', description: ' ' } },
    ]) assert.equal((await post(body)).status, 400);
    assert.equal(fs.readFileSync(path.join(dir, 'attributes.json'), 'utf8'), '{}');
    assert.equal((await post({ rootAttrs: { id: 'card' } })).status, 200);
    assert.equal((await post({ key: 'title', definition: { label: 'Title', description: 'Title text', priority: 12 }, defaultValue: '' })).status, 200);
    for (const [key, priority] of [['2', 8], ['1', 99]]) {
      assert.equal((await post({ key, definition: { label: key, description: 'Numeric key', priority }, defaultValue: '' })).status, 200);
    }
    const moved = await request('put', { order: ['2', '1', 'title'] });
    assert.equal(moved.status, 200);
    assert.deepEqual(moved.payload.order, ['2', '1', 'title']);
    assert.equal(moved.payload.attributes['2'].priority, 8);
    assert.equal(moved.payload.attributes['1'].priority, 99);
    assert.equal(moved.payload.attributes.title.priority, 12);
    const updated = await post({
      key: '2', previousKey: '2',
      definition: { label: 'Updated', description: 'Text with \\"quotes\\", brackets [] and braces {}', priority: 8 },
      defaultValue: { text: 'a, b' },
    });
    assert.deepEqual(updated.payload.order, ['2', '1', 'title']);
    assert.equal(updated.payload.attributes['1'].priority, 99);
    const quoted = await post({
      key: 'quoted"key', definition: { label: 'Quoted', description: 'Quoted key', priority: 4 }, defaultValue: '',
    });
    assert.deepEqual(quoted.payload.order, ['2', '1', 'title', 'quoted"key']);
    const automatic = await post({
      key: 'automatic', definition: { label: 'Automatic', description: 'Default priority' }, defaultValue: '',
    });
    assert.equal(automatic.payload.attributes.automatic.priority, 5);
    let loaded;
    routes['get /__caweb/attributes'](
      { url: `/__caweb/attributes?componentDir=${encodeURIComponent(dir)}` },
      { setHeader() {}, end(value) { loaded = JSON.parse(value); } }
    );
    assert.deepEqual(loaded.order, ['2', '1', 'title', 'quoted"key', 'automatic']);
    assert.equal((await post({ key: 'title', definition: { label: 'Other', description: 'Duplicate' }, defaultValue: '' })).status, 409);
    const renamed = await post({
      key: '3', previousKey: '1',
      definition: { label: 'Renamed', description: 'Numeric key', priority: 99 }, defaultValue: '',
    });
    assert.deepEqual(renamed.payload.order, ['2', '3', 'title', 'quoted"key', 'automatic']);
    const reversed = await request('put', { order: ['3', '2', 'title', 'quoted"key'] });
    assert.equal(reversed.payload.attributes['3'].priority, 99);
    assert.equal(reversed.payload.attributes['2'].priority, 8);
    const deleted = await request('delete', { key: 'title' });
    assert.deepEqual(deleted.payload.order, ['3', '2', 'quoted"key', 'automatic']);
    assert.equal(deleted.payload.attributes['2'].priority, 8);
    assert.equal(deleted.payload.attributes['3'].priority, 99);
    assert.equal(deleted.payload.attributes.automatic.priority, 5);
  } finally {
    process.chdir(previous);
  }
});

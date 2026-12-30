import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { getConfigOptions } from '../src/config.js';
import { buildSchema, validateAttributesFile } from '../src/schema/attributes.js';
import { registerAttributesMiddleware } from '../src/utils/attributesApi.js';
import { buildModuleClassnamesJs, buildPhpClassnameSnippets, normalizeClassnameRules } from '../src/addons/divi/utils/jsx-helpers.js';

test('Divi class generators retain array conditions instead of treating them as static', () => {
  for (const [condition, js, php] of [
    [{ isEmpty: true }, /\.length === 0/, /count\( .* \) === 0/],
    [{ isNotEmpty: true }, /\.length > 0/, /count\( .* \) > 0/],
    [{ includes: false }, /\.includes\(false\)/, /in_array\( false, .* true \)/],
    [{ includes: 0 }, /\.includes\(0\)/, /in_array\( 0, .* true \)/],
    [{ includes: "a'b\\c" }, /\.includes\("a'b\\\\c"\)/, /in_array\( 'a\\'b\\\\c', .* true \)/],
  ]) {
    const rules = [{ attr: 'choices', ...condition, class: 'matched' }];
    assert.equal(normalizeClassnameRules(rules)[0].isStatic, false);
    assert.match(buildModuleClassnamesJs(rules), /Array\.isArray/);
    assert.match(buildModuleClassnamesJs(rules), js);
    assert.match(buildPhpClassnameSnippets(rules), /is_array/);
    assert.match(buildPhpClassnameSnippets(rules), php);
  }
});

test('Divi JavaScript and PHP execute AND/OR rules with independent template bindings', async (t) => {
  const phpCases = [];
  const conditions = [
    { attr: 'choices.innerContent', includes: false },
    { attr: 'layout.innerContent', notWhen: 'custom' },
    { attr: 'project.enabled', source: 'project', projectValue: true, when: true },
  ];
  for (const group of ['all', 'any']) {
    const rules = [{ attr: 'tone.innerContent', [group]: conditions.map((condition) =>
      condition.source === 'project' ? { ...condition, projectValue: group === 'all' } : condition), class: 'tone-{{value}}' }];
    const js = buildModuleClassnamesJs(rules).replace(/^import .*;\n/gm, '').replace('export const', 'const');
    const evaluate = Function('getAttrByMode', 'textOptionsClassnames', `${js}; return moduleClassnames;`)(
      (value) => value?.desktop?.value, () => '');
    const php = buildPhpClassnameSnippets(rules);
    for (const [choices, layout, expected] of [
      [[false], 'wide', true], [[], 'wide', group === 'any'],
      [[false], 'custom', group === 'any'], [['false'], 'custom', false], [[], 'custom', false],
    ]) {
      const attrs = Object.fromEntries(Object.entries({ choices, layout, tone: 'blue' }).map(([key, value]) =>
        [key, { innerContent: { desktop: { value } } }]));
      const classes = [];
      evaluate({ attrs, classnamesInstance: { add: (value) => { if (value) classes.push(value); } } });
      assert.deepEqual(classes, expected ? ['tone-blue'] : []);
      phpCases.push({ attrs, php, expected });
    }
  }
  await t.test('generated PHP follows the same typed truth table', (t) => {
    for (const { attrs, php, expected } of phpCases) {
      const result = spawnSync('php', ['-r', `
        $attrs = json_decode('${JSON.stringify(attrs)}', true);
        $classnames_instance = new class {
          public $classes = [];
          public function add($value, $matched = true) { if ($matched) $this->classes[] = $value; }
        };
        ${php}
        echo json_encode($classnames_instance->classes);
      `], { encoding: 'utf8' });
      if (result.error?.code === 'ENOENT') {
        t.skip('PHP is not installed; JavaScript group evaluation was still verified.');
        return;
      }
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stderr, '');
      assert.deepEqual(JSON.parse(result.stdout), expected ? ['tone-blue'] : []);
    }
  });
});

/** Create a disposable consumer project. */
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-divi-addon-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

/** Write a fixture file and create its parent directories. */
function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
}

test('Divi opt-in controls validation and generated schema', (t) => {
  const root = fixture(t);
  const file = path.join(root, 'attributes.json');
  write(file, { attrs: { d4: false }, title: { label: 'Title', description: 'Title', divi: { type: 42 } } });
  assert.equal(getConfigOptions({}, root).divi, undefined);
  assert.throws(() => getConfigOptions({ caweb: { divi: 'true' } }, root), /caweb\.divi must be a boolean/);
  assert.deepEqual(validateAttributesFile(file), []);
  assert.equal(validateAttributesFile(file, { divi: true }).length, 2);
  assert.deepEqual(buildSchema().properties.attrs.properties.d4, {});
  assert.deepEqual(buildSchema().additionalProperties.properties.divi, {});
  assert.equal(buildSchema({ divi: true }).additionalProperties.properties.divi.type, 'object');
});

test('disabled middleware retains malformed Divi values on root and attribute saves', async (t) => {
  const root = fixture(t);
  const dir = path.join(root, 'src/components/card');
  const file = path.join(dir, 'attributes.json');
  const divi = { type: 42, d4: { name: false }, unknown: ['keep'] };
  write(file, { attrs: { d4: { invalid: true }, id: 'old' }, title: { label: 'Title', description: 'Title', divi } });
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root });
  /** Submit an attribute edit through the middleware. */
  const save = async (body) => {
    let payload;
    const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    await routes['post /__caweb/attributes'](Readable.from([JSON.stringify({ componentDir: dir, ...body })]), response);
    assert.equal(response.statusCode, 200, JSON.stringify(payload));
    return payload;
  };
  const rootSaved = await save({ rootAttrs: { id: 'new' } });
  assert.deepEqual(rootSaved.attributes.attrs, { id: 'new', d4: { invalid: true } });
  const saved = await save({ key: 'heading', previousKey: 'title', definition: { label: 'Heading', description: 'Heading' }, defaultValue: '' });
  assert.deepEqual(saved.attributes.heading.divi, divi);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).heading.divi, divi);
  const cleared = await save({ rootAttrs: null });
  assert.deepEqual(cleared.attributes.attrs, { d4: { invalid: true } });
});

test('enabled middleware rejects malformed Divi metadata', async (t) => {
  const root = fixture(t);
  const dir = path.join(root, 'src/components/card');
  write(path.join(dir, 'attributes.json'), {});
  const routes = {};
  registerAttributesMiddleware(Object.fromEntries(['get', 'post', 'put', 'delete'].map((method) =>
    [method, (url, handler) => { routes[`${method} ${url}`] = handler; }])), { rootDir: root, divi: true });
  for (const body of [
    { rootAttrs: { d4: false } },
    { key: 'title', definition: { label: 'Title', description: 'Title', divi: { type: 42 } } },
  ]) {
    let payload;
    const response = { setHeader() {}, end(value) { payload = JSON.parse(value); } };
    await routes['post /__caweb/attributes'](Readable.from([JSON.stringify({ componentDir: dir, ...body })]), response);
    assert.equal(response.statusCode, 400, JSON.stringify(payload));
  }
});

test('schema command respects the consumer Divi setting', (t) => {
  const root = fixture(t);
  const cli = path.resolve(import.meta.dirname, '../src/schema/cli.js');
  write(path.join(root, 'src/components/card/attributes.json'),
    { attrs: { d4: false }, title: { label: 'Title', description: 'Title', divi: 9 } });
  const run = () => spawnSync(process.execPath, [cli, '--root-dir', root], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  write(path.join(root, 'storybook.config.js'), 'export default { caweb: { divi: true } };\n');
  const result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /d4|divi/);
});

test('export command requires opt-in and exports consumer component metadata', (t) => {
  const root = fixture(t);
  const exporter = path.resolve(import.meta.dirname, '../bin/caweb-divi.js');
  const component = path.join(root, 'custom/components/card');
  const output = path.join(root, 'plugin/src/modules');
  write(path.join(component, 'attributes.json'), {
    attrs: { d4: 'et_pb_legacy_card', active: false, classnames: [{
      attr: 'title', all: [
        { attr: 'title', notWhen: 'custom' },
        { attr: 'project.enabled', source: 'project', when: true },
      ], class: 'card-{{value}}',
    }] },
    title: { label: 'Title', description: 'Title', type: 'string', control: 'text' },
  });
  write(path.join(component, 'default-attributes.json'), { title: 'Card' });
  write(path.join(component, 'card.jsx'), 'export default function Card({ title }) { return <div>{title}</div>; }\n');
  write(path.join(component, 'styles.scss'), '@use "shared";\n');
  write(path.join(root, 'custom/styles/_shared.scss'), '$color: red;\n');
  const run = (source = component) => spawnSync(process.execPath, [exporter, source, output], { cwd: root, encoding: 'utf8' });
  const disabled = run();
  assert.notEqual(disabled.status, 0);
  assert.match(disabled.stderr, /caweb\.divi/);
  write(path.join(root, 'storybook.config.js'), "export default { caweb: { divi: true, srcDir: 'custom' } };\n");
  write(path.join(root, 'attributes.json'), { enabled: true });
  const result = run();
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const moduleFile = path.join(output, 'Card/module.json');
  const module = JSON.parse(fs.readFileSync(moduleFile, 'utf8'));
  assert.equal(module.d4Shortcode, 'et_pb_legacy_card');
  assert.equal(module.active, false);
  assert.equal(module.moduleIcon, 'caweb/module-logo');
  const classnames = fs.readFileSync(path.join(output, 'Card/module-classnames.js'), 'utf8');
  assert.match(classnames, /"title\.innerContent": getAttrByMode\(attrs\?\.title\?\.innerContent\)/);
  assert.match(classnames, /"project.enabled": true/);
  assert.match(classnames, /&&/);
  assert.equal(fs.readFileSync(path.join(root, 'plugin/src/styles/_shared.scss'), 'utf8'), '$color: red;\n');
  const customFile = path.join(output, 'Card/index.js');
  write(customFile, '// Customized module\n');
  const second = run();
  assert.equal(second.status, 0, `${second.stdout}\n${second.stderr}`);
  assert.equal(fs.readFileSync(customFile, 'utf8'), '// Customized module\n');
  const full = run(path.dirname(component));
  assert.equal(full.status, 0, `${full.stdout}\n${full.stderr}`);
  assert.ok(fs.existsSync(path.join(root, 'plugin/webpack.divi.config.js')));
  assert.ok(fs.existsSync(path.join(output, 'modules.php')));
  assert.equal(fs.readFileSync(customFile, 'utf8'), '// Customized module\n');
});

test('export works when the consumer has no shared styles directory', (t) => {
  const root = fixture(t);
  const component = path.join(root, 'src/components/card');
  const output = path.join(root, 'plugin/src/modules');
  write(path.join(root, 'storybook.config.js'), 'export default { caweb: { divi: true } };\n');
  write(path.join(component, 'attributes.json'), { title: { label: 'Title', description: 'Title', type: 'string' } });
  write(path.join(component, 'default-attributes.json'), { title: 'Card' });
  write(path.join(component, 'card.jsx'), 'export default function Card({ title }) { return <div>{title}</div>; }\n');
  const result = spawnSync(process.execPath, [path.resolve(import.meta.dirname, '../bin/caweb-divi.js'), component, output],
    { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

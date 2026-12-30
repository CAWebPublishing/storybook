import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { copyComponentFiles } from '../src/addons/divi/utils/component-files.js';
import { compileJsxToPhp, jsxPhpHelpers } from '../src/addons/divi/utils/jsx-to-php.js';

/** Create isolated parent and child component fixtures. */
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caweb-nested-divi-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const components = path.join(root, 'components');
  for (const name of ['parent', 'child', 'grandchild']) fs.mkdirSync(path.join(components, name), { recursive: true });
  const parent = path.join(components, 'parent', 'parent.jsx');
  const child = path.join(components, 'child', 'child.jsx');
  const grandchild = path.join(components, 'grandchild', 'grandchild.jsx');
  fs.writeFileSync(parent, `import Child from '../child/child.jsx';
export default function Parent(props) {
  return <main><Child label={props.first} /><Child label={props.second} /></main>;
}`);
  fs.writeFileSync(child, `import Grandchild from '../grandchild/grandchild.jsx';
import './styles.scss';
export default function Child(props) { return <section><Grandchild text={props.label} /></section>; }`);
  fs.writeFileSync(path.join(components, 'child', 'styles.scss'), '.child { color: red; }\n');
  fs.writeFileSync(grandchild, 'export default function Grandchild(props) { return <span>{props.text}</span>; }');
  return { root, components, parent, child, grandchild };
}

test('Divi compiles and copies repeated nested component references within configured roots', (t) => {
  const { root, components, parent } = fixture(t);
  const options = {
    componentDir: path.dirname(parent), componentName: 'Parent', sourceFile: parent, componentRoots: [components],
  };
  const compiled = compileJsxToPhp(fs.readFileSync(parent, 'utf8'), options);
  const result = spawnSync('php', [], { encoding: 'utf8', input: `<?php
function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function esc_attr($value) { return esc_html($value); }
class Renderer { ${jsxPhpHelpers}
  public static function render($props) { ${compiled} return $html; }
}
echo Renderer::render(['first' => '<First>', 'second' => 'Second']);
` });
  if (result.error?.code === 'ENOENT') {
    t.diagnostic('PHP is unavailable; runtime verification skipped.');
  } else {
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '<main><section><span>&lt;First&gt;</span></section><section><span>Second</span></section></main>');
  }

  const output = path.join(root, 'export');
  copyComponentFiles(path.dirname(parent), output, 'parent.jsx', { componentRoots: [components] });
  const parentOutput = fs.readFileSync(path.join(output, 'parent.jsx'), 'utf8');
  const childOutput = fs.readFileSync(path.join(output, '__caweb_components/0/child/child.jsx'), 'utf8');
  assert.match(parentOutput, /\.\/__caweb_components\/0\/child\/child\.jsx/);
  assert.match(childOutput, /\.\.\/grandchild\/grandchild\.jsx/);
  assert.ok(fs.existsSync(path.join(output, '__caweb_components/0/child/styles.scss')));
});

test('Divi rejects circular and out-of-root component references', (t) => {
  const { root, components, parent, grandchild } = fixture(t);
  const options = {
    componentDir: path.dirname(parent), componentName: 'Parent', sourceFile: parent, componentRoots: [components],
  };
  fs.writeFileSync(grandchild, `import Parent from '../parent/parent.jsx';
export default function Grandchild() { return <Parent />; }`);
  assert.throws(() => compileJsxToPhp(fs.readFileSync(parent, 'utf8'), options), /Circular component import/);
  const outside = path.join(root, 'outside.jsx');
  fs.writeFileSync(outside, 'export default function Outside() { return <p />; }');
  fs.writeFileSync(parent, `import Outside from '../../outside.jsx';
export default function Parent() { return <Outside />; }`);
  assert.throws(() => compileJsxToPhp(fs.readFileSync(parent, 'utf8'), options), /escapes configured roots/);
  assert.throws(() => copyComponentFiles(path.dirname(parent), path.join(root, 'export'), 'parent.jsx',
    { componentRoots: [components] }), /inside configured roots/);
  fs.symlinkSync(outside, path.join(components, 'child', 'linked.jsx'));
  fs.writeFileSync(parent, `import Outside from '../child/linked.jsx';
export default function Parent() { return <Outside />; }`);
  assert.throws(() => compileJsxToPhp(fs.readFileSync(parent, 'utf8'), options), /escapes configured roots/);
});

test('Divi applies child rich-text sanitization to PHP and copied JSX', (t) => {
  const { root, components, parent, grandchild } = fixture(t);
  fs.writeFileSync(path.join(path.dirname(grandchild), 'attributes.json'),
    JSON.stringify({ text: { divi: { type: 'richtext' } } }));
  const compiled = compileJsxToPhp(fs.readFileSync(parent, 'utf8'), {
    componentDir: path.dirname(parent), componentName: 'Parent', sourceFile: parent, componentRoots: [components],
  });
  const result = spawnSync('php', [], { encoding: 'utf8', input: `<?php
function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function esc_attr($value) { return esc_html($value); }
function wp_kses_post($value) { return strip_tags($value, '<b>'); }
class Renderer { ${jsxPhpHelpers}
  public static function render($props) { ${compiled} return $html; }
}
echo Renderer::render(['first' => '<b>Bold</b>', 'second' => '<i>Text</i>']);
` });
  if (result.error?.code === 'ENOENT') {
    t.diagnostic('PHP is unavailable; runtime verification skipped.');
  } else {
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '<main><section><span><b>Bold</b></span></section><section><span>Text</span></section></main>');
  }
  const output = path.join(root, 'export');
  copyComponentFiles(path.dirname(parent), output, 'parent.jsx', { componentRoots: [components] });
  const copied = fs.readFileSync(path.join(output, '__caweb_components/0/grandchild/grandchild.jsx'), 'utf8');
  assert.match(copied, /__cawebRichText\(props\.text\)/);
});

test('Divi rejects unsupported imported component usage', (t) => {
  const { components, parent } = fixture(t);
  const options = {
    componentDir: path.dirname(parent), componentName: 'Parent', sourceFile: parent, componentRoots: [components],
  };
  const named = `import { Child } from '../child/child.jsx';
export default function Parent() { return <Child />; }`;
  const children = `import Child from '../child/child.jsx';
export default function Parent() { return <Child><span>Content</span></Child>; }`;
  assert.throws(() => compileJsxToPhp(named, options), /named component import/);
  assert.throws(() => compileJsxToPhp(children, options), /children passed to an imported component/);
});

test('Divi does not treat a child JSX utility as a rich-text component', (t) => {
  const { root, components, parent, child } = fixture(t);
  fs.writeFileSync(path.join(path.dirname(child), 'attributes.json'),
    JSON.stringify({ label: { divi: { type: 'richtext' } } }));
  fs.writeFileSync(path.join(path.dirname(child), 'helper.jsx'), 'export const helper = () => <i>Helper</i>;');
  fs.writeFileSync(child, `import { helper } from './helper.jsx';
export default function Child(props) { return <section>{props.label}{helper()}</section>; }`);
  const output = path.join(root, 'export');
  copyComponentFiles(path.dirname(parent), output, 'parent.jsx', { componentRoots: [components] });
  const copied = fs.readFileSync(path.join(output, '__caweb_components/0/child/helper.jsx'), 'utf8');
  assert.doesNotMatch(copied, /__cawebRichText/);
});

test('Divi export publishes nested components and preserves the previous export on a cycle', (t) => {
  const { root, parent, grandchild } = fixture(t);
  fs.writeFileSync(path.join(root, 'storybook.config.js'),
    "export default { caweb: { divi: true, roots: ['components'] } };\n");
  fs.writeFileSync(path.join(path.dirname(parent), 'attributes.json'), JSON.stringify({
    first: { label: 'First', description: 'First', type: 'string' },
    second: { label: 'Second', description: 'Second', type: 'string' },
  }));
  fs.writeFileSync(path.join(path.dirname(parent), 'default-attributes.json'), '{"first":"One","second":"Two"}');
  const output = path.join(root, 'plugin/src/modules');
  const exporter = path.resolve(import.meta.dirname, '../src/addons/divi/storybook-to-divi.js');
  /** Run the source exporter as a consumer project. */
  const run = () => spawnSync(process.execPath, [exporter, path.dirname(parent), output],
    { cwd: root, encoding: 'utf8' });
  const first = run();
  assert.equal(first.status, 0, `${first.stdout}\n${first.stderr}`);
  const renderFile = path.join(output, 'Parent/ModuleTrait/RenderCallbackTrait.php');
  const previous = fs.readFileSync(renderFile, 'utf8');
  assert.match(previous, /static function \(\$props\)/);
  assert.ok(fs.existsSync(path.join(output, 'Parent/__caweb_components/0/child/child.jsx')));
  fs.writeFileSync(grandchild, `import Parent from '../parent/parent.jsx';
export default function Grandchild() { return <Parent />; }`);
  const failed = run();
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /Circular component import/);
  assert.equal(fs.readFileSync(renderFile, 'utf8'), previous);
});

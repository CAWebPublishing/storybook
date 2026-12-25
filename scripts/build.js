import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { buildSchema } from '../src/schema/attributes.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'src');
const output = path.join(root, 'build');
fs.mkdirSync(path.join(root, 'schemas'), { recursive: true });
fs.writeFileSync(path.join(root, 'schemas/attributes.schema.json'), `${JSON.stringify(buildSchema(), null, 2)}\n`);
const files = fs.readdirSync(source, { recursive: true }).map((file) => path.join(source, file));
const entries = files.filter((file) => file.endsWith('.js') &&
  !['manager.js', 'preview.js'].includes(path.relative(source, file)));

await build({
  entryPoints: entries,
  outbase: source,
  outdir: output,
  bundle: false,
  format: 'esm',
  platform: 'node',
  target: 'node22',
});
for (const file of files.filter((file) => file.endsWith('.json'))) {
  const target = path.join(output, path.relative(source, file));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(file, target);
}
await build({
  entryPoints: {
    'components/HtmlInclude': path.join(source, 'components/HtmlInclude.jsx'),
    'client/manager': path.join(source, 'manager.js'),
    'client/attribute-builder': path.join(source, 'addons/attribute-builder/index.jsx'),
    'client/element-builder': path.join(source, 'addons/element-builder/index.jsx'),
    'client/scss-builder': path.join(source, 'addons/scss-builder/index.jsx'),
    'client/panel-split': path.join(source, 'addons/panel-split/index.jsx'),
    preview: path.join(source, 'preview.js'),
  },
  outdir: output,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  packages: 'external',
  target: 'es2022',
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
});

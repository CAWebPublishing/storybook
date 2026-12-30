import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MinimizerPlugin from 'minimizer-webpack-plugin';
import { buildSchema } from './src/schema/attributes.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(root, 'src');

/** Recursively list source files copied into the package build output. */
function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : [file];
  });
}

/** Copy non-bundled source modules and JSON assets into the distribution. */
class CopyNodeModulesPlugin {
  /** Emit source modules and JSON assets alongside the bundled entry points. */
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('CopyNodeModulesPlugin', (compilation) => {
      compilation.hooks.processAssets.tap({
        name: 'CopyNodeModulesPlugin',
        stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
      }, () => {
        for (const file of sourceFiles(source)) {
          const relative = path.relative(source, file);
          const isJavaScript = relative.endsWith('.js') &&
            relative !== 'manager.js' && relative !== 'preview.js';
          if (!isJavaScript && !relative.endsWith('.json') && !relative.endsWith('.tpl')) continue;
          const name = relative.split(path.sep).join('/');
          compilation.emitAsset(name, new compiler.webpack.sources.RawSource(fs.readFileSync(file)),
            isJavaScript ? { javascriptModule: true } : {});
        }
      });
    });
  }
}

/** Write the generated attributes JSON schema after a successful compilation. */
class GenerateSchemaPlugin {
  /** Write the attributes schema only after the compilation succeeds. */
  apply(compiler) {
    compiler.hooks.done.tap('GenerateSchemaPlugin', (stats) => {
      if (stats.hasErrors()) return;
      const directory = path.join(root, 'schemas');
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(
        path.join(directory, 'attributes.schema.json'),
        `${JSON.stringify(buildSchema(), null, 2)}\n`,
      );
    });
  }
}

export default {
  mode: 'none',
  stats: 'errors-only',
  target: ['web', 'es2022'],
  entry: {
    'components/HtmlInclude': path.join(source, 'components/HtmlInclude.jsx'),
    'components/IconPicker': path.join(source, 'components/IconPicker.jsx'),
    'components/FriendlyEditor': path.join(source, 'components/FriendlyEditor.jsx'),
    'client/manager': path.join(source, 'manager.js'),
    'client/icon-controls': path.join(source, 'icon-controls.js'),
    'client/attribute-builder': path.join(source, 'addons/attribute-builder/index.jsx'),
    'client/element-builder': path.join(source, 'addons/element-builder/index.jsx'),
    'client/scss-builder': path.join(source, 'addons/scss-builder/index.jsx'),
    'client/panel-split': path.join(source, 'addons/panel-split/index.jsx'),
    preview: path.join(source, 'preview.js'),
  },
  output: {
    path: path.join(root, 'build'),
    filename: '[name].js',
    module: true,
    library: { type: 'module' },
    clean: true,
  },
  experiments: { outputModule: true },
  externalsType: 'module',
  externals: [
    ({ request }, callback) => {
      if (request && !request.startsWith('.') && !path.isAbsolute(request) && !request.startsWith('node:')) {
        return callback(null, request);
      }
      return callback();
    },
  ],
  resolve: { extensions: ['.js', '.jsx', '.json'] },
  module: {
    rules: [{
      test: /\.jsx?$/i,
      exclude: /node_modules/,
      use: {
        loader: 'babel-loader',
        options: {
          babelrc: false,
          configFile: false,
          presets: [['@babel/preset-react', { runtime: 'automatic' }]],
        },
      },
    }],
  },
  optimization: {
    minimize: true,
    minimizer: [
      // Storybook's Vite globals plugin requires whitespace in preview API imports.
      new MinimizerPlugin({
        include: /^(?:preview|components\/FriendlyEditor)\.js$/,
        terserOptions: { format: { beautify: true, comments: /@vite-ignore/, width: 100000 } },
        extractComments: false,
      }),
      '...',
    ],
    splitChunks: false,
    runtimeChunk: false,
  },
  devtool: false,
  plugins: [new CopyNodeModulesPlugin(), new GenerateSchemaPlugin()],
};

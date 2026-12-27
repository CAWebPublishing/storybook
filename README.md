# @caweb/storybook

Reusable Attribute Builder, Element Builder, SCSS Builder, panel splitting,
preview decorators, development middleware, and component metadata schemas.

## Compatibility and dependencies

The initial supported stack is Storybook 11.0.x, React 18/19, and Vite 6.3 or
newer. Storybook, its React/Vite framework, React/ReactDOM, and Vite are peers.
React and Storybook are external to the compiled browser entries; this package
does not bundle a second copy.

The package does not depend on `@caweb/design-system`, Bootstrap, or any project's
components, stories, header/footer, scripts, or styles.

```bash
npm install --save-dev @caweb/storybook vite \
  storybook@11.0.8 @storybook/react-vite@11.0.8
```

React/ReactDOM must also be installed by the consuming project.

### npm 12 install scripts

npm 12 blocks dependency install scripts unless the project explicitly allows
them. This repository allows the locked versions of `@parcel/watcher`,
`esbuild`, and `fsevents` in `package.json`; review those entries when updating
dependencies. The allowlist does not carry over to projects consuming this
package. If npm blocks a dependency script there, inspect it with
`npm install-scripts ls` and approve only the package and version you intend to
run.

## Consumer configuration

With `@caweb/cli`, keep a root `storybook.config.js`:

```js
export default {
  main: {
    framework: '@storybook/react-vite',
    stories: ['./src/**/*.stories.@(js|jsx|ts|tsx)'],
    staticDirs: ['./public'],
  },
  caweb: {
    builders: { scss: false },
  },
};
```

The preset registers compiled manager entries and preview annotations, adds the
docs addon, and applies shared source aliases, Sass load paths, HTML include
processing, and Markdown source imports through Vite. Vite's development
stylesheet identities keep SCSS live previews scoped to the main and selected
component stylesheets.
Stories and static directories remain the consumer's responsibility. The bridge
adds the preset automatically, so do not also register it in `main.addons`.
Additional addons and main hooks remain supported. Story globs (including
directory/files objects), static directories (including from/to objects), and
relative addon paths are resolved from the root config.

Set `preview` to a project-relative preview module path for browser-only
decorators, styles, and scripts. That module is appended to preview annotations,
not evaluated in Node or serialized into generated configuration.

### Configuration bridge

`@caweb/storybook/config` exports `createConfigBridge`, `createMainConfig`, and
`getConfigOptions`. CLI calls the bridge and cleans its generated directory up
after Storybook completes. The generated ESM main adapter imports the user's root
config at runtime, preserving functions and the child environment. The generated
middleware adapter uses the same root and `caweb` options. Storybook lock bytes
are preserved at the project root, without reconstructing their contents.
Adapters are stored under the stable `.caweb-storybook/` directory, with
isolated subdirectories for concurrent runs; stale runs are pruned at startup.

```js
import { createConfigBridge } from '@caweb/storybook/config';

const bridge = createConfigBridge('/path/to/project/storybook.config.js');
try {
  // Pass bridge.directory as Storybook's --config-dir.
} finally {
  bridge.cleanup();
}
```

The generated middleware reads/writes only
the configured component directories, maintains deletion undo and save revision
checks, and serves the builder endpoints. Schema regeneration uses this package's
API rather than executing a script in the consuming project.

Native `.storybook/main.js` and `.storybook/middleware.js` configuration remains
supported through the package preset and `createMiddleware` exports. CLI uses
native configuration when explicitly passed `--config-dir`, or when no root
config exists.

Filesystem builders are omitted from static production Storybook manager entries;
panel splitting and normal preview behavior remain available.

### Options

With the bridge, place these options under `caweb`; its `rootDir` is determined
by the root config's location.

| Option | Default |
| --- | --- |
| `rootDir` | Root config's directory with the bridge; explicitly set it when using native configuration. |
| `srcDir` | `src` |
| `roots` | `['src/components', 'src/semantics']` |
| `storyRoots` | `['src', 'storybook-pages']` |
| `entry` | `<srcDir>/styles/index.scss` |
| `schemaPath` | `schemas/attributes.schema.json` |
| `loadPaths` | Additional project-relative Sass search paths. |
| `builders` | `{ attributes: true, elements: true, scss: true, split: true }` |
| `defaultDirs` | Optional manager defaults such as `{ attributes: 'src/components/example', scss: 'src/components/example' }`. |
| `docs` | `true`; set to `false` to omit the docs addon. |

Paths cannot escape `rootDir`, and an installed `node_modules` directory cannot
be used as the consumer root. Disable `scss` when a project does not use the
configured main Sass entry. Customize the consumer's Vite setup with the
`main.viteFinal` hook; `caweb.compiler` from the former Webpack integration is
no longer supported.

## Preview and utility exports

The preset provides conditional-argument synchronization, priority ordering, and
the element/SCSS draft preview decorators. Add project chrome and styles in the
consumer's local preview file rather than importing project assets into this
package.

For project-specific URL validation:

```js
import { createValidationDecorator } from '@caweb/storybook/preview';
import { validateHref } from './src/utils/validation.js';

export default {
  decorators: [createValidationDecorator(validateHref)],
};
```

Stories can import metadata helpers through the public API:

```js
import { buildArgTypes, buildArgs, applyPriorityOrder } from '@caweb/storybook/utils/buildArgTypes.js';
```

Other reusable modules are exported under `utils/*` and `addons/*`. Original
sources are available under `source/*` for debugging and regression tests.
Runtime browser entry points are precompiled, so consumers need not transpile
this package's JSX in `node_modules`.

## Reusable components

`HtmlInclude` renders trusted HTML partials without requiring consumers to
transpile package JSX:

```jsx
import HtmlInclude from '@caweb/storybook/components/HtmlInclude';

<HtmlInclude html={headerHtml} as="header" className="global-header" />
```

It accepts `html`, `as` (default `'div'`), and `className`. Other props are not
forwarded. It does not sanitize HTML: use only trusted, repository-controlled
markup, never unsanitized user input. Project HTML partials stay in the consumer.

## Schemas

This package owns the canonical attributes schema and its validators:

- JSON: `@caweb/storybook/schemas/attributes.schema.json`
- API: `@caweb/storybook/schema` exports `buildSchema`, `validateAttributesFile`,
  and `generateAttributesSchema`.
- CLI: `caweb-schema`, or `caweb-schema --check`.

CLI options include `--root-dir`, repeated `--roots`, and `--schema-path`.
Generation writes a consumer-local copy; checking reports schema drift and
invalid attributes without rewriting files. The canonical JSON is generated
from `buildSchema` during package compilation, not maintained separately.

## Development and releases

```bash
npm install
npm test
npm pack
```

`build/` contains committed compiled tooling modules, not design-system frontend
assets, so a fresh checkout does not need a build before use. After changing
source files, run `npm run build` and commit the updated `build/` output. CI
checks that rebuilding does not change or add generated files.
Root `tests/` owns generic builder, classname editor/rules, panel splitting,
SCSS preview, attribute/schema, story-args, and story-cleanup regressions, in
addition to package integration tests. Source-level harnesses load this project's
`src/` directly; public-API tests use compiled exports. Consumer-specific schema,
stylesheet, validation callback, and Divi checks stay in the consuming project.

`prepack` compiles the browser/Node entries and canonical schema with the
package-owned `webpack.config.js`. This package build is separate from the
consumer's Vite-based Storybook framework.

For the first publication, if the package does not yet have a trusted publisher,
use an npm account authorized to publish to the `@caweb` scope and run
`npm publish --access public` after building and testing. Once the package exists,
configure its npm trusted publisher for `CAWebPublishing/storybook` and
`publish.yml`, allowing direct `npm publish`. Create the corresponding GitHub
Release for a manually published version; rerunning the publish job for that
same version will fail because npm does not permit republishing it.

GitHub Actions installs dependencies, builds, and tests pull requests and pushes
to `main`. After tests pass on `main`, it publishes to npm, creates a GitHub
Release, then creates a version-named branch for that commit in a separate job.
Existing version branches are left unchanged. Prerelease versions use the npm
`beta` tag and are marked as GitHub prereleases; stable versions use `latest`.
Publishing requires npm trusted publishing configured for the `publish.yml`
workflow.

Each publish requires a new package version; npm rejects versions that already
exist. If npm publishing succeeds but GitHub Release creation fails, rerun the
failed release job rather than publishing the version again. If version-branch
creation fails after the release succeeds, rerun only the version-branch job.

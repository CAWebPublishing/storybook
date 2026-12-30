# @caweb/storybook

Reusable Attribute Builder, Element Builder, SCSS Builder, panel splitting,
preview decorators, development middleware, and component metadata schemas.

New consumers can start with the [getting-started guide](./GETSTARTED.md).

## Compatibility and dependencies

The supported stack is Storybook 11.1.x, React 18/19, and Vite 6.3 or
newer. Storybook, its React/Vite framework, React/ReactDOM, and Vite are peers.
React and Storybook are external to the compiled browser entries; this package
does not bundle a second copy.

The package does not depend on `@caweb/design-system`, Bootstrap, or any project's
components, stories, header/footer, scripts, or styles.

```bash
npm install --save-dev @caweb/storybook
```

npm 7 and newer automatically install compatible peer dependencies when the
consumer does not already provide them. Other package managers may require
installing the compatible Storybook, React/ReactDOM, and Vite peers explicitly.
The consuming project owns these host packages; they are not bundled into
`@caweb/storybook`.

## Project attribute bindings

The optional root `attributes.json` contains project values. Use
`{{project.logo}}` in interpolated Element Builder text, HTML attributes,
classnames, IDs, and styles, or in Attribute Builder classnames, IDs, and styles.
For example, `{ "logo": "./logo.png", "google": { "search": "id" } }`
supplies `{{project.logo}}` and `{{project.google.search}}`. Nested project
paths are available in builder selectors, visibility and binding rules; arrays
can also be selected as repeat sources. Array items use `item` bindings.
Existing `{{logo}}` bindings still use component Controls. Interpolated project
values must be strings, numbers, booleans, or null; unknown paths and other
interpolated value types are reported as errors.

Builder previews read current project values when the directory is loaded or
refreshed. Saving elements preserves the templates in `elements.json` and embeds
the current project values in generated HTML and JSX. Save again after changing a
project value; Divi exports compiled from generated JSX use the values embedded
in that JSX. The HTML-to-PHP renderer also accepts project bindings in raw
templates. Quote HTML attribute values containing bindings.

The development middleware sends the project map to builder panels, and values
used in generated output are public. Do not put secrets in `attributes.json`.
Builder endpoints require the development middleware and are not available in a
static Storybook build.

## Explicit attribute targets

Declare `parameters.caweb.attributeTarget` in story metadata:

```js
parameters: {
  caweb: {
    attributeTarget: { scope: 'project', namespace: 'navigation' },
  },
}
```

Project definitions live in
`storybook-pages/settings/<namespace>/attributes.json`; values live under
`<namespace>` in root `attributes.json`. Omit `namespace` to target the root
project object using `storybook-pages/settings/attributes.json`. Root targets
only edit declared fields and refuse to create a field that would overwrite an
undeclared root value. Attribute Builder reuses its editors,
validation, CRUD, ordering, and Undo Delete without generating component files.
Controls saves go to `/__caweb/project-values` rather than rewriting the story.
An optional local `parameters.caweb.projectValuesEndpoint` selects a dedicated
CAWeb value-save API with additional domain validation; it receives the field
values directly. Generic saves validate field types and declared choices.
All project writes require same-origin JSON requests.
For project-specific generated files, `caweb.prepareProjectChanges` may return
additional existing file changes (`path`, `original`, and `content`) from
`{ target, previous, next }`. Attribute Builder and generic project-value saves
check and apply these changes in the same transaction as the project values.
Custom project forms can emit `PROJECT_VALUES_PERSISTED_EVENT` after their API
save to rebase the current Controls baseline, including the saved values and
the previous args. The manager acknowledges with
`PROJECT_VALUES_PERSISTED_RESULT_EVENT`; newer edits are retained.
Array/object attributes can declare nested `fields`. Attribute Builder reuses
its field editors for these definitions; nested `defaultValue` entries are
new-item templates, not existing instance values. An array field can set
`recursive: true` to reuse its enclosing fields. Project saves validate nested
types, required fields, and choices. In the friendly editor, array items start
collapsed and can be expanded independently; items with a `label` field show
that value in the summary.

Component stories can declare
`{ scope: 'component', componentDir: 'src/components/card' }`. Existing stories
without a target keep directory inference. Element and SCSS Builder honor an
explicit component directory but do not mount their editors for project targets.
Project targets also disable component-root attrs and component schema
regeneration. Editor instances, events, and deletion history stay isolated by
scope and namespace. Targets select editing storage; `project.*` bindings still
select read-only project values independently.
Targets do not select a renderer: generated project-targeted component stories
still render their component unless the story explicitly supplies an editor.

Import `createFriendlyEditor` from `@caweb/storybook/components/FriendlyEditor`
and set `render: createFriendlyEditor({ attributes, defaults, project, icons })`.
Declare `parameters.caweb.friendlyEditor: true` alongside the explicit target.
The editor shares args with Controls, previews full draft/saved metadata, and
uses the native Controls save handler. Component saves persist story overrides;
project saves use their configured CAWeb endpoint. `icons` is an optional
catalog from `selectionIcons`; without it, icon names remain editable as text.
The CAWeb Controls panel wrapper must be enabled for the Save action.

Rebuild this package and restart Storybook to load changed manager bundles and
middleware.

## Generic Icon Picker

Import `IconPicker` from `@caweb/storybook/components/IconPicker`. This controlled
React component accepts any icon catalog and calls `onChange` with the selected
icon's name, or `''` when cleared. It does not replace Storybook's Controls table
or register a new native control type.

```jsx
import IconPicker from '@caweb/storybook/components/IconPicker';

<IconPicker
  icons={[
    { name: 'home', label: 'Home', tags: ['house'] },
    { name: 'search', label: 'Search' },
  ]}
  value={iconName}
  onChange={setIconName}
  renderIcon={(icon) => <span className={`ca-gov-icon-${icon.name}`} />}
/>;
```

Each catalog entry requires a unique `name`; `label` and string-array `tags` are
optional. Supply `renderIcon` for CSS icons, React SVG components, or another
preview representation. The consuming project owns the catalog and loads any
needed icon stylesheet. Set `disabled` to disable editing and `label` to customize
the picker's legend. Search matches names, labels, and tags.

### Visual Icon Picker control

Configure the local catalog file once in the consumer's `storybook.config.js`.
Relative paths resolve from the directory containing that config. Every Icon
Picker uses this shared catalog, including popped-out Controls and static builds.

```js
export default {
  caweb: {
    iconSelection: './src/icon-library/selection.json',
  },
};
```

Storybook reads and validates the file at startup/build time and embeds the
picker's icon data in the manager. No browser URL or `main.staticDirs` entry is
needed. Restart Storybook after changing the catalog. In Attribute Builder,
choose **Icon Picker** and the **String** value type; no per-attribute catalog
is needed.

```json
{
  "headingIcon": {
    "label": "Heading Icon",
    "description": "Choose a heading icon.",
    "type": "string",
    "control": "icon"
  }
}
```

The visual picker renders in Controls alongside the other fields and stores the
icon name. Its previews use SVG paths from the supplied IcoMoon `selection.json`,
so no icon font is required in the manager or popout. Catalog loading/validation
errors stop startup/build with the configured file path; a missing configuration
appears in the field. Controls uses the icon-aware renderer only for
stories containing icon fields; other stories keep the native renderer. The
icon-aware renderer keeps field priority, conditions, categories, native controls,
and reset/update/create-story actions, but renders its own section layout.
The icon control is available in static Storybook builds as well.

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
| `scssPreviewRoots` | Project-relative directories containing allowed alternate SCSS preview entries; default `[]`. |
| `schemaPath` | `schemas/attributes.schema.json` |
| `loadPaths` | Additional project-relative Sass search paths. |
| `builders` | `{ attributes: true, elements: true, scss: true, split: true }` |
| `defaultDirs` | Optional manager defaults such as `{ attributes: 'src/components/example', scss: 'src/components/example' }`. |
| `docs` | `true`; set to `false` to omit the docs addon. |
| `divi` | `false`; set to `true` to enable Divi metadata editing, validation, and export. |
| `iconSelection` | Optional local path to the shared IcoMoon `selection.json`. |

`caweb.iconSelection` is the optional local file path of the shared IcoMoon
`selection.json` catalog used by all Icon Picker controls. Relative paths resolve
from the root config's directory; absolute paths within the project are also
accepted. Configure the catalog only as `caweb.iconSelection`.

Paths cannot escape `rootDir`, and an installed `node_modules` directory cannot
be used as the consumer root. Disable `scss` when a project does not use the
configured main Sass entry. Customize the consumer's Vite setup with the
`main.viteFinal` hook; `caweb.compiler` from the former Webpack integration is
no longer supported.

### Divi addon

Opt in from the consumer's `storybook.config.js`:

```js
export default { caweb: { divi: true } };
```

With the addon enabled, Attribute Builder exposes Divi mappings and the root
Divi 4 shortcode, and schema generation validates those fields. With it disabled,
the fields are hidden and existing Divi metadata is preserved without validation.
The schema CLI reads this setting from the project root (or `--root-dir`).

Run the package exporter from the consumer project root:

```bash
npx caweb-divi src/components ../divi-plugin/src/modules caweb
# Export one component, or add --clean to remove previously generated modules.
npx caweb-divi src/components/card ../divi-plugin/src/modules caweb
```

The namespace defaults to `caweb`. The exporter requires the addon to be enabled,
uses the consumer's `srcDir` for shared styles, and preserves customized output.
It writes the Divi module files and related generated project files; review them
before deploying. Existing generated-file markers remain compatible with earlier
exports.

The JSX exporter supports default-imported local components within configured
component roots, including repeated and nested references. Imported components
must use supported JSX and cannot receive JSX children. Re-export after a
referenced component changes; unsupported or circular imports fail the export.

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

`buildArgTypes` maps attribute metadata and saved defaults to Storybook controls,
while `buildArgs` creates the initial story args. `applyPriorityOrder` sorts
controls by category and configured priority, returning aligned `argTypes` and
`args` for Storybook.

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

It accepts `html`, `as` (default `'div'`), `className`, and `style`, and forwards
`ref` to the wrapper element. Other props are not forwarded. It does not sanitize
HTML: use only trusted, repository-controlled markup, never unsanitized user
input. Project HTML partials stay in the consumer.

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

## Tests

See the [test guide](./tests/README.md) for coverage by file and commands to run
each test file or an individual named case.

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

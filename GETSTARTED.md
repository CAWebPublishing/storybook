# Get started with `@caweb/storybook`

Essentials for using the shared CAWeb Storybook tools in a consumer project.
For complete configuration and API details, see the
[package README](./README.md).

## 1. Check the supported stack and install

Use Node.js `^22.18.0` or `>=24.11.0`, Storybook `11.1.x`, React/ReactDOM
`18` or `19`, and Vite `6.3` or newer. With npm 7 or newer, install the
package and let npm resolve compatible peer dependencies:

```bash
npm install --save-dev @caweb/storybook
```

Other package managers may require installing the peer dependencies explicitly.
The consuming project owns the Storybook, React, and Vite runtime.

## 2. Add a root Storybook config

Keep `storybook.config.js` in the project root and declare your stories and
static files:

```js
export default {
  main: {
    framework: '@storybook/react-vite',
    stories: ['./src/**/*.stories.@(js|jsx|ts|tsx)'],
    staticDirs: ['./public'],
  },
};
```

When using the CAWeb CLI configuration bridge, the shared preset is registered
automatically. Do not also add `@caweb/storybook` to `main.addons`.
See [consumer configuration](./README.md#consumer-configuration).

## 3. Keep project stories and preview assets local

The package supplies shared builders and middleware, not your project's
components, stories, header/footer, styles, or static assets. Add those paths to
the root config. Use a project-relative `preview` module for browser-only
decorators, styles, and scripts.

## 4. Define component fields with metadata

Component `attributes.json` describes Controls and builder fields; defaults
belong in `default-attributes.json`. Definitions can include types, controls,
labels, categories, priorities, options, visibility conditions, validation, and
nested fields. Use the [Attribute Builder guide](./src/addons/attribute-builder/README.md)
for editor behavior and `builder.json` customization.

## 5. Choose the right attribute target

Stories without an explicit target keep component-directory inference. Declare
one when a story edits a specific component or project:

```js
parameters: {
  caweb: {
    attributeTarget: { scope: 'component', componentDir: 'src/components/card' },
    // Or: { scope: 'project', namespace: 'navigation' }
    // Omit namespace to target the project root.
  },
},
```

Component definitions live beside the component. Namespaced project definitions
live in `storybook-pages/settings/<namespace>/attributes.json`; root project
definitions live in `storybook-pages/settings/attributes.json`.

## 6. Keep project values and component defaults distinct

Component defaults are not project settings. Namespaced project values live
under that namespace in root `attributes.json`; root-target values stay at the
root. Root targets edit only declared fields and preserve unrelated root values.
`project.*` bindings read project values independently of a story's editing
target.

Project values are sent to the browser and may be embedded in generated output.
Never store secrets in project attributes.

## 7. Use each builder for its job

- **Attribute Builder** edits field definitions, defaults, ordering, and metadata.
  See the [Attribute Builder guide](./src/addons/attribute-builder/README.md).
- **Element Builder** edits element trees and generates component HTML/JSX.
  See the [Element Builder guide](./src/addons/element-builder/README.md).
- **SCSS Builder** edits stylesheets and previews unsaved style changes.
  See the [SCSS Builder guide](./src/addons/scss-builder/README.md).

Changing metadata alone does not regenerate component markup. If a metadata
change affects generated output, open and save the component in Element Builder.

## 8. Understand how Controls saves

Component Controls save story args. Project Controls save to the project's
`attributes.json` by default. Set `caweb.projectValuesEndpoint` to use a
project-specific save API for extra validation or generated-file updates.

The optional friendly editor shares args with Controls. Its Save action uses the
CAWeb Controls panel wrapper, so keep that panel enabled. See the
[friendly editor guide](./README.md#explicit-attribute-targets).

## 9. Build the editing experience from field metadata

Array and object attributes can declare nested `fields`, including recursive
arrays and defaults for new items. Friendly-editor array items start collapsed;
if an item has a `label` property, it appears in the summary. Control `priority`
sets display order independently of the field's position in the JSON file.

For the full feature set and configuration options, continue with the
[package README](./README.md).

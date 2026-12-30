# Test guide

The tests use Node's built-in test runner and are kept in this directory. Run
commands from the repository root with the development dependencies installed.

Run the complete suite:

```bash
npm test
```

Run all cases in one file with `node --test tests/<file>.test.js`. The table
below lists each file's coverage and its standalone command.

| Test file | Test cases cover | Run independently |
| --- | --- | --- |
| [`attributeRequirements.test.js`](./attributeRequirements.test.js) | Required metadata, schema consistency, definition validation, conditions, and safe root-attribute/story updates. | `node --test tests/attributeRequirements.test.js` |
| [`attributeTarget.test.js`](./attributeTarget.test.js) | Component, namespaced-project, and root-project targets; CRUD isolation; project saves and Controls synchronization. | `node --test tests/attributeTarget.test.js` |
| [`builderUndo.test.js`](./builderUndo.test.js) | Attribute and Element Builder editing, previews, save/undo behavior, root/project fields, and target handling. | `node --test tests/builderUndo.test.js` |
| [`classnameEditor.test.js`](./classnameEditor.test.js) | Attribute Builder classname/style editors, project conditions, root attrs, Divi fields, and validation feedback. | `node --test tests/classnameEditor.test.js` |
| [`classnameRules.test.js`](./classnameRules.test.js) | Class, style, visibility, and HTML-attribute rule validation and behavior across previews and generated output. | `node --test tests/classnameRules.test.js` |
| [`diviAddon.test.js`](./diviAddon.test.js) | Divi opt-in, metadata validation, schema behavior, and export commands. | `node --test tests/diviAddon.test.js` |
| [`elementOutputPreview.test.js`](./elementOutputPreview.test.js) | Element output preview refresh, project values, saved attributes, and nested references. | `node --test tests/elementOutputPreview.test.js` |
| [`elementRepeat.test.js`](./elementRepeat.test.js) | Repeat bindings, array item scopes, conditional repeats, and preview/HTML/JSX output. | `node --test tests/elementRepeat.test.js` |
| [`friendlyFields.test.js`](./friendlyFields.test.js) | Friendly-editor array item disclosure summaries and collapsed rendering. | `node --test tests/friendlyFields.test.js` |
| [`iconControls.test.js`](./iconControls.test.js) | Icon-aware Controls integration, catalog configuration, native actions, and story deletion UI. | `node --test tests/iconControls.test.js` |
| [`iconPicker.test.js`](./iconPicker.test.js) | Generic icon picker search, custom previews, disabled state, and empty catalogs. | `node --test tests/iconPicker.test.js` |
| [`nestedComponents.test.js`](./nestedComponents.test.js) | Nested component references, bindings, Controls, cycle/path safety, and generated output. | `node --test tests/nestedComponents.test.js` |
| [`nestedDivi.test.js`](./nestedDivi.test.js) | Nested-component Divi export, cycle/path rejection, rich-text sanitization, and safe publishing. | `node --test tests/nestedDivi.test.js` |
| [`package.test.js`](./package.test.js) | Public exports, preset/middleware setup, package contents, schema CLI, and configuration bridges. | `node --test tests/package.test.js` |
| [`panelSplit.test.js`](./panelSplit.test.js) | Panel popouts, styling, tabs, docking, and split-view controls. | `node --test tests/panelSplit.test.js` |
| [`projectInterpolation.test.js`](./projectInterpolation.test.js) | Project-value interpolation, nested bindings, visibility, metadata, previews, and generated output. | `node --test tests/projectInterpolation.test.js` |
| [`scssBuilder.test.js`](./scssBuilder.test.js) | Structured SCSS edits, ordering/comments, middleware validation, and live preview behavior. | `node --test tests/scssBuilder.test.js` |
| [`storyArgs.test.js`](./storyArgs.test.js) | Controls args, metadata priority/conditions, preview synchronization, and friendly-save behavior. | `node --test tests/storyArgs.test.js` |
| [`storyAttributeCleanup.test.js`](./storyAttributeCleanup.test.js) | Safe removal of deleted attribute args and argTypes from related stories. | `node --test tests/storyAttributeCleanup.test.js` |
| [`storyDelete.test.js`](./storyDelete.test.js) | Safe deletion of individual story exports and middleware behavior. | `node --test tests/storyDelete.test.js` |
| [`versionBranch.test.js`](./versionBranch.test.js) | Published-version branch creation and handling of invalid names or remote failures. | `node --test tests/versionBranch.test.js` |
| [`webpackModules.test.js`](./webpackModules.test.js) | Compiled module handling, top-level await, and Vite annotations in preview output. | `node --test tests/webpackModules.test.js` |

To run one named case instead of the whole file, use Node's
`--test-name-pattern` filter with part of its test title:

```bash
node --test --test-name-pattern="root project targets edit only declared root values" tests/attributeTarget.test.js
```

The test names in each file are the exact case names accepted by this filter
and printed by the test runner. This guide is included in the npm package; the
test source files themselves are maintained in the repository.

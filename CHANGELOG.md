# Changelog

Notable changes follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Document each test file's coverage and independent commands in `tests/README.md`, link it from the README, and include the guide in the published package.
- Add a consumer getting-started guide, link it from the package README, and include it in the published package.
- Document single-package installation with npm's automatic peer dependency resolution.
- Document the behavior and return values of the public story metadata helpers.
- Make friendly-editor array items independently collapsible, with labeled summaries.
- Support root project targets without a namespace, preserving unrelated values and synchronizing custom form saves with Controls.
- Allow projects to include conflict-checked generated output in Attribute Builder project-value transactions.
- Export a shared friendly editor for component and project stories, with metadata-driven nested fields, story-scoped save acknowledgements, and native Controls persistence.
- Add shared array/object field editors with nested metadata, new-item defaults, recursive field reuse, and nested project-value validation.
- Support explicit component/project attribute targets, with namespaced project metadata/value CRUD and Controls saves, isolated editor state and deletion history, and component-only Element/SCSS Builder guards.
- Share Single / Match all (AND) / Match any (OR) editing and evaluation across builder classname rules and Element Builder visibility, with independent condition attributes and preserved classname template bindings.
- Extend shared AND/OR conditions to extra HTML attribute visibility and root, inherited, and local conditional styles throughout the builders; preserve output values, project/item references, and existing single rules.
- Support empty-array, non-empty-array, and typed membership conditions across builder classnames, styles, conditional HTML attributes, and Control visibility.
- Expose nested project attribute paths in builder bindings, rules, previews, and generated output.
- Add a confirmed Delete story action to development Controls for local stories.
- Add `form`, `input`, `h5`, and `h6` to the alphabetized Element Builder tag list.
- Support read-only project attributes in Attribute Builder Control visibility and class/style rules, and in Element Builder content, tag, default class, repeat, and nested component bindings.
- Allow project attributes to control conditional extra HTML attributes in Element Builder.
- Allow project attributes to control Element Builder visibility.
- Allow SCSS Builder previews to compile against an explicitly marked, configured stylesheet entry.
- Add empty-array, non-empty-array, and scalar membership operators to Element Builder visibility rules.
- Add array repeat bindings and item fields to Element Builder, with live JSX rendering and default-value HTML snapshots.
- Support conditional extra HTML attributes, including per-item external-link attributes.
- Add nested component references to Element Builder, with instance Controls, parent bindings, shared-attribute confirmation, and JSX/HTML/live previews.
- Compile and copy supported default-imported nested JSX components in Divi exports, with cycle and component-root checks.
- Resolve `{{project.key}}` bindings from the consumer's root `attributes.json` in builder previews and generated output.
- Forward refs and inline styles to the wrapper rendered by `HtmlInclude`.
- Add an opt-in Divi addon with metadata editing, validation, and the `caweb-divi` exporter command.
- Add an optional root `attrs.d4` string field for Divi 4 shortcode metadata.
- Add root `attrs.active` and an Attribute Builder toolbar toggle to group inactive component stories under Deprecated.
- Support conditional `attrs.style` rules with `attr`, `when` / `notWhen`, and literal or bound `value` across builder previews and generated JSX; validate rules and preserve controlling references when attributes are renamed.
- Generate brief inline SCSS comments above added or edited rules alongside scss-docs markers, preserving existing explanatory comments.
- Validate SCSS Builder selector syntax inline before adding or applying a rule.
- Add an Icon Picker control option to Attribute Builder and a visual inline Controls renderer using a shared local `selection.json` file configured with `caweb.iconSelection` and embedded in Storybook.
- Add a reusable visual Icon Picker component with a supplied catalog, search, selection, and clearing; save the selected icon name.
- Allow vertical resizing of the SCSS Builder Generated Output Preview.
- Show saved Element Builder HTML and JSX output below SCSS Builder when the element addon is enabled.
- Resolve `attrs.style` placeholders from Controls in Element Builder previews and generated JSX, preserving saved JSON templates.

### Fixed
- Keep friendly editor preview imports compatible with Storybook's globals transform and exclude decorator-only arguments from save synchronization checks.
- Publish full story-scoped draft metadata so custom preview editors can follow Attribute Builder control-type changes and restore saved definitions on cancellation.
- Refresh native Controls save actions after array and object argument edits.
- Generate valid Storybook arg names for nested Controls and preserve legacy nested values.
- Resolve nested component references in SCSS Builder's saved HTML and JSX previews.
- Align SCSS Builder directory actions with the directory input.
- Show an empty canvas when an Element Builder draft removes every element.
- Preserve draft replacement when selected Sass entries change and normalize stylesheet paths through symlinked project directories.
- Keep long and deeply nested Element Builder tree rows within the tree pane.
- Load nested component previews through Vite's filesystem module URL.
- Prevent classnames editor remove buttons from stretching to the height of their labels.
- Show Element Builder drafts in stories that use explicit render functions while preserving story decorators.
- Resolve nested component story titles to their complete component directories in builders.
- Preserve Vite's dynamic-import annotation in the compiled nested-component preview.
- Compile generated inline-style filters to Divi PHP and omit empty style attributes.
- Avoid automatically loading an unrelated example directory in SCSS Builder for non-component stories.
- Mark copied Node.js modules as ES modules so the build minifier accepts top-level await.
- Resolve PascalCase story names to kebab-case component directories in builders.
- Match the native Storybook Controls footer using its Bar, default buttons, responsive labels, and create-story Modal instead of an inline name field.
- Omit empty resolved inline style values and empty `style` attributes from Element Builder previews and generated output, while preserving numeric zero.
- Anchor icon-aware Controls story actions at the bottom of the panel, with independently scrolling controls and Storybook's unsaved-change visibility and entrance animation.
- Restore native Storybook button and input styling for icon-aware Controls reset, update-story, and create-story actions.
- Insert new SCSS Builder declarations before nested rules and block at-rules, preserving existing declaration order and nested-rule comments.
- Show Controls column headings once per category instead of repeating them for each ordinary field in icon-aware Controls.
- Prevent Element Builder Up/Down/Delete buttons from stretching with taller adjacent panes.
- Include static and bound inner text in Element Builder Up/Down movement, preserving its order in saved HTML, generated JSX, and live previews.
- Restore themed, collapsible category and subcategory headers in icon-aware Controls.
- Register visual Icon Picker Controls during addon initialization, after the native Controls panel is available.
- Keep the SCSS Builder selectors and declarations section at its own height when resizing the output preview.
- Preserve page decorators during Element Builder live preview and report invalid style JSON instead of silently ignoring it.
- Apply kebab-case inline styles through React-compatible property names without changing saved style keys.
- Apply Element Builder `attrs.style` directly to its element in previews and generated JSX.
- Make Element Builder's Up/Down actions traverse into all neighboring non-void tags, including empty tags, and out of parent boundaries while preserving the moved subtree.
- Keep Controls categories in priority order when toggles hide or reveal conditional fields.
- Keep Split View available in every panel popup and restore it when docking after selecting its tab.
- Add an Attribute Builder resolved-attrs preview for interpolation and conditional classes using current Controls values, without changing saved JSON templates.
- Stop applying unbound attribute class names to the root element in previews and generated JSX.
- Interpolate static class names from Storybook args and evaluate root classes and IDs.
- Ignore Vite virtual modules in the HTML and Markdown source plugin so Storybook's preview can load.
- Preserve external import whitespace required by Storybook's Vite globals plugin.

### Changed
- Link each builder's guide from the getting-started document.
- Simplify the project Controls save explanation in the getting-started guide.
- Remove the deprecated top-level `iconSelection` fallback and warning; configure the catalog with `caweb.iconSelection`.
- Place the nested field removal button next to the field selector in Attribute Builder.
- Center the content-width Add Class button in all shared addon classname editors.
- Always enable Element Builder and SCSS Builder live previews, without a toggle.
- Save Element Builder output without prompting before replacing existing HTML or JSX.
- Organize Divi exporter helpers and templates under their respective addon directories.
- Prefer `caweb.iconSelection` for the Icon Picker; warn when using the legacy top-level option.
- Suggest the target component's generated Divi 4 shortcode in the root attrs editor.
- Sort deprecated component stories after active entries in the Storybook sidebar.
- Follow the current story to its new URL after an Attribute Builder root active-state title change.
- Pretty-print valid `attrs.style` JSON with two-space indentation on blur in Attribute Builder and Element Builder, preserving invalid input for correction.
- Use a white background for the SCSS Builder's editable Generated Output Preview.
- Upgrade parse5 to v8 and webpack-cli to v8; retain React 18 and Sass 1 for compatibility.
- Update the PostCSS and Webpack dependency minimums to the latest releases.
- Update Storybook, React/Vite, and docs to 11.1.0 and require Storybook 11.1.x peers.
- Bump the package version to 1.2.0.
- Store temporary config bridges under a stable `.caweb-storybook/` directory with isolated per-run subdirectories and stale-run cleanup.
- Add JSDoc for maintained JavaScript/JSX functions and clarify non-obvious implementation details.
- Add JSDoc to test helpers and clarify non-obvious test setup.

## [1.1.0] - 2026-12-26

### Changed
- Allow the locked `@parcel/watcher`, `esbuild`, and `fsevents` install scripts
  for npm 12 and document the approval policy.
- Replace the esbuild package build script with a package-owned Webpack config.
- Migrate the consumer Storybook framework from Webpack to Vite and retain
  SCSS live-preview stylesheet targeting, HTML includes, and Markdown imports.
- Update Storybook framework and docs peers to 11.0.8.
- Create a version-named branch after publishing, without changing an existing
  branch.

### Fixed
- Run version-branch creation separately so it can be retried if GitHub Release
  creation succeeds but branch creation fails.

## [1.0.1] - 2026-12-25

### Fixed
- Preserve the `caweb-schema` executable when publishing from a clean checkout and build before the npm publish step.
- Avoid npm's executable path normalization warning during publication.

### Changed
- Bump the package version to 1.0.1.
- Commit generated `build/` output so fresh checkouts can use compiled exports without building.
- Update the package description for the initial repository release.
- Use the published Webpack 3 package for development instead of a local tarball.
- Ignore generated Storybook output, logs, local overrides, and editor files while keeping tests and GitHub configuration trackable.
- Set the initial release version to 1.0.0.
- Place compiled tooling and browser entries in `build/` instead of `dist/`.

### Added
- Add a GitHub Actions workflow to build and test changes, publish on pushes to main, and create GitHub releases.
- Add repository Copilot instructions for testing, changelogs, builds, and commits.
- Package-owned regression coverage for builders, classname editing/rules, panel splitting, SCSS previews, attributes/schema, story args, and story cleanup, migrated from design-system tests.
- Precompiled reusable `HtmlInclude` component exported through `@caweb/storybook/components/HtmlInclude`.
- Root configuration bridge with portable story/static paths, shared middleware options, referenced browser preview annotations, and preserved Storybook lock state.
- Reusable Storybook preset and precompiled manager/preview entries.
- Configurable consumer-root middleware for attribute, element, and SCSS builders.
- Canonical metadata schema, shared validators, and configurable schema CLI.
- Explicit Webpack 3, Storybook, renderer, and React peer requirements.
- Static-build gating for filesystem-editing panels and package consumption tests.

## [0.1.0] - 2026-12-23

### Added
- Baseline metadata for the extracted Storybook tooling package.

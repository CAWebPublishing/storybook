# Changelog

Notable changes follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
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

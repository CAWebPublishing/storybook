# Attribute Builder Configuration (`builder.json`)

Stories may explicitly select component or project metadata through
`parameters.caweb.attributeTarget`. Component targets provide `scope:
'component'` and `componentDir`; project targets provide `scope: 'project'` and
`namespace`. Project definitions are stored in
`storybook-pages/settings/<namespace>/attributes.json`, while default values
are read and edited in the root project's namespace. Project targets do not
offer component-root attrs, Divi mappings, or component schema regeneration.
The same editors, validators, ordering, and Undo Delete are reused. Native
Controls saves project values rather than story snapshots. See the package
[targeting guide](../../../README.md#explicit-attribute-targets).

Array and object attributes offer **Item fields** / **Object fields** editors.
Select or create a nested field and use the same key, label, type, control,
options, condition, and validation inputs as root attributes. Valid edits update
the parent draft immediately; save the parent attribute to persist them.
Definitions live under its `fields` map. Nested `defaultValue` entries supply
new-item templates without rewriting existing item values. Recursive arrays
can reuse the enclosing fields rather than copying definitions.
Removing or renaming a field does not delete existing item properties; adjust
those values in Controls before saving against the changed definitions.

The story-scoped `CONTROLS_PREVIEW_EVENT` now includes complete draft
`attributes` for custom editors. Its `argTypes` remains a validation-only
snapshot. `argTypes: null` ends the draft; consumers should restore their saved
metadata. Persisted metadata updates use `ATTRIBUTES_UPDATED_EVENT` and the
explicit target. This lets custom editors reflect unsaved control-type changes
without waiting for JSON hot reload or replacing current values.

[`builder.json`](./builder.json) drives the panel tab title (with a live count pill of non-root attributes), fallback paths, documentation links, automatic `control` -> `divi.type` mapping, section visibility, field placement, field order, labels, placeholders, default selections, and dropdown options rendered by `index.jsx`, `sections.jsx`, and `formModel.js` [0.1.13].

The package preset registers the compiled panel. Set consumer roots and optional
`defaultDirs.attributes` through preset options, with matching middleware options;
project stories and styles remain local.
The builders infer component directories from the full title path under
`Components/` or `Semantics/`; those segments should match the source folders.
The resolved-attrs preview supports `{{project.key}}` from the consumer's root
`attributes.json` alongside component `{{key}}` bindings. Reload the directory
after changing project values. This map is sent to the browser and must not
contain secrets. Nested paths such as `project.google.search` are also available
in the attribute selectors and interpolation.
Project attributes can also control conditional class and style rules and
Control visibility. Select a project attribute in the editor; saved rules mark
it with `"source": "project"` so a similarly named component Control remains
independent. Project values are read-only snapshots, not editable Controls.
Restart Storybook after changing them to refresh Control visibility.
Divi fields and automatic mappings require `caweb.divi: true`. When disabled,
existing Divi metadata is retained on saves without being validated.

In development, Controls offers **Delete story** for local stories, even when
there are no unsaved changes. Confirming removes the selected story export from
its source file, without deleting the file; local declarations needed by other
code are retained. The action is unavailable for composed stories, tests,
production, and stories with `controls.disableSaveFromUI` enabled. Unsupported
export forms are reported without changing the file.

Saved component references appear under **Nested components**, with their
instance values or parent bindings. Use Controls for per-instance values and
Element Builder to change bindings. **Edit shared attributes** opens the original
component; saving, reordering, deleting, or restoring its attributes requires
confirmation when it is referenced elsewhere. Remove a parent binding before
renaming or deleting its child attribute. Attribute edits do not regenerate
component markup: after changing classes, styles, or other metadata used by
Element Builder, open and save that component in Element Builder so the shared
JSX and HTML reflect the change.

After loading, saving (`POST`), reordering (`PUT`), restoring, or deleting (`DELETE`) an attribute, `index.jsx` emits `caweb/attributes/updated` with the component directory, attributes, defaults, and saved order so open builders targeting that directory stay synchronized. Other directories are not switched. Unsaved edits are preserved if another panel removes the selected attribute.

Shared event names and form styles live in [`../shared/events.js`](../shared/events.js) and [`../shared/styles.js`](../shared/styles.js).

Because `builder.json` is imported into Storybook's manager bundle, restart Storybook and hard-refresh the browser tab (`Cmd+Shift+R` / `Ctrl+Shift+R`) after editing it [0.1.13].

## Top-Level Structure

```json
{
  "panel": {},
  "controlToDiviType": {},
  "sections": {},
  "fields": {}
}
```

### 1. `panel`

Controls tab-level defaults and the optional top-bar link in `index.jsx`, plus fallback values in `formModel.js` [0.1.13]:

| Key | Type | Description |
| --- | --- | --- |
| `title` | `string` | Label shown on the Storybook addon panel tab beside the live attribute counter pill (falls back to `"Attribute Builder"`) [0.1.13]. |
| `defaultDir` | `string` | Fallback directory path when `guessDirFromTitle()` cannot match `Components/...` or `Semantics/...`, and placeholder on the target directory input [0.1.13]. |
| `defaultCategory` | `string` | Fallback `category` value used by `createEmptyForm()` when no story title segment is available [0.1.13]. |
| `docsUrl` | `string` | Optional URL rendered as a link in the top action bar (`target="_blank" rel="noopener noreferrer"`). Omit or leave empty to hide it [0.1.13]. |
| `docsLabel` | `string` | Link text shown for `panel.docsUrl` (falls back to `"More info"`) [0.1.13]. |

### 2. `controlToDiviType`

Maps a Storybook `control` type string to a `divi.type` value whenever you change the `control` field in `index.jsx` (`resolveDiviTypeForControl()` in `formModel.js`):

```json
"controlToDiviType": {
  "boolean": "toggle",
  "file": "upload"
}
```

- Keys match the resolved Storybook control type (such as `"boolean"` or `"file"`).
- Values only apply when a matching option exists inside `fields.diviType.options`. Removing `"toggle"` or `"upload"` from `fields.diviType.options` disables that auto-selection without editing JS.
- Setting `control` to `"boolean"` also switches `defaultValueText` to a `role="switch"` toggle button (`False` / `True`) and parses saved defaults as booleans. Changing `type` alone leaves the textarea in place.

### 3. `sections`

Turns individual fieldsets on or off and sets their `<legend>` headings in `sections.jsx` [0.1.13]:

| Section Key | Component in `sections.jsx` | Default Fields (`SECTION_FIELDS`) |
| --- | --- | --- |
| `core` | `CoreControlSection` | `key`, `label`, `type`, `priority`, `category`, `control`, `attrRequired`, `description`, and `defaultValueText` [0.1.13]. |
| `options` | `OptionsAndConditionSection` | `optionsText` and `labelsText` [0.1.13]. |
| `condition` | `OptionsAndConditionSection` | `ifArg`, `ifOperator`, and `ifValueText` [0.1.13]. |
| `validation` | `ValidationSection` | `validationType`, `validationDomain`, `allowRelative`, `required`, and `itemField` [0.1.13]. |
| `divi` | `DiviMappingSection` | `diviType`, `diviGroup`, `diviD4Name`, and `diviD4Expand` [0.1.13]. |
| `attrs` | `HtmlAttrsSection` | `attrsClassnamesText`, `attrsId`, and `attrsStyleText` [0.1.13]. |

Each section object accepts [0.1.13]:

- `enabled` (`boolean`) — Set to `false` to hide that fieldset without removing saved values from existing attributes [0.1.13].
- `legend` (`string`) — Text rendered inside the section's `<legend>` [0.1.13].

When both `options.enabled` and `condition.enabled` are `false`, `OptionsAndConditionSection` returns `null` so no empty wrapper column is rendered [0.1.13].

### 4. `fields`

Configures individual form inputs keyed by their internal state name in `formModel.js` [0.1.13]. Each field joins the section named in `section` (falling back to `SECTION_FIELDS` when omitted) and sorts by numeric `priority` first, then `builder.json` key order [0.1.13].

Adding a non-empty `options` array to any field entry automatically renders it as a `<select>` dropdown in `sections.jsx` [0.1.13]. If an existing attribute holds a saved value outside that list, `renderField()` adds a temporary `<option>` so the saved value stays visible and intact on save [0.1.13].

Attribute key, label, and description are marked with a red asterisk before the label, are
required, and cannot contain only whitespace. Root `attrs` editing does not
require these fields.
The conditional **Target arg** dropdown lists all attributes in their current
order, including changes made in another open Attribute Builder for the same
directory. Moving an attribute changes its position in the file without changing
its priority; Controls continue to sort by priority. Choose **Custom target arg**
to enter a value outside that list.
New attributes start with an empty key and a placeholder.

When editing root attrs, the **Active** checkbox appears beside **Regenerate
Schema** and is enabled by default when `active` is absent. Saving it unchecked
stores `"active": false` and rewrites local story
titles from `Components/Card` to `Components/Deprecated/Card`; reactivating or
deleting root attrs restores the titles. Title updates require static titles in
the component directory's story files; unsupported titles block the save.
Editing `attributes.json` directly does not rewrite stories; save root attrs in
the builder to apply an inactive state. Changing titles also changes Storybook
story IDs and links. After a successful title update, the builder follows the
current story to its new URL once Storybook has refreshed its index. Existing
bookmarks and links to the old story ID do not redirect.
The shared preset sorts deprecated entries after active entries, placing the
Deprecated group last among its siblings in the sidebar.

With the Divi addon enabled, root attrs also accepts an optional **attrs.d4** string for the Divi 4
shortcode. The field suggests a shortcode based on the target directory; the
placeholder is not saved unless entered. Clearing the field removes it from
the saved root attrs.

Valid input is pretty-printed with two-space indentation when the field loses
focus. Typing is not interrupted; invalid input remains editable with an inline error.

The **attrs.style** JSON field accepts plain values, `{{attributeName}}`
bindings, and conditional property rules:

```json
{
  "color": {
    "attr": "variant",
    "when": "danger",
    "value": "{{dangerColor}}"
  },
  "display": "flex"
}
```

Use an existing attribute key for `attr` without braces, and a string, number,
or boolean for `when` / `notWhen`. Both conditions may be supplied. Alternatively,
use one array operator: `isEmpty: true`, `isNotEmpty: true`, or `includes` with
a string, number, or boolean. These operators also work in root and individual
classnames and Control visibility. Array operators require an actual array and
cannot be combined with other operators in the same row. The **Array is empty** and **Array is
not empty** operators hide the condition value field; **Array includes value**
keeps it. Control visibility also retains legacy platform-object membership.
`value` must
be a string or number; its bindings refer to attribute names. **Resolved attrs**
evaluates rules using current Controls without changing saved templates.
Unmatched rules omit their property, including when the controlling value is
missing or null. Invalid rules cannot be saved. Renaming an attribute updates
style-rule controlling references; remove references in other metadata before
deleting the attribute. See [Element Builder](../element-builder/README.md#conditional-inline-styles)
for output and style precedence details.

Root and individual **attrs.style** JSON fields also accept `all` (AND) / `any`
(OR) groups with the same shared condition validation as Element Builder:

```json
{
  "color": {
    "all": [
      { "attr": "items", "isNotEmpty": true },
      { "attr": "variant", "notWhen": "custom" }
    ],
    "value": "{{dangerColor}}"
  }
}
```

Each flat, nonempty group row selects its own component or project attribute;
project rows use `"source": "project"`. Keep `value` on the outer rule, without
an outer `attr` or `source`. Renaming and deletion protection include group
members. Native Control visibility (`if`) remains unchanged.

**Icon Picker** stores a string icon name and provides a searchable visual picker
in Controls. Configure `caweb.iconSelection` once in the consumer's
`storybook.config.js`, for example `./src/icon-library/selection.json`, relative to
that config's directory. The local file is embedded in Storybook; no static
directory or browser URL is needed. All Icon Pickers share this catalog; individual
attributes only need `"type": "string"` and `"control": "icon"`. Icon
previews use SVG paths directly, including in popped-out Controls.
Category and subcategory headers follow the manager theme and can be collapsed
independently without changing field priority.
Native controls share tables, with column headings shown only once per visible
category, even when icon pickers or subcategories split its controls.
Reset, Update story, and Create story use Storybook's native themed buttons and
Bar component in a 41px footer anchored to the panel bottom while controls scroll
independently. The footer matches native action order, spacing, tooltips, unsaved
changes text, and compact labels in narrow panels. **Create new story** opens
Storybook's native Modal with an export-name field and Create / Cancel actions.
Like native Controls, the bar slides in for unsaved changes to an editable
development story and disappears after resetting or saving.
Unsaved edits preview in the current story's Controls, and changes to a default
value update the canvas. Category changes regroup Controls immediately,
including clearing a category to remove its group. Priority edits reorder
Controls without saving. Categories retain their minimum configured priority even when conditional
controls are hidden; visible controls remain priority-ordered within each category.
The Controls panel subscribes to draft-preview events so these updates also
render in Split View, and to story-args updates so native save actions refresh
after editing array and object controls. Invalid intermediate input leaves the
last valid preview visible. Clear the form or switch attributes to discard the
preview.
The **Generated Output Preview** keeps interpolation templates intact in its JSON
file tabs. **Resolved attrs** shows root or selected-attribute HTML metadata with
static class names, conditional class rules, and IDs resolved using current
Controls values. It updates as Controls change without altering saved templates.
The Controls **Update story** action saves cleared colors as empty strings so
previously saved colors do not reappear after a reload.
Deleting an attribute also removes its static `args` and `argTypes` overrides
from related stories. Rendering code is left unchanged. If a related story has
dynamic overrides that cannot be inspected safely, deletion stops with a
message so those overrides can be updated manually first.
**Undo Delete** restores a deleted attribute, its default, and its removed
story overrides, while retaining subsequent changes to other attributes.
Undo stops without changing files if the key already exists or a rewritten
story has changed since deletion. Deletion history is available only for the
current Storybook session; restarting the server or refreshing the manager
clears it.

| Property | Type | Used By | Description |
| --- | --- | --- | --- |
| `section` | `string` | All fields | Optional section key (`core`, `options`, `condition`, `validation`, `divi`, or `attrs`) that moves the field into that fieldset [0.1.13]. |
| `label` | `string` | All fields | Visible `<label>` or checkbox text rendered by `FieldHeading` [0.1.13]. |
| `priority` | `number` | All fields | Optional numeric sort override within the section (lower numbers render first; ties follow `builder.json` key order) [0.1.13]. |
| `placeholder` | `string` | Text inputs & textareas | Input placeholder hint. `defaultValueText` overrides its placeholder when `type` is `array` or `object`, and `ifValueText` overrides its placeholder when `ifOperator` is `truthy` or `exists` [0.1.13]. |
| `default` | `string` | `type`, `control`, `ifOperator`, `validationType`, `diviType` | Initial value used by `createEmptyForm()` (new attributes automatically default `priority` to `count + 1`) [0.1.13]. |
| `options` | `Array<string \| { value, label }>` | Any field | Converts the field into a `<select>` dropdown. Strings set both `value` and text; objects map `value` and `label` [0.1.13]. |
| `docsUrl` | `string` | All fields | Optional inline documentation link beside the label (`target="_blank" rel="noopener noreferrer"`) [0.1.13]. |
| `docsLabel` | `string` | All fields | Link text for `docsUrl` (falls back to `"Docs"`) [0.1.13]. |

## Common Customization Recipes

- **Add a new auto-mapped Divi control type:** add the entry to `fields.diviType.options` (for example, `{ "value": "range", "label": "range" }`), then add `"range": "range"` inside `controlToDiviType`.
- **Move a field into another fieldset:** add `"section": "core"` and `"priority": 1` on any field key under `fields` without modifying `sections.jsx`.
- **Add an inline reference link beside a field:** set `"docsUrl"` and `"docsLabel"` on that field entry.

Keep server-side validation aligned when adding values to constrained fields [0.1.13]:

- `type`, `ifOperator`, and `validationType` are checked against allowlists (`VALID_TYPES`, `VALID_IF_OPERATORS`, and `VALID_VALIDATION_TYPES`) in [`../../utils/attributesApi.js`](../../utils/attributesApi.js) and [`../../schema/attributes.js`](../../schema/attributes.js).
- `control` (any non-empty string, `false`, or `{ type, labels, ... }` object) and `diviType` (any non-empty string) accept open values in both files, so new dropdown options only need to be added to `builder.json` [0.1.13].
- Providing `labelsText` alongside `optionsText` writes `control: { type, labels }` with `options` at the top level of the attribute entry.
- `diviD4Name` accepts one or more comma-separated snake_case keys (storing a single string or `string[]`), and pairing it with `diviD4Expand` saves `{ name, expand }` (`VALID_D4_OBJECT_KEYS` / `ALLOWED_D4_OBJECT_KEYS`) [0.1.13].
- The `attrs.classnames` editor shares **Add Class**, **Static** / **Conditional** types, equal-to / not-equal-to operators, and text, number, or boolean condition values with Element Builder. Root rules select a controlling attribute; individual attribute rules use their owning attribute. Conditional outputs support `{{value}}`. Existing static strings, rule arrays, `template` outputs, and combined conditions remain editable without changing their format. Incomplete rules show validation errors and cannot be saved. See `schemas/README.md` for the rule format. Selecting **Edit: root attrs (component root)** saves or deletes component-root `attrs` while keeping `attrs` pinned first and preserving attribute order and priorities.
  Choose **Match all (AND)** or **Match any (OR)** to combine independent condition
  rows in root and individual classname fields. The selected/default classname
  attribute still supplies `{{value}}`; group rows may select other component or
  project attributes. Groups must be flat and nonempty. Switching to Single keeps
  the first condition. See [condition groups](../element-builder/README.md#andor-condition-groups)
  for examples. This does not change native Control visibility (`if`) conditions.

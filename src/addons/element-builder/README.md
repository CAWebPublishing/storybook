# Element Builder Configuration (`builder.json`)

[`builder.json`](./builder.json) configures the panel tab label, fallback component directory, responsive dock layout widths, autocomplete suggestions for extra HTML attributes, and the allowed tag list rendered by `index.jsx`. Visual styles live separately in `styles.js`, with shared form styles and event names in [`../shared/styles.js`](../shared/styles.js) and [`../shared/events.js`](../shared/events.js).

The package preset registers the compiled panel. Configure consumer roots and
matching development middleware locally; story paths select the edited component.

Because `builder.json` is imported into Storybook's manager bundle, restart Storybook and hard-refresh the browser tab (`Cmd+Shift+R` / `Ctrl+Shift+R`) after editing it.

## Top-Level Structure

Up/Down moves elements one position at a time, including before and after a
parent's static or bound inner text. Crossing inner text keeps the element inside
its parent; another click at the boundary promotes it out. The optional
`textPosition` property stores how many children precede inner text (default `0`)
and is respected by saved HTML, generated JSX, and live previews.
Text markers in the Element Tree show these positions without adding HTML
elements or changing the parent's text binding.
Tree rows and Up/Down/Delete buttons retain their natural height when adjacent
editor panes are taller.

```json
{
  "panel": {},
  "layout": {},
  "commonHtmlAttrs": [],
  "tagHtmlAttrs": {},
  "tags": []
}
```

### 1. `panel`

Controls tab metadata and fallback path resolution in `index.jsx`:

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `string` | `"Element Builder"` | Label displayed on the Storybook panel tab. |
| `defaultDir` | `string` | `"src/components/panel"` | Placeholder on the target directory input when no story path is loaded. |

### 2. `layout`

Controls how `ResizeObserver` switches between bottom-docked (single non-wrapping horizontal row with **Element Tree**, **Selected Element**, and a flex-growing **Generated Output Preview** on the right) and side-docked (vertical single-column stack):

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `wideBreakpoint` | `number` | `820` | Minimum panel width in pixels required to lay out the three panes side by side without wrapping. Below this width, all panes stack vertically at `100%` width. |
| `treeWidth` | `number` | `240` | Fixed pixel width (`flex: 0 0 <treeWidth>px`) of the **Element Tree** pane in wide/bottom-docked mode. |
| `selectedWidth` | `number` | `280` | Fixed pixel width (`flex: 0 0 <selectedWidth>px`) of the **Selected Element** pane in wide/bottom-docked mode. Any remaining horizontal width goes to **Generated Output Preview** (`flex: 1 1 0%`). |

### 3. `commonHtmlAttrs`

Global HTML and common ARIA attribute suggestions shown for every tag under
**Extra HTML attributes**:

```json
"commonHtmlAttrs": [
  "role",
  "aria-label",
  "aria-labelledby",
  "aria-describedby",
  "aria-expanded",
  "aria-controls",
  "aria-hidden",
  "tabindex",
  "title"
]
```

- Suggestions combine `commonHtmlAttrs` with `tagHtmlAttrs` for the selected
  element's current rendered tag, removing duplicates. Changes to the fallback
  tag or bound tag value in Controls update the suggestions immediately.
- Each panel has its own autocomplete list, so Split View panels can suggest
  attributes for different tags independently.
- Any valid HTML or `aria-*` / `data-*` attribute can still be typed manually even
  if it is not suggested. Changing tags does not remove existing attributes or
  block saving custom or unsuggested attributes.
- Reserved attributes (`class`, `id`, `style`, `data-bind`, `data-tag-bind`) are still validated and blocked by `validateHtmlAttrName()` so they stay managed by their dedicated fields.

### 4. `tagHtmlAttrs`

Tag-specific suggestions keyed by lowercase HTML tag name. Keep global
attributes in `commonHtmlAttrs` and tag-specific attributes here:

```json
"tagHtmlAttrs": {
  "a": ["href", "target", "rel", "download"],
  "button": ["type", "disabled", "name", "value"],
  "img": ["src", "alt", "width", "height"],
  "ol": ["start", "reversed", "type"],
  "li": ["value"]
}
```

Tags without an entry show only the global suggestions. This map provides
autocomplete suggestions, not a tag-specific validation allowlist.

### 5. `tags`

Array of `{ value, label }` entries populating the **Tag (fallback)** `<select>` dropdown for each node in the tree:

```json
"tags": [
  { "value": "div", "label": "div" },
  { "value": "section", "label": "section" },
  { "value": "figure", "label": "figure" },
  { "value": "figcaption", "label": "figcaption" }
]
```

- `value` is the fallback HTML element tag used when `tagBind` is empty or unset.
- `label` is the visible text shown inside the dropdown.

## Node Schema

The tree's **Up** and **Down** buttons traverse siblings and nested subtrees.
**Down** moves the element into the neighboring sibling as its first child,
and **Up** moves it into it as its last child, including tags that have no
children yet. Void tags such as `img` cannot contain children, so movement
passes them as siblings. Moving the first child up places it immediately
before its parent; moving the last child down places it immediately after its
parent. Repeated clicks traverse deeper nesting while retaining the element's
entire subtree. At the outermost tree boundaries, the buttons are disabled.

- `tag` — Fallback HTML tag string selected from `tags`.
- `tagBind` — Attribute key for dynamic heading or wrapper tags, read from Controls and stored in `elements.json` without emitting a `data-tag-bind` attribute. **Bound tag value** is read-only in Element Builder; change it in Controls.
- `visibility` — Optional `{ "attr": "showButton", "when": true }` condition controlling whether the element and its children render. Use `notWhen` for inequality; comparisons use the same typed values as conditional classes.
- `attrs` — Element-level `classnames` can contain static strings and conditional rule objects; `id` is a string and `style` is a property map containing plain values, bindings, or conditional rules.
- `classBind` — Default attribute key for element-level conditional classnames without their own `attr`. When unset, those rules use the content binding.
- `htmlAttrs` — Extra non-reserved attributes supporting `{{attrKey}}` interpolation.
- `bind` — Attribute key for dynamic inner content, synced two-way with Controls via `useArgs()` and stored in `elements.json` without emitting a `data-bind` attribute.
- `metadataBind` — Optional attribute key for inheriting `attrs.classnames`, `attrs.id`, and `attrs.style` independently of content and HTML attribute bindings. When empty or absent, the content binding supplies metadata as before.
- Classnames inherited through `metadataBind` (or `bind` when unset) are shown separately as read-only entries.
  Additional element classes remain editable. An inherited ID is read-only and
  takes precedence over a local ID while bound. Inherited styles are displayed
  read-only; local styles can override individual properties. Removing the metadata
  binding falls back to the content binding, or removes inherited values when there
  is no content binding. Local values are preserved; inherited metadata is not
  copied into the node.
- `text` — Inner text, or fallback when the bound value is empty. Supports `{{attrKey}}` interpolation from Controls; generated static HTML retains the tokens.
- Live element previews use current canvas arguments, including changes from Controls in Split View.
- `children` — Nested child element nodes.

When generating `<slug>.jsx` and rendering live preview, root-level `attrs.classnames` and `values.className` apply to the root element. Per-attribute classes apply only to an element bound to that attribute through `metadataBind` or `bind`; they are not automatically added to the root. Local element classes remain on their respective elements. Conditional rules are evaluated against their controlling attribute; all matching rules apply. See `schemas/README.md` for the format.

The output preview follows the current story's Controls values, including when both panels are open in Split View.
Unsaved element changes, including interpolated extra HTML attributes, also update the Storybook canvas while **Live preview** is enabled; disabling it or discarding changes restores the saved story.
**Undo Delete** restores a deleted element and its children without reverting
other edits. It can restore a deletion after saving; save again to persist the
restoration. If its parent no longer exists, restore the parent first. Deletion
history is available only until the Storybook manager is refreshed.

## Conditional inline styles

Valid JSON is pretty-printed with two-space indentation when the field loses
focus. Invalid input is preserved with its validation error, without changing
the last valid styles.

Enter style rules in **attrs.style (JSON object)**:

```json
{
  "color": {
    "attr": "variant",
    "when": "danger",
    "value": "{{dangerColor}}"
  },
  "opacity": {
    "attr": "enabled",
    "notWhen": false,
    "value": 1
  },
  "display": "flex"
}
```

Rules require an existing controlling `attr`, `when` and/or `notWhen`, and a
string or numeric `value`. Comparisons are strict and typed, like class rules;
missing or null controlling values never match. Values support ordinary
`{{attributeName}}` bindings, preserving numbers for exact placeholders.
Unmatched rules omit their property in HTML previews, live React previews, and
generated JSX. Saved JSON retains rule objects; static `.html` omits conditional
properties because it has no runtime Controls values, while retaining plain
values and their placeholders.

Element Builder omits properties whose resolved values are empty, whitespace-only,
null, or undefined. This includes matching rules with empty value bindings and
empty custom properties. Numeric zero is retained. When no properties remain,
no inline `style` attribute is rendered. Saved JSON templates are unchanged.
Clearing a previously styled element also removes the empty attribute left by
React, without remounting the element or losing child input state.

Root, inherited, and local styles merge before evaluation, with local properties
taking precedence. An unmatched local rule does not restore an overridden
inherited property. Malformed rules or unknown controlling attributes block saves.

## Enforcement and binding expectations

[`enforcement.js`](./enforcement.js) is the shared entry point for Element
Builder validation in the panel and the save middleware. It owns node validation,
HTML attribute restrictions, binding compatibility, and draft preview filtering,
and reuses the shared classname and visibility rule validators. Attribute Builder
and SCSS Builder validation are unchanged.

| Field | Expected binding |
| --- | --- |
| `bind` | An existing attribute producing string or number content. File, object, array, and boolean controls are not compatible with inner content. |
| `tagBind` | An existing string attribute producing valid, non-void HTML tag names, such as `h2`, `section`, or `my-element`. All declared option values must also be compatible. |
| `classBind` | An existing attribute used by conditional classes. Boolean attributes are allowed. |
| `metadataBind` | Any existing attribute, including file, object, array, or boolean controls. This reads only its `attrs` metadata, not its value as content. Unknown keys block saving. |
| `visibility.attr` | An existing attribute compared with a string, number, or boolean condition. Boolean attributes are allowed. |

Declare the bound attribute's `type` in `attributes.json`. When it is absent,
compatible text, color, select/radio, number, and range controls can supply an
inferred type. Unknown keys, incompatible types or options, malformed nodes,
invalid class/visibility rules, and invalid or reserved HTML attributes block
saving, including saves sent directly to the middleware. Reserved HTML attributes
are `class`, `className`, `id`, `style`, `data-bind`, and `data-tag-bind`; use their
dedicated fields instead.

The panel also checks current Controls values before saving. Missing, null, or
empty bound values retain fallback behavior. Invalid bindings are omitted from
draft previews, and the panel displays a validation error; correct the binding
before saving. The server validates attribute definitions and declared options,
not the current browser's Controls values.

For example, bind a heading's content to a string `title` attribute, its tag to a
string `titleHeadingLevel` attribute with options `["h1", "h2", "h3"]`, and its
visibility to a boolean `showTitle` attribute. Do not bind a file-control `image`
attribute as inner content: file/object sources need explicit source handling;
nested placeholders such as `{{image.src}}` are not supported.

**Bound tag value** is read-only in Element Builder and follows changes made in
Controls, including Split View. The binding key and fallback tag remain editable.
Inherited classnames and IDs are also read-only while bound; additional local
classes remain editable, and unbinding restores any preserved local ID.

## Explicit metadata binding

Use **Metadata attribute key** when an element needs an attribute's classes, ID,
or styles without using its value as inner content. This is useful for an image
whose source is already assigned in **Extra HTML attributes**:

```json
{
  "tag": "img",
  "metadataBind": "image",
  "htmlAttrs": { "src": "{{image}}" },
  "attrs": { "classnames": ["local-image-class"] },
  "children": []
}
```

This inherits `attributes.image.attrs` while keeping source interpolation
independent. Changing or removing `src` does not change the metadata binding.
Placeholders in other HTML attributes do not implicitly inherit metadata.
Conditional inherited classes use the metadata attribute's value, not the content
attribute's value. Additional local classes remain editable, inherited IDs take
precedence, and local styles override inherited styles property by property.

An explicit metadata key replaces the content binding as the metadata source.
Clear it to use content metadata again; if there is no content binding, clearing
it removes the inherited metadata while preserving local fields and HTML
attributes. These rules apply to live preview, HTML/JSX previews, and generated
HTML/JSX. Existing nodes without `metadataBind` keep their content-based
inheritance. File URLs and placeholder syntax are unchanged by this feature.

## Conditional classnames

Select the element, expand **attrs.classnames**, and use **Add Class**. Choose **Static** for a class that can include `{{attrKey}}` placeholders, or **Conditional** to select an attribute, an equal-to or not-equal-to operator, and a class name. Static placeholders use current Controls values in previews and generated JSX; missing or null values become empty strings. Saved static HTML retains the placeholders. Conditional class names can include `{{value}}` to insert the attribute value. Condition values can be text, numbers, or booleans. Each conditional class can use a different attribute. Existing rules containing both conditions remain intact until an individual operator is selected.

For example, add the static class `card`, then two conditional classes bound to `layout`: one with **When equal to** `custom` and class `card-default`, and another with **When not equal to** `custom` and class `card-{{value}}`. They are stored as:

```json
[
  "card",
  { "attr": "layout", "when": "custom", "class": "card-default" },
  { "attr": "layout", "notWhen": "custom", "class": "card-{{value}}" }
]
```

With `layout` set to `custom`, this produces `card card-default`; with `layout` set to `standout`, it produces `card card-standout`. Existing `template` rules remain supported. Existing rules without their own `attr` continue using `classBind`, or the content binding when `classBind` is unset. Incomplete or invalid entries are excluded from previews and prevent saving. The live preview and JSX use current control values; saved static HTML includes only static class entries.

## Conditional element visibility

Select an element and set **Visibility** to **Conditional**, then choose an attribute, operator, and typed value. The element and its descendants render only when the condition matches; missing or null values do not match. Invalid rules are not applied in previews and prevent saving. The live preview, HTML preview, and generated JSX evaluate the rule. Saved static HTML retains the element because it has no runtime controls.

## Common Customization Recipes

- **Add semantic HTML tags (such as `figure`, `figcaption`, `main`, or `aside`):** append `{ "value": "figure", "label": "figure" }` objects to `tags`.
- **Adjust when the panel collapses to stacked mode:** raise or lower `layout.wideBreakpoint` (for example, `720` on smaller laptop screens or `960` to give **Generated Output Preview** more minimum width).
- **Add global autocomplete attributes:** append strings like `"data-bs-toggle"` to `commonHtmlAttrs`.
- **Add tag-specific autocomplete attributes:** add names like `"loading"` or `"decoding"` to `tagHtmlAttrs.img`, or add an entry for another tag.

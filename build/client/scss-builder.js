// src/addons/scss-builder/index.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addons, types, useStorybookApi } from "storybook/manager-api";

// src/addons/attribute-builder/builder.json
var builder_default = {
  panel: {
    title: "Attribute Builder",
    defaultDir: "src/components/example",
    defaultCategory: "General"
  },
  controlToDiviType: {
    boolean: "toggle",
    file: "upload"
  },
  sections: {
    core: {
      enabled: true,
      legend: "Core & Storybook Control"
    },
    options: {
      enabled: true,
      legend: "Options & Labels"
    },
    validation: {
      enabled: true,
      legend: "Validation"
    },
    condition: {
      enabled: true,
      legend: "Conditional (`if`)"
    },
    attrs: {
      enabled: true,
      legend: "HTML Attributes"
    },
    divi: {
      enabled: true,
      legend: "Divi Mapping"
    }
  },
  fields: {
    key: {
      label: "Attribute key",
      placeholder: "exampleKey"
    },
    label: {
      label: "Label",
      placeholder: "Display Label"
    },
    description: {
      label: "Description",
      placeholder: "Shown in Storybook Controls"
    },
    type: {
      label: "Value Type",
      default: "string",
      options: [
        { value: "string", label: "String" },
        { value: "number", label: "Number" },
        { value: "boolean", label: "Boolean" },
        { value: "array", label: "Array" },
        { value: "object", label: "Object" },
        { value: "enum", label: "Enum" }
      ]
    },
    control: {
      label: "Control",
      default: "text",
      options: [
        { value: "text", label: "Text" },
        { value: "number", label: "Number" },
        { value: "range", label: "Range" },
        { value: "boolean", label: "Boolean" },
        { value: "select", label: "Select" },
        { value: "multi-select", label: "Multi Select" },
        { value: "radio", label: "Stacked Radio Buttons" },
        { value: "inline-radio", label: "Inline Radio Buttons" },
        { value: "check", label: "Stacked Checkboxes" },
        { value: "inline-check", label: "Inline Checkboxes" },
        { value: "color", label: "Color" },
        { value: "date", label: "Date" },
        { value: "file", label: "File" },
        { value: "array", label: "Array" },
        { value: "object", label: "Object" }
      ]
    },
    attrRequired: {
      label: "required"
    },
    defaultValueText: {
      label: "Default value",
      placeholder: ""
    },
    category: {
      label: "Category",
      placeholder: "General"
    },
    priority: {
      label: "Priority",
      placeholder: "1"
    },
    optionsText: {
      label: "options (one value per line)",
      placeholder: "default\nprimary\nsecondary\ncustom"
    },
    labelsText: {
      label: 'labels (one "value: Display Label" per line)',
      placeholder: "default: Default\ncustom: Custom"
    },
    ifArg: {
      label: "Target arg",
      placeholder: "variant"
    },
    ifOperator: {
      label: "Operator",
      default: "eq",
      options: [
        { value: "eq", label: "eq" },
        { value: "neq", label: "neq" },
        { value: "truthy", label: "truthy" },
        { value: "exists", label: "exists" },
        { value: "includes", label: "includes" }
      ]
    },
    ifValueText: {
      label: "Condition value",
      placeholder: "custom"
    },
    validationType: {
      label: "validation.type",
      default: "",
      options: [
        { value: "", label: "None" },
        { value: "url", label: "url" },
        { value: "email", label: "email" },
        { value: "any", label: "any" }
      ]
    },
    validationDomain: {
      label: "validation.domain",
      placeholder: "example.gov"
    },
    allowRelative: {
      label: "allowRelative"
    },
    required: {
      label: "required"
    },
    itemField: {
      label: "validation.itemField (array value type only)",
      placeholder: "href"
    },
    diviType: {
      label: "divi.type (control type override)",
      default: "",
      options: [
        { value: "", label: "Auto-infer" },
        { value: "richtext", label: "richtext" },
        { value: "toggle", label: "toggle" },
        { value: "upload", label: "upload" }
      ]
    },
    diviGroup: {
      label: "divi.group (optional override)",
      placeholder: "mainStyle"
    },
    diviD4Name: {
      label: "divi.d4 snake_case shortcode attr",
      placeholder: "example_variant"
    },
    diviD4Expand: {
      label: "divi.d4.expand (valueExpansionFunctionMap)",
      placeholder: "convertFontIcon"
    },
    attrsClassnamesText: {
      label: "attrs.classnames",
      placeholder: "example-class"
    },
    attrsId: {
      label: "attrs.id",
      placeholder: "example-id"
    },
    attrsStyleText: {
      label: "attrs.style (JSON object)",
      placeholder: '{"display": "block"}'
    }
  }
};

// src/addons/attribute-builder/formModel.js
function slugSegment(value = "") {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function guessDirFromTitle(title = "") {
  const options = globalThis.__CAWEB_STORYBOOK_OPTIONS__;
  const roots = options?.roots ?? ["src/components", "src/semantics"];
  const parts = title.split("/").map(slugSegment).filter(Boolean);
  if (parts[0] === "components" && parts[1]) {
    return `${roots[0]}/${parts[1]}`;
  }
  if (parts[0] === "semantics" && parts.length >= 2) {
    return `${roots[1] ?? roots[0]}/${parts.slice(1).join("/")}`;
  }
  return options?.defaultDirs?.attributes ?? builder_default.panel?.defaultDir ?? `${roots[0]}/example`;
}

// src/addons/shared/events.js
var SCSS_PREVIEW_EVENT = "caweb/scss-builder/preview";
var SCSS_PREVIEW_CLEAR_EVENT = "caweb/scss-builder/preview-clear";
var SCSS_PREVIEW_READY_EVENT = "caweb/scss-builder/preview-ready";

// src/addons/scss-builder/model.js
import scss from "postcss-scss";
import selectorParser from "postcss-selector-parser";
function nestedSelectors(selector) {
  if (selector.includes("#{") || selector.includes("$") || selector.includes("/*")) return [selector];
  const parsed = selectorParser().astSync(selector);
  let hasParent = false;
  parsed.walkNesting(() => {
    hasParent = true;
  });
  if (parsed.nodes.length !== 1 || hasParent) return [selector];
  const nodes = parsed.nodes[0].nodes;
  if (nodes.at(-1)?.type === "combinator" || nodes.some((node, index) => node.type === "combinator" && nodes[index - 1]?.type === "combinator")) {
    throw new Error("A selector must not contain consecutive or trailing combinators.");
  }
  const selectors = [];
  let compound = [];
  let combinator = "";
  const appendCompound = () => {
    if (!compound.length) return;
    const pseudo = compound.findIndex((node) => node.type === "pseudo");
    const base = pseudo > 0 ? compound.slice(0, pseudo) : compound;
    selectors.push(`${combinator ? `${combinator} ` : ""}${base.map((node) => node.toString()).join("").trim()}`);
    if (pseudo > 0) selectors.push(`&${compound.slice(pseudo).map((node) => node.toString()).join("").trim()}`);
    compound = [];
  };
  for (const node of nodes) {
    if (node.type === "combinator") {
      appendCompound();
      combinator = node.value.trim();
    } else {
      compound.push(node);
    }
  }
  appendCompound();
  return selectors;
}
function formatNestedRule(container, indent) {
  container.raws.between = " ";
  container.raws.after = `
${indent}`;
  container.raws.semicolon = true;
  for (const node of container.nodes) {
    node.raws.before = `
${indent}  `;
    if (node.type === "decl") node.raws.between = ": ";
    if (node.nodes) formatNestedRule(node, `${indent}  `);
  }
}
function nestRule(rule) {
  const rawSelector = rule.raws.selector;
  if (rawSelector?.value === rule.selector && rawSelector.raw.includes("/*")) return;
  const selectors = nestedSelectors(rule.selector);
  if (selectors.length < 2) return;
  const before = rule.raws.before || "";
  rule.selector = selectors.at(-1);
  let outer = rule;
  for (const selector of selectors.slice(0, -1).reverse()) {
    const wrapper = rule.clone({ selector, nodes: [] });
    outer.replaceWith(wrapper);
    wrapper.append(outer);
    outer = wrapper;
  }
  outer.raws.before = before;
  const indent = before.match(/(?:^|\n)([ \t]*)$/)?.[1] || "";
  formatNestedRule(outer, indent);
}
function preserveFinalSemicolon(container, source) {
  const last = container.nodes.at(-1);
  if (last?.type === "decl" && last.source?.end) {
    container.raws.semicolon = source[last.source.end.offset - 1] === ";";
  }
}
function parseStyles(source) {
  const root = scss.parse(source);
  const rules = [];
  root.walkRules((rule) => {
    const parents = [];
    for (let node = rule.parent; node && node.type !== "root"; node = node.parent) {
      parents.unshift(node.type === "rule" ? node.selector : `@${node.name} ${node.params}`.trim());
    }
    rules.push({
      offset: rule.source.start.offset,
      selector: rule.selector,
      context: parents.join(" > "),
      block: rule.toString(scss),
      declarations: rule.nodes.filter((node) => node.type === "decl" && !node.prop.startsWith("$")).map((node) => ({ offset: node.source.start.offset, property: node.prop, value: node.value, important: node.important }))
    });
  });
  return rules;
}
function updateRule(source, offset, selector, declarations, sectionName) {
  const root = scss.parse(source);
  let selected;
  root.walkRules((rule) => {
    if (rule.source.start.offset === offset) selected = rule;
  });
  if (!selected) throw new Error("The selected rule no longer exists. Select it again.");
  if (!selector.trim()) throw new Error("A selector is required.");
  if (declarations.some(({ property, value }) => !property.trim() || !value.trim())) {
    throw new Error("Each declaration needs a property and a value.");
  }
  selected.selector = selector;
  const existing = selected.nodes.filter((node) => node.type === "decl" && !node.prop.startsWith("$"));
  existing.forEach((node) => {
    const next = declarations.find((declaration) => declaration.offset === node.source.start.offset);
    if (!next) node.remove();
    else {
      node.prop = next.property;
      node.value = next.value;
      node.important = next.important;
    }
  });
  for (const declaration of declarations.filter((item) => item.offset === void 0)) {
    selected.append({ prop: declaration.property, value: declaration.value, important: declaration.important });
  }
  preserveFinalSemicolon(selected, source);
  if (selected.nodes.at(-1)?.type === "decl" && !selected.nodes.at(-1).source) {
    selected.raws.semicolon = true;
  }
  let section = selected;
  while (section.parent && section.parent.type !== "root") section = section.parent;
  const description = section.type === "rule" ? section.selector : `${section.name} ${section.params}`;
  nestRule(selected);
  while (section.parent && section.parent.type !== "root") section = section.parent;
  const result = root.toString(scss);
  scss.parse(result);
  return markEditedSection(source, result, section, sectionName, description);
}
function markEditedSection(source, result, section, sectionName, description) {
  if (result === source) return source;
  const start = section.source.start.offset;
  const end = section.source.end.offset;
  const markers = [...source.matchAll(/^[ \t]*\/\/ scss-docs-(start|end) ([^\r\n]+)[ \t]*$/gm)];
  const open = [];
  for (const marker of markers) {
    if (marker.index >= start) break;
    if (marker[1] === "start") open.push(marker[2].trim());
    else if (open.at(-1) === marker[2].trim()) open.pop();
  }
  const enclosed = open.some((name) => markers.some((marker) => marker.index >= end && marker[1] === "end" && marker[2].trim() === name));
  if (!enclosed) {
    const updated = scss.parse(result);
    const matching = updated.nodes.find((node) => node.source.start.offset === start);
    if (!matching) throw new Error("Unable to mark the edited SCSS section.");
    const after = matching.source.end.offset;
    const markerDescription = description ?? (matching.type === "rule" ? matching.selector : `${matching.name} ${matching.params}`);
    const name = nextSectionName(result, sectionName, markerDescription);
    return `${result.slice(0, start)}// scss-docs-start ${name}
${result.slice(start, after)}
// scss-docs-end ${name}${result.slice(after)}`;
  }
  return result;
}
function removeRule(source, offset, sectionName) {
  const root = scss.parse(source);
  let selected;
  root.walkRules((rule) => {
    if (rule.source.start.offset === offset) selected = rule;
  });
  if (!selected) throw new Error("The selected rule no longer exists. Select it again.");
  const parent = selected.parent;
  let section = parent;
  while (section.parent && section.parent.type !== "root") section = section.parent;
  selected.remove();
  preserveFinalSemicolon(parent, source);
  const result = root.toString(scss);
  return section.type === "root" ? result : markEditedSection(source, result, section, sectionName);
}
function nextSectionName(source, sectionName, description) {
  if (typeof sectionName !== "string" || !sectionName.trim() || /[\r\n]/.test(sectionName)) {
    throw new Error("A valid SCSS documentation section name is required.");
  }
  const prefix = sectionName.trim();
  let slug = description.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const parts = slug.split("-");
  for (let length = parts.length; length > 0; length -= 1) {
    const component = parts.slice(0, length).join("-");
    if (component && (prefix === component || prefix.endsWith(`-${component}`))) {
      slug = slug.replace(new RegExp(`(^|-)${component}(?=-|$)`, "g"), "$1").replace(/-+/g, "-").replace(/^-|-$/g, "");
      break;
    }
  }
  const base = `${prefix}-${slug || "root"}`;
  const names = new Set([...source.matchAll(/^[ \t]*\/\/ scss-docs-(?:start|end) ([^\r\n]+)[ \t]*$/gm)].map((match) => match[1].trim()));
  let index = 1;
  let name = base;
  while (names.has(name)) name = `${base}-${++index}`;
  return name;
}
function addRule(source, selector, declarations, sectionName) {
  if (!selector.trim()) throw new Error("A selector is required.");
  if (declarations.some(({ property, value }) => !property.trim() || !value.trim())) {
    throw new Error("Each declaration needs a property and a value.");
  }
  const name = nextSectionName(source, sectionName, selector);
  const body = declarations.map(({ property, value, important }) => `  ${property}: ${value}${important ? " !important" : ""};`).join("\n");
  const addition = `// scss-docs-start ${name}
${selector} {
${body}${body ? "\n" : ""}}
// scss-docs-end ${name}
`;
  const added = scss.parse(addition);
  nestRule(added.nodes.find((node) => node.type === "rule"));
  const result = `${source}${source && !source.endsWith("\n") ? "\n" : ""}${source ? "\n" : ""}${added.toString(scss)}`;
  scss.parse(result);
  return result;
}
function addNestedRule(source, offset, selector, declarations, sectionName) {
  const root = scss.parse(source);
  let selected;
  root.walkRules((rule) => {
    if (rule.source.start.offset === offset) selected = rule;
  });
  if (!selected) throw new Error("The selected rule no longer exists. Select it again.");
  const addition = scss.parse(addRule("", selector, declarations, sectionName));
  const nodes = addition.nodes.filter((node) => node.type !== "comment");
  if (nodes.length !== 1 || nodes[0].type !== "rule") {
    throw new Error("Enter a single nested rule selector and valid declarations.");
  }
  const child = nodes[0];
  let depth = 0;
  for (let node = selected.parent; node && node.type !== "root"; node = node.parent) depth += 1;
  const indent = "  ".repeat(depth);
  child.raws.before = `
${indent}  `;
  formatNestedRule(child, `${indent}  `);
  selected.append(child);
  selected.raws.after = `
${indent}`;
  let section = selected;
  while (section.parent && section.parent.type !== "root") section = section.parent;
  const result = root.toString(scss);
  scss.parse(result);
  return markEditedSection(source, result, section, sectionName);
}

// src/addons/scss-builder/builder.json
var builder_default2 = {
  panel: {
    title: "SCSS Builder",
    defaultDir: "src/components/panel"
  },
  layout: {
    wideBreakpoint: 820,
    editorWidth: 300
  },
  previewDelayMs: 500
};

// src/addons/shared/styles.js
var formStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
  gap: 10,
  padding: 12,
  alignItems: "start",
  alignContent: "start",
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "100%",
  height: "100%",
  maxHeight: "100%",
  overflowY: "auto",
  overflowX: "hidden"
};
var fieldsetStyle = {
  display: "grid",
  gap: 8,
  margin: 0,
  padding: 10,
  minWidth: 0,
  width: "100%",
  boxSizing: "border-box",
  border: "1px solid #d9dee3",
  borderRadius: 6
};
var legendStyle = {
  padding: "0 4px",
  fontSize: 12,
  fontWeight: 700
};
var fieldStyle = {
  display: "grid",
  gap: 4,
  minWidth: 0,
  fontSize: 12
};
var inputStyle = {
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  padding: "4px 6px",
  fontSize: 12
};
var panelsRowStyle = (isWide) => ({
  gridColumn: "1 / -1",
  display: "flex",
  flexDirection: isWide ? "row" : "column",
  flexWrap: "nowrap",
  alignItems: isWide ? "stretch" : "start",
  gap: 10,
  width: "100%",
  minWidth: 0
});
var sidePaneStyle = (isWide, width) => ({
  ...fieldsetStyle,
  flex: isWide ? `0 0 ${width}px` : "none",
  width: isWide ? width : "100%"
});
var previewPaneStyle = (isWide) => ({
  ...fieldsetStyle,
  flex: isWide ? "1 1 0%" : "none",
  width: isWide ? "auto" : "100%",
  minWidth: 0,
  display: "flex",
  flexDirection: "column"
});
var previewTabsStyle = {
  display: "flex",
  gap: 6
};
var previewTabButtonStyle = (isActive) => ({
  fontWeight: isActive ? 700 : 400
});
var previewPreStyle = {
  margin: 0,
  padding: 8,
  flex: "1 1 auto",
  minHeight: 160,
  background: "#f6f8fa",
  border: "1px solid #d9dee3",
  borderRadius: 4,
  fontSize: 11,
  overflow: "auto"
};

// src/addons/scss-builder/styles.js
var toolbarStyle = {
  display: "flex",
  gap: 8,
  alignItems: "center",
  flexWrap: "wrap",
  gridColumn: "1 / -1"
};
var textareaStyle = {
  ...previewPreStyle,
  width: "100%",
  boxSizing: "border-box",
  fontFamily: "monospace",
  resize: "none"
};
var rowStyle = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 6
};
var declarationActionsStyle = {
  display: "flex",
  gap: 6,
  alignItems: "center",
  justifyContent: "space-between"
};

// src/addons/scss-builder/index.jsx
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var ADDON_ID = "caweb/scss-builder";
var owners = /* @__PURE__ */ new Map();
var nextOwner = 0;
async function request(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body;
}
function ScssBuilderPanel() {
  const api = useStorybookApi();
  const story = api.getCurrentStoryData();
  const storyId = story?.id || "";
  const storyTitle = story?.title || "";
  const formRef = useRef(null);
  const owner = useRef(null);
  if (!owner.current) owner.current = `scss-builder-${++nextOwner}`;
  const loadSequence = useRef(0);
  const [isWide, setIsWide] = useState(true);
  const [componentDir, setComponentDir] = useState(globalThis.__CAWEB_STORYBOOK_OPTIONS__?.defaultDirs?.scss ?? builder_default2.panel.defaultDir);
  const [loadedDir, setLoadedDir] = useState("");
  const [source, setSource] = useState("");
  const [saved, setSaved] = useState("");
  const [revision, setRevision] = useState("");
  const [status, setStatus] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [live, setLive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [selector, setSelector] = useState("");
  const [declarations, setDeclarations] = useState([]);
  const [editing, setEditing] = useState(false);
  const dirty = Boolean(loadedDir) && source !== saved;
  const sectionName = loadedDir ? `caweb-${loadedDir.split("/").filter(Boolean).pop()}` : "";
  const parsed = useMemo(() => {
    try {
      return { rules: parseStyles(source), error: "" };
    } catch (err) {
      return { rules: [], error: err.message };
    }
  }, [source]);
  const selectedRule = parsed.rules[selected];
  useEffect(() => {
    const el = formRef.current;
    if (!el || typeof ResizeObserver === "undefined") return void 0;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width ?? 0;
      setIsWide(width >= builder_default2.layout.wideBreakpoint);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const load = useCallback(async (dir) => {
    const sequence = ++loadSequence.current;
    setBusy(true);
    setStatus(`Loading ${dir}...`);
    try {
      const data = await request(`/__caweb/scss?componentDir=${encodeURIComponent(dir.trim())}`);
      if (sequence !== loadSequence.current) return;
      setLoadedDir(dir.trim());
      setSource(data.source);
      setSaved(data.source);
      setRevision(data.revision);
      setSelected(-1);
      setStatus(`Loaded ${dir.trim()}/styles.scss.`);
    } catch (err) {
      if (sequence === loadSequence.current) setStatus(`Load failed: ${err.message}`);
    } finally {
      if (sequence === loadSequence.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    if (!storyTitle) return void 0;
    const dir = guessDirFromTitle(storyTitle);
    setComponentDir(dir);
    setLoadedDir("");
    load(dir);
    return () => {
      loadSequence.current += 1;
    };
  }, [storyId, storyTitle, load]);
  useEffect(() => {
    const rule = parsed.rules[selected];
    if (rule && editing) {
      setSelector(rule.selector);
      setDeclarations(rule.declarations.map((declaration) => ({ ...declaration })));
    } else {
      if (!rule) {
        setSelected(-1);
        setEditing(false);
      }
      setSelector("");
      setDeclarations([]);
    }
  }, [parsed, selected, editing]);
  useEffect(() => {
    if (!storyId) return void 0;
    const channel = addons.getChannel();
    const ownerId = owner.current;
    let active = true;
    let preview = null;
    const clear = () => {
      if (owners.get(storyId) === ownerId) owners.delete(storyId);
      channel.emit(SCSS_PREVIEW_CLEAR_EVENT, { storyId, ownerId });
    };
    const onClear = (payload) => {
      if (payload?.storyId === storyId && payload.error) setPreviewError(payload.error);
    };
    const onReady = (payload) => {
      if (payload?.storyId === storyId && preview && owners.get(storyId) === ownerId) {
        channel.emit(SCSS_PREVIEW_EVENT, { storyId, ownerId, ...preview });
      }
    };
    channel.on(SCSS_PREVIEW_READY_EVENT, onReady);
    channel.on(SCSS_PREVIEW_CLEAR_EVENT, onClear);
    if (!dirty || !live || parsed.error) {
      clear();
      if (parsed.error && dirty) setPreviewError(parsed.error);
      else setPreviewError("");
      return () => {
        channel.off(SCSS_PREVIEW_READY_EVENT, onReady);
        channel.off(SCSS_PREVIEW_CLEAR_EVENT, onClear);
      };
    }
    owners.set(storyId, ownerId);
    setPreviewError("");
    const timer = setTimeout(async () => {
      try {
        const result = await request("/__caweb/scss/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ componentDir: loadedDir, source })
        });
        if (!active || owners.get(storyId) !== ownerId) return;
        preview = { css: result.css, stylesheet: result.stylesheet };
        channel.emit(SCSS_PREVIEW_EVENT, { storyId, ownerId, ...preview });
      } catch (err) {
        if (!active) return;
        clear();
        setPreviewError(err.message);
      }
    }, builder_default2.previewDelayMs);
    return () => {
      active = false;
      clearTimeout(timer);
      channel.off(SCSS_PREVIEW_READY_EVENT, onReady);
      channel.off(SCSS_PREVIEW_CLEAR_EVENT, onClear);
    };
  }, [storyId, dirty, live, source, loadedDir, parsed.error]);
  useEffect(() => () => {
    const ownerId = owner.current;
    if (owners.get(storyId) === ownerId) owners.delete(storyId);
    addons.getChannel().emit(SCSS_PREVIEW_CLEAR_EVENT, { storyId, ownerId });
  }, [storyId]);
  const selectRule = (index) => {
    setSelected(index);
    setEditing(false);
    setSelector("");
    setDeclarations([]);
  };
  const applyRule = () => {
    try {
      const next = selected < 0 ? addRule(source, selector, declarations, sectionName) : editing ? updateRule(source, parsed.rules[selected].offset, selector, declarations, sectionName) : addNestedRule(source, parsed.rules[selected].offset, selector, declarations, sectionName);
      setSource(next);
      if (selected < 0) setSelected(parseStyles(next).length - 1);
      else if (editing) setSelected(selected + parseStyles(next).length - parsed.rules.length);
      setStatus(selected >= 0 && !editing ? "Nested rule added to the SCSS draft." : "Rule updated in the SCSS draft.");
    } catch (err) {
      setStatus(`Could not update rule: ${err.message}`);
    }
  };
  const save = async () => {
    const draft = source;
    const sequence = loadSequence.current;
    setBusy(true);
    try {
      const data = await request("/__caweb/scss", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ componentDir: loadedDir, source: draft, revision })
      });
      if (sequence !== loadSequence.current) return;
      setSaved(draft);
      setRevision(data.revision);
      setStatus(`Saved ${loadedDir}/styles.scss.`);
    } catch (err) {
      if (sequence === loadSequence.current) setStatus(`Save failed: ${err.message}`);
    } finally {
      if (sequence === loadSequence.current) setBusy(false);
    }
  };
  return /* @__PURE__ */ jsxs("div", { ref: formRef, style: formStyle, children: [
    /* @__PURE__ */ jsxs("div", { style: toolbarStyle, children: [
      /* @__PURE__ */ jsxs("label", { style: { ...fieldStyle, flex: "1 1 260px" }, children: [
        "Component directory",
        /* @__PURE__ */ jsx("input", { style: inputStyle, value: componentDir, onChange: (event) => setComponentDir(event.target.value) })
      ] }),
      /* @__PURE__ */ jsx("button", { type: "button", disabled: busy, onClick: () => {
        if (!dirty || window.confirm("Discard unsaved SCSS changes?")) load(componentDir);
      }, children: "Load" }),
      /* @__PURE__ */ jsx("button", { type: "button", disabled: busy || !dirty || Boolean(parsed.error) || componentDir.trim() !== loadedDir, onClick: save, children: "Save" }),
      /* @__PURE__ */ jsx("button", { type: "button", disabled: busy || !dirty, onClick: () => {
        if (window.confirm("Discard unsaved SCSS changes?")) {
          setSource(saved);
          setStatus("Discarded unsaved changes.");
        }
      }, children: "Discard" }),
      /* @__PURE__ */ jsxs("label", { children: [
        /* @__PURE__ */ jsx("input", { type: "checkbox", checked: live, onChange: (event) => setLive(event.target.checked) }),
        " Live preview"
      ] }),
      /* @__PURE__ */ jsxs("span", { role: "status", children: [
        status,
        dirty ? " Unsaved changes." : ""
      ] }),
      loadedDir && /* @__PURE__ */ jsxs("small", { children: [
        "Editing: ",
        loadedDir,
        "/styles.scss"
      ] })
    ] }),
    previewError && /* @__PURE__ */ jsxs("div", { role: "alert", style: { ...toolbarStyle, color: "#b3261e" }, children: [
      "Preview error: ",
      previewError
    ] }),
    /* @__PURE__ */ jsxs("div", { style: panelsRowStyle(isWide), children: [
      /* @__PURE__ */ jsxs("fieldset", { style: sidePaneStyle(isWide, builder_default2.layout.editorWidth), disabled: !loadedDir || busy, children: [
        /* @__PURE__ */ jsx("legend", { style: legendStyle, children: "Selectors and declarations" }),
        parsed.error ? /* @__PURE__ */ jsxs("div", { role: "alert", children: [
          "SCSS syntax error: ",
          parsed.error
        ] }) : /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsxs("label", { style: fieldStyle, children: [
            "Rule",
            /* @__PURE__ */ jsxs("select", { style: inputStyle, value: selected, onChange: (event) => selectRule(Number(event.target.value)), children: [
              /* @__PURE__ */ jsx("option", { value: -1, children: "New rule" }),
              parsed.rules.map((rule, index) => /* @__PURE__ */ jsxs("option", { value: index, children: [
                rule.context ? `${rule.context} > ` : "",
                rule.selector
              ] }, rule.offset))
            ] })
          ] }),
          selectedRule && /* @__PURE__ */ jsxs(Fragment, { children: [
            /* @__PURE__ */ jsxs("label", { style: fieldStyle, children: [
              "Selected rule SCSS",
              /* @__PURE__ */ jsx(
                "textarea",
                {
                  "aria-label": "Selected rule SCSS",
                  readOnly: true,
                  spellCheck: false,
                  wrap: "off",
                  rows: 6,
                  style: textareaStyle,
                  value: selectedRule.block
                }
              )
            ] }),
            /* @__PURE__ */ jsx("button", { type: "button", onClick: () => setEditing(!editing), children: editing ? "Back to adding nested rules" : "Edit selected rule" })
          ] }),
          /* @__PURE__ */ jsxs("label", { style: fieldStyle, children: [
            selectedRule && !editing ? "Nested selector" : "Selector",
            /* @__PURE__ */ jsx("input", { style: inputStyle, value: selector, onChange: (event) => setSelector(event.target.value) })
          ] }),
          selectedRule && !editing && /* @__PURE__ */ jsx("small", { children: "Relative to the selected rule, for example .title, &:hover, or > .icon." }),
          declarations.map((declaration, index) => /* @__PURE__ */ jsxs("div", { style: rowStyle, children: [
            /* @__PURE__ */ jsxs("label", { style: fieldStyle, children: [
              "Property",
              /* @__PURE__ */ jsx("input", { style: inputStyle, value: declaration.property, onChange: (event) => setDeclarations((current) => current.map((item, i) => i === index ? { ...item, property: event.target.value } : item)) })
            ] }),
            /* @__PURE__ */ jsxs("label", { style: fieldStyle, children: [
              "Value",
              /* @__PURE__ */ jsx("input", { style: inputStyle, value: declaration.value, onChange: (event) => setDeclarations((current) => current.map((item, i) => i === index ? { ...item, value: event.target.value } : item)) })
            ] }),
            /* @__PURE__ */ jsxs("div", { style: declarationActionsStyle, children: [
              /* @__PURE__ */ jsxs("label", { children: [
                /* @__PURE__ */ jsx("input", { type: "checkbox", checked: Boolean(declaration.important), onChange: (event) => setDeclarations((current) => current.map((item, i) => i === index ? { ...item, important: event.target.checked } : item)) }),
                " !important"
              ] }),
              /* @__PURE__ */ jsx("button", { type: "button", "aria-label": `Remove declaration ${index + 1}`, onClick: () => setDeclarations((current) => current.filter((_, i) => i !== index)), children: "\xD7" })
            ] })
          ] }, index)),
          /* @__PURE__ */ jsxs("div", { style: toolbarStyle, children: [
            /* @__PURE__ */ jsx("button", { type: "button", onClick: () => setDeclarations((current) => [...current, { property: "", value: "", important: false }]), children: "+ Declaration" }),
            /* @__PURE__ */ jsx("button", { type: "button", disabled: !selector.trim(), onClick: applyRule, children: selected < 0 ? "Add rule" : editing ? "Apply rule" : "Add nested rule" }),
            selected >= 0 && /* @__PURE__ */ jsx("button", { type: "button", onClick: () => {
              if (window.confirm("Remove this rule and its nested content?")) {
                try {
                  setSource(removeRule(source, parsed.rules[selected].offset, sectionName));
                  setSelected(-1);
                  setStatus("Rule removed from the SCSS draft.");
                } catch (err) {
                  setStatus(`Could not remove rule: ${err.message}`);
                }
              }
            }, children: "Remove rule" })
          ] }),
          /* @__PURE__ */ jsx("small", { children: "Changes to these fields are applied to the SCSS draft with the button above." })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("fieldset", { style: previewPaneStyle(isWide), disabled: !loadedDir || busy, children: [
        /* @__PURE__ */ jsx("legend", { style: legendStyle, children: "Generated Output Preview" }),
        /* @__PURE__ */ jsx("div", { style: previewTabsStyle, children: /* @__PURE__ */ jsx("span", { style: previewTabButtonStyle(true), children: "styles.scss" }) }),
        /* @__PURE__ */ jsx("textarea", { "aria-label": "SCSS source", spellCheck: false, wrap: "off", style: textareaStyle, value: source, onChange: (event) => setSource(event.target.value) }),
        /* @__PURE__ */ jsx("small", { children: "Keep imports and wrap added or edited sections in scss-docs markers." })
      ] })
    ] })
  ] });
}
addons.register(ADDON_ID, () => {
  addons.add(`${ADDON_ID}/panel`, {
    type: types.PANEL,
    title: builder_default2.panel.title,
    render: ({ active }) => /* @__PURE__ */ jsx("div", { hidden: !active, style: { height: "100%" }, children: /* @__PURE__ */ jsx(ScssBuilderPanel, {}) })
  });
});

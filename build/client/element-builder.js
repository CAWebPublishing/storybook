// src/addons/element-builder/index.jsx
import React3, { useCallback, useEffect as useEffect2, useMemo, useRef, useState as useState2 } from "react";
import { addons, types, useArgs, useStorybookApi } from "storybook/manager-api";
import { STORY_ARGS_UPDATED, STORY_PREPARED } from "storybook/internal/core-events";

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

// src/addons/element-builder/builder.json
var builder_default2 = {
  panel: {
    title: "Element Builder",
    defaultDir: "src/components/panel"
  },
  layout: {
    wideBreakpoint: 820,
    treeWidth: 240,
    selectedWidth: 280
  },
  attrsClassnames: {
    docsLabel: "Conditional rules docs",
    docsUrl: "https://github.com/CAWebPublishing/design-system/blob/main/.storybook/addons/element-builder/README.md#conditional-classnames"
  },
  commonHtmlAttrs: [
    "role",
    "aria-label",
    "aria-labelledby",
    "aria-describedby",
    "aria-expanded",
    "aria-controls",
    "aria-hidden",
    "tabindex",
    "title"
  ],
  tagHtmlAttrs: {
    a: ["href", "target", "rel", "download", "hreflang", "type", "referrerpolicy"],
    button: ["type", "disabled", "name", "value", "form", "formaction", "formenctype", "formmethod", "formnovalidate", "formtarget"],
    img: ["src", "alt", "width", "height", "srcset", "sizes", "loading", "decoding", "fetchpriority", "crossorigin", "referrerpolicy", "usemap", "ismap"],
    ol: ["start", "reversed", "type"],
    li: ["value"]
  },
  tags: [
    { value: "div", label: "div" },
    { value: "section", label: "section" },
    { value: "article", label: "article" },
    { value: "header", label: "header" },
    { value: "footer", label: "footer" },
    { value: "nav", label: "nav" },
    { value: "h1", label: "h1" },
    { value: "h2", label: "h2" },
    { value: "h3", label: "h3" },
    { value: "h4", label: "h4" },
    { value: "p", label: "p" },
    { value: "span", label: "span" },
    { value: "a", label: "a" },
    { value: "button", label: "button" },
    { value: "ul", label: "ul" },
    { value: "ol", label: "ol" },
    { value: "li", label: "li" },
    { value: "img", label: "img" }
  ]
};

// src/addons/shared/ClassnamesEditor.jsx
import React2 from "react";

// src/utils/interpolation.js
var INTERPOLATION_RE = /\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}/g;
function interpolateWithArgs(rawVal, args = {}) {
  const str = String(rawVal ?? "");
  return str.replace(
    INTERPOLATION_RE,
    (_, key) => args && args[key] !== void 0 && args[key] !== null ? String(args[key]) : ""
  );
}
function interpolatedTextExpression(text) {
  if (!text.match(INTERPOLATION_RE)) return null;
  const escaped = text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(INTERPOLATION_RE, (_, key) => `\${values.${key} ?? ''}`);
  return `\`${escaped}\``;
}

// src/utils/classnameRules.js
var RULE_KEYS = /* @__PURE__ */ new Set(["attr", "when", "notWhen", "class", "template"]);
var VISIBILITY_KEYS = /* @__PURE__ */ new Set(["attr", "when", "notWhen"]);
var has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
function validateConditions(rule, label) {
  if (!has(rule, "when") && !has(rule, "notWhen")) {
    return `${label} requires when or notWhen.`;
  }
  for (const key of ["when", "notWhen"]) {
    if (has(rule, key) && !["string", "number", "boolean"].includes(typeof rule[key])) {
      return `${label}.${key} must be a string, number, or boolean.`;
    }
    if (typeof rule[key] === "number" && !Number.isFinite(rule[key])) {
      return `${label}.${key} must be a finite number.`;
    }
  }
  return null;
}
function validateVisibilityRule(rule, attributeKeys2) {
  if (rule === void 0) return null;
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
    return "visibility must be a rule object.";
  }
  if (Object.keys(rule).some((key) => !VISIBILITY_KEYS.has(key))) {
    return "visibility contains an unsupported rule property.";
  }
  if (typeof rule.attr !== "string" || !rule.attr.trim()) {
    return "visibility.attr must identify the controlling attribute.";
  }
  if (attributeKeys2 && !attributeKeys2.includes(rule.attr)) {
    return `Unknown visibility attribute "${rule.attr}".`;
  }
  return validateConditions(rule, "visibility");
}
function matchesCondition(rule, values = {}, attributeKey = null) {
  const value = values[rule.attr ?? attributeKey];
  return value !== void 0 && value !== null && (!has(rule, "when") || value === rule.when) && (!has(rule, "notWhen") || value !== rule.notWhen);
}
function conditionExpression(rule, attributeKey = null) {
  const value = `values[${JSON.stringify(rule.attr ?? attributeKey)}]`;
  const conditions = [`${value} != null`];
  if (has(rule, "when")) conditions.push(`${value} === ${JSON.stringify(rule.when)}`);
  if (has(rule, "notWhen")) conditions.push(`${value} !== ${JSON.stringify(rule.notWhen)}`);
  return conditions.join(" && ");
}
function validateClassnames(classnames, { root = false, allowAttr = false } = {}) {
  if (typeof classnames === "string") {
    return classnames.trim() ? null : "classnames must not be empty.";
  }
  if (!Array.isArray(classnames)) {
    return "classnames must be a string or an array.";
  }
  for (const [index, rule] of classnames.entries()) {
    if (typeof rule === "string" && rule.trim()) continue;
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
      return `classnames[${index}] must be a non-empty string or a rule object.`;
    }
    if (Object.keys(rule).some((key) => !RULE_KEYS.has(key))) {
      return `classnames[${index}] contains an unsupported rule property.`;
    }
    if (root && (typeof rule.attr !== "string" || !rule.attr.trim())) {
      return `classnames[${index}].attr must identify the controlling attribute.`;
    }
    if (!root && !allowAttr && has(rule, "attr")) {
      return `classnames[${index}].attr is only supported on root rules.`;
    }
    if (allowAttr && has(rule, "attr") && (typeof rule.attr !== "string" || !rule.attr.trim())) {
      return `classnames[${index}].attr must identify the controlling attribute.`;
    }
    const conditionError = validateConditions(rule, `classnames[${index}]`);
    if (conditionError) return conditionError;
    if (has(rule, "class") === has(rule, "template")) {
      return `classnames[${index}] requires either class or template.`;
    }
    const output = rule.class ?? rule.template;
    if (typeof output !== "string" || !output.trim()) {
      return `classnames[${index}] must have a non-empty class or template.`;
    }
  }
  return null;
}
function validateElementClassnames(classnames, classBind, bind, attributeKeys2) {
  const error = validateClassnames(classnames, { allowAttr: true });
  if (error) return error;
  const classKey = typeof classBind === "string" ? classBind.trim() : "";
  const bindKey = typeof bind === "string" ? bind.trim() : "";
  if (Array.isArray(classnames) && classnames.some((rule) => typeof rule === "object")) {
    for (const rule of classnames) {
      if (typeof rule === "string") continue;
      const key = rule.attr?.trim() || classKey || bindKey;
      if (!key) return "Conditional classnames require a class rule attribute or a content binding.";
      if (attributeKeys2 && !attributeKeys2.includes(key)) {
        return `Unknown class rule attribute "${key}".`;
      }
    }
  }
  return null;
}
function evaluateClassnames(classnames, values = {}, attributeKey = null, { interpolateStatic = false } = {}) {
  const rules = Array.isArray(classnames) ? classnames : classnames ? [classnames] : [];
  return rules.flatMap((rule) => {
    if (typeof rule === "string") {
      const value2 = interpolateStatic ? interpolateWithArgs(rule.trim(), values) : rule.trim();
      return value2 ? [value2] : [];
    }
    const value = values[rule.attr ?? attributeKey];
    if (!matchesCondition(rule, values, attributeKey)) return [];
    const output = rule.class ?? rule.template;
    return [output.replaceAll("{{value}}", String(value))];
  });
}
function collectClassnameExpressions(classnames, attributeKey = null, { interpolateStatic = false } = {}) {
  const rules = Array.isArray(classnames) ? classnames : classnames ? [classnames] : [];
  return rules.map((rule) => {
    if (typeof rule === "string") {
      const text = rule.trim();
      return interpolateStatic && interpolatedTextExpression(text) || JSON.stringify(text);
    }
    const value = `values[${JSON.stringify(rule.attr ?? attributeKey)}]`;
    const output = `${JSON.stringify(rule.class ?? rule.template)}.replaceAll('{{value}}', String(${value}))`;
    return `(${conditionExpression(rule, attributeKey)} ? ${output} : '')`;
  });
}

// src/addons/element-builder/enforcement.js
var RESERVED_HTML_ATTRS = /* @__PURE__ */ new Set([
  "class",
  "classname",
  "id",
  "style",
  "data-bind",
  "data-tag-bind"
]);
var VALID_TAG_RE = /^[a-z][a-z0-9-]*$/;
var VALID_ATTR_NAME_RE = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/;
var VOID_TAGS = /* @__PURE__ */ new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);
var CONTENT_CONTROLS = /* @__PURE__ */ new Map([
  ["text", "string"],
  ["color", "string"],
  ["select", "string"],
  ["radio", "string"],
  ["inline-radio", "string"],
  ["number", "number"],
  ["range", "number"]
]);
var NON_CONTENT_CONTROLS = /* @__PURE__ */ new Set([
  "file",
  "object",
  "boolean",
  "check",
  "inline-check",
  "multi-select"
]);
function validateHtmlAttrName(rawName) {
  const name = String(rawName || "").trim();
  if (!name) return null;
  if (!VALID_ATTR_NAME_RE.test(name)) {
    return `"${name}" is not a valid HTML attribute name.`;
  }
  if (RESERVED_HTML_ATTRS.has(name.toLowerCase())) {
    return `"${name}" is reserved; use its dedicated field above.`;
  }
  return null;
}
function isBoundTag(value) {
  if (typeof value !== "string") return false;
  const tag = value.trim().toLowerCase();
  return VALID_TAG_RE.test(tag) && !VOID_TAGS.has(tag);
}
function resolveTagName(fallbackTag, dynamicValue) {
  const fallback = String(fallbackTag || "div").trim().toLowerCase();
  return isBoundTag(dynamicValue) ? dynamicValue.trim().toLowerCase() : fallback;
}
function boundTagExpression(fallbackTag, key) {
  const value = `values[${JSON.stringify(key)}]`;
  const tag = `${value}.trim().toLowerCase()`;
  return `typeof ${value} === 'string' && /${VALID_TAG_RE.source}/.test(${tag}) && !${JSON.stringify([...VOID_TAGS])}.includes(${tag}) ? ${tag} : ${JSON.stringify(fallbackTag)}`;
}
function attributeKeys(attributes) {
  if (attributes === void 0) return void 0;
  return Array.isArray(attributes) ? attributes : Object.keys(attributes).filter((key) => key !== "attrs");
}
function getMetadataBindingKey(node) {
  const explicit = typeof node?.metadataBind === "string" ? node.metadataBind.trim() : "";
  return explicit || (typeof node?.bind === "string" ? node.bind.trim() : "");
}
function validateBindings(node, attributes, args) {
  const keys = attributeKeys(attributes);
  for (const field of ["bind", "tagBind", "classBind", "metadataBind"]) {
    const rawKey = node[field];
    if (rawKey === void 0 || rawKey === "") continue;
    if (typeof rawKey !== "string") return `${field} must be a string.`;
    const key = rawKey.trim();
    if (!key) continue;
    if (keys && !keys.includes(key)) return `Unknown ${field} attribute "${key}".`;
    if (field === "classBind" || field === "metadataBind") continue;
    if (attributes && !Array.isArray(attributes)) {
      const definition = attributes[key] || {};
      const control = typeof definition.control === "string" ? definition.control : definition.control?.type;
      const type = typeof definition.type === "string" ? definition.type : definition.type?.name;
      const valueType = type || CONTENT_CONTROLS.get(control);
      if (NON_CONTENT_CONTROLS.has(control) || !(field === "tagBind" ? valueType === "string" : ["string", "number"].includes(valueType))) {
        return field === "tagBind" ? `tagBind attribute "${key}" must produce strings containing valid non-void HTML tags.` : `bind attribute "${key}" must produce string or number content, not files, objects, arrays, or booleans.`;
      }
      const options = definition.options ?? definition.control?.options;
      if (Array.isArray(options)) {
        for (const option of options) {
          const value2 = option && typeof option === "object" ? option.value : option;
          if (field === "tagBind" ? !isBoundTag(value2) : !["string", "number"].includes(typeof value2) || typeof value2 === "number" && !Number.isFinite(value2)) {
            return `${field} attribute "${key}" has an incompatible option value.`;
          }
        }
      }
    }
    const value = args?.[key];
    if (value === void 0 || value === null || value === "") continue;
    if (field === "tagBind" ? !isBoundTag(value) : !["string", "number"].includes(typeof value) || typeof value === "number" && !Number.isFinite(value)) {
      return `${field} attribute "${key}" has an incompatible current value.`;
    }
  }
  return null;
}
function validateNode(node, nodePath = "root", attributes, args) {
  if (!node || typeof node !== "object" || Array.isArray(node)) {
    return `${nodePath} must be an object.`;
  }
  if (typeof node.tag !== "string" || !VALID_TAG_RE.test(node.tag.trim())) {
    return `${nodePath}.tag must be a lowercase HTML tag name.`;
  }
  const keys = attributeKeys(attributes);
  const visibilityError = validateVisibilityRule(node.visibility, keys);
  if (visibilityError) return `${nodePath}.${visibilityError}`;
  if (node.attrs !== void 0) {
    if (!node.attrs || typeof node.attrs !== "object" || Array.isArray(node.attrs)) {
      return `${nodePath}.attrs must be an object.`;
    }
    if (node.attrs.classnames !== void 0) {
      const error = validateElementClassnames(node.attrs.classnames, node.classBind, node.bind, keys);
      if (error) return `${nodePath}.attrs.classnames ${error}`;
    }
    if (node.attrs.id !== void 0 && typeof node.attrs.id !== "string") {
      return `${nodePath}.attrs.id must be a string.`;
    }
    if (node.attrs.style !== void 0 && (!node.attrs.style || typeof node.attrs.style !== "object" || Array.isArray(node.attrs.style))) {
      return `${nodePath}.attrs.style must be an object.`;
    }
  }
  const bindingError = validateBindings(node, attributes, args);
  if (bindingError) return `${nodePath}.${bindingError}`;
  if (node.htmlAttrs !== void 0) {
    if (!node.htmlAttrs || typeof node.htmlAttrs !== "object" || Array.isArray(node.htmlAttrs)) {
      return `${nodePath}.htmlAttrs must be an object.`;
    }
    for (const [rawName, rawVal] of Object.entries(node.htmlAttrs)) {
      if (!rawName.trim()) continue;
      const error = validateHtmlAttrName(rawName);
      if (error) return `${nodePath}.htmlAttrs ${error}`;
      if (rawVal !== null && rawVal !== void 0 && !["string", "number", "boolean"].includes(typeof rawVal)) {
        return `${nodePath}.htmlAttrs["${rawName}"] must be a string, number, or boolean.`;
      }
    }
  }
  if (node.children !== void 0) {
    if (!Array.isArray(node.children)) return `${nodePath}.children must be an array.`;
    for (const [index, child] of node.children.entries()) {
      const error = validateNode(child, `${nodePath}.children[${index}]`, attributes, args);
      if (error) return error;
    }
  }
  return null;
}
function sanitizeNodesForSave(nodes = [], attributes, args) {
  const errors = [];
  const cleaned = nodes.map((node, index) => {
    const error = validateNode(node, `elements[${index}]`, attributes, args);
    if (error) errors.push(error);
    return error ? node : normalizeHtmlAttrs(node);
  });
  return { nodes: cleaned, errors };
}
function normalizeHtmlAttrs(node) {
  return {
    ...node,
    htmlAttrs: Object.fromEntries(Object.entries(node.htmlAttrs || {}).filter(([name]) => name.trim()).map(([name, value]) => [name.trim(), value])),
    children: (node.children || []).map(normalizeHtmlAttrs)
  };
}
function previewableElements(nodes, attributes, args) {
  const keys = attributeKeys(attributes);
  return nodes.map((node) => {
    const classnames = node.attrs?.classnames;
    const { visibility, ...rest } = node;
    return {
      ...rest,
      ...validateBindings({ bind: node.bind }, attributes, args) ? { bind: "" } : {},
      ...validateBindings({ tagBind: node.tagBind }, attributes, args) ? { tagBind: "" } : {},
      ...validateBindings({ metadataBind: node.metadataBind }, attributes) ? { metadataBind: "" } : {},
      ...!validateVisibilityRule(visibility, keys) && visibility !== void 0 ? { visibility } : {},
      attrs: {
        ...node.attrs,
        classnames: Array.isArray(classnames) ? classnames.filter((rule) => !validateElementClassnames([rule], node.classBind, node.bind, keys)) : classnames
      },
      children: previewableElements(node.children || [], attributes, args)
    };
  });
}

// src/addons/element-builder/treeModel.js
var BOOLEAN_HTML_ATTRS = /* @__PURE__ */ new Set([
  "checked",
  "disabled",
  "hidden",
  "multiple",
  "muted",
  "open",
  "readonly",
  "required",
  "selected"
]);
var REACT_ATTR_MAP = {
  for: "htmlFor",
  tabindex: "tabIndex",
  readonly: "readOnly",
  maxlength: "maxLength",
  minlength: "minLength",
  colspan: "colSpan",
  rowspan: "rowSpan",
  autocomplete: "autoComplete",
  autofocus: "autoFocus",
  contenteditable: "contentEditable",
  crossorigin: "crossOrigin",
  datetime: "dateTime",
  enctype: "encType",
  formaction: "formAction",
  inputmode: "inputMode",
  novalidate: "noValidate",
  spellcheck: "spellCheck",
  srcdoc: "srcDoc",
  srcset: "srcSet",
  usemap: "useMap"
};
var SINGLE_INTERPOLATION_RE = /^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/;
function getClassRuleOperator(rule) {
  const hasWhen = Object.hasOwn(rule, "when");
  const hasNotWhen = Object.hasOwn(rule, "notWhen");
  return hasWhen && hasNotWhen ? "both" : hasWhen ? "when" : hasNotWhen ? "notWhen" : "";
}
function setClassRuleOperator(rule, operator) {
  const { when, notWhen, ...rest } = rule;
  return {
    ...rest,
    [operator]: operator === "when" ? when ?? notWhen ?? "" : notWhen ?? when ?? ""
  };
}
function makeNodeId() {
  return `el-${Math.random().toString(36).slice(2, 9)}`;
}
function createNode(tag = "div") {
  return {
    id: makeNodeId(),
    tag,
    tagBind: "",
    metadataBind: "",
    attrs: {
      classnames: [],
      id: "",
      style: {}
    },
    htmlAttrs: {},
    text: "",
    bind: "",
    children: []
  };
}
function flattenTree(nodes, depth = 0, parentId = null, out = []) {
  nodes.forEach((node, index) => {
    out.push({
      node,
      depth,
      parentId,
      index,
      siblingCount: nodes.length
    });
    if (Array.isArray(node.children) && node.children.length > 0) {
      flattenTree(node.children, depth + 1, node.id, out);
    }
  });
  return out;
}
function findNode(nodes, targetId) {
  for (const node of nodes) {
    if (node.id === targetId) return node;
    if (Array.isArray(node.children)) {
      const found = findNode(node.children, targetId);
      if (found) return found;
    }
  }
  return null;
}
function updateNode(nodes, targetId, updater) {
  return nodes.map((node) => {
    if (node.id === targetId) {
      return updater(node);
    }
    if (Array.isArray(node.children) && node.children.length > 0) {
      return {
        ...node,
        children: updateNode(node.children, targetId, updater)
      };
    }
    return node;
  });
}
function appendChildNode(nodes, parentId, child) {
  if (!parentId) {
    return [...nodes, child];
  }
  return updateNode(nodes, parentId, (node) => ({
    ...node,
    children: [...node.children || [], child]
  }));
}
function removeNode(nodes, targetId) {
  return nodes.filter((node) => node.id !== targetId).map((node) => ({
    ...node,
    children: Array.isArray(node.children) ? removeNode(node.children, targetId) : []
  }));
}
function restoreNode(nodes, deletion) {
  const { node, parentId, index, beforeId, afterId } = deletion;
  const ids = flattenTree([node]).map((row) => row.node.id);
  if (ids.some((id) => findNode(nodes, id))) {
    throw new Error("An element from the deleted subtree already exists.");
  }
  if (parentId && !findNode(nodes, parentId)) {
    throw new Error("The deleted element\u2019s parent no longer exists.");
  }
  const insert = (siblings) => {
    const next = [...siblings];
    const after = next.findIndex((sibling) => sibling.id === afterId);
    const before = next.findIndex((sibling) => sibling.id === beforeId);
    const position = after !== -1 ? after : before !== -1 ? before + 1 : Math.min(index, next.length);
    next.splice(position, 0, node);
    return next;
  };
  return parentId ? updateNode(nodes, parentId, (parent) => ({ ...parent, children: insert(parent.children || []) })) : insert(nodes);
}
function moveSibling(nodes, targetId, offset) {
  const idx = nodes.findIndex((node) => node.id === targetId);
  if (idx !== -1) {
    const nextIdx = idx + offset;
    if (nextIdx < 0 || nextIdx >= nodes.length) {
      return nodes;
    }
    const copy = [...nodes];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    return copy;
  }
  return nodes.map((node) => ({
    ...node,
    children: Array.isArray(node.children) ? moveSibling(node.children, targetId, offset) : []
  }));
}
var VOID_TAGS2 = /* @__PURE__ */ new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);
function toPascalCase(slug = "") {
  return slug.split("-").filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
}
function toReactAttrName(name) {
  const lower = name.trim().toLowerCase();
  return REACT_ATTR_MAP[lower] || name.trim();
}
function formatPreviewHtmlAttr(rawName, rawVal, args = {}) {
  const name = rawName.trim();
  const lower = name.toLowerCase();
  if (!name || validateHtmlAttrName(name)) return null;
  const interpolated = typeof rawVal === "string" ? interpolateWithArgs(rawVal, args) : rawVal;
  if (BOOLEAN_HTML_ATTRS.has(lower)) {
    const normalized = String(interpolated ?? "").trim().toLowerCase();
    if (interpolated === false || normalized === "false") return null;
    if (interpolated === true || normalized === "" || normalized === "true") {
      return name;
    }
  }
  return `${name}="${String(interpolated ?? "")}"`;
}
function formatPreviewJsxHtmlAttr(rawName, rawVal) {
  const name = rawName.trim();
  const lower = name.toLowerCase();
  if (!name || validateHtmlAttrName(name)) return null;
  const jsxName = toReactAttrName(name);
  if (BOOLEAN_HTML_ATTRS.has(lower)) {
    if (rawVal === true) return `${jsxName}={true}`;
    if (rawVal === false) return `${jsxName}={false}`;
    const trimmed = String(rawVal ?? "").trim();
    const singleMatch2 = trimmed.match(SINGLE_INTERPOLATION_RE);
    if (singleMatch2) {
      return `${jsxName}={Boolean(values.${singleMatch2[1]})}`;
    }
    if (trimmed === "" || trimmed.toLowerCase() === "true") {
      return `${jsxName}={true}`;
    }
    if (trimmed.toLowerCase() === "false") {
      return `${jsxName}={false}`;
    }
  }
  const strVal = String(rawVal ?? "");
  const singleMatch = strVal.trim().match(SINGLE_INTERPOLATION_RE);
  if (singleMatch) {
    return `${jsxName}={values.${singleMatch[1]} ?? ''}`;
  }
  if (INTERPOLATION_RE.test(strVal)) {
    INTERPOLATION_RE.lastIndex = 0;
    const escaped = strVal.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(INTERPOLATION_RE, (_, key) => `\${values.${key} ?? ''}`);
    return `${jsxName}={\`${escaped}\`}`;
  }
  return `${jsxName}=${JSON.stringify(strVal)}`;
}
function resolvePreviewText(node, args = {}) {
  const staticText = interpolateWithArgs(typeof node.text === "string" ? node.text : "", args);
  const bindKey = typeof node.bind === "string" ? node.bind.trim() : "";
  if (!bindKey || !args || typeof args !== "object") {
    return staticText;
  }
  const argVal = args[bindKey];
  const argText = typeof argVal === "string" || typeof argVal === "number" ? String(argVal) : "";
  return argText || staticText;
}
function previewHtml(nodes, args = {}, depth = 0, attributes = {}, isRoot = true) {
  const safeArgs = typeof args === "number" ? {} : args || {};
  const safeDepth = typeof args === "number" ? args : depth;
  return nodes.map((node, index) => {
    if (node.visibility && !matchesCondition(node.visibility, safeArgs)) return "";
    const indent = "  ".repeat(safeDepth);
    const tagBindKey = typeof node.tagBind === "string" ? node.tagBind.trim() : "";
    const resolvedTag = resolveTagName(
      node.tag,
      tagBindKey ? safeArgs[tagBindKey] : void 0
    );
    const attrs = node.attrs || {};
    const parts = [];
    const bindKey = typeof node.bind === "string" ? node.bind.trim() : "";
    const metadataKey = getMetadataBindingKey(node);
    const inheritedAttrs = attributes[metadataKey]?.attrs || {};
    const root = isRoot && index === 0;
    const classes = [
      ...evaluateClassnames(root ? attributes.attrs?.classnames : null, safeArgs),
      ...evaluateClassnames(attrs.classnames, safeArgs, node.classBind?.trim() || bindKey || null, { interpolateStatic: true }),
      ...evaluateClassnames(inheritedAttrs.classnames, safeArgs, metadataKey || null)
    ];
    if (root) {
      for (const [key, definition] of Object.entries(attributes)) {
        if (key !== "attrs" && key !== bindKey && key !== metadataKey) {
          classes.push(...evaluateClassnames(definition?.attrs?.classnames, safeArgs, key));
        }
      }
      if (safeArgs.className) classes.push(safeArgs.className);
    }
    if (classes.length > 0) {
      const classValue = classes.join(" ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      parts.push(`class="${classValue}"`);
    }
    const resolvedId = inheritedAttrs.id || attrs.id || "";
    if (resolvedId) {
      const escapedId = resolvedId.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      parts.push(`id="${escapedId}"`);
    }
    const mergedStyle = { ...inheritedAttrs.style || {}, ...attrs.style || {} };
    if (Object.keys(mergedStyle).length > 0) {
      const inline = Object.entries(mergedStyle).map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${v}`).join("; ");
      if (inline) parts.push(`style="${inline}"`);
    }
    if (node.htmlAttrs && typeof node.htmlAttrs === "object") {
      for (const [attrName, attrVal] of Object.entries(node.htmlAttrs)) {
        const formatted = formatPreviewHtmlAttr(attrName, attrVal, safeArgs);
        if (formatted) parts.push(formatted);
      }
    }
    const open = parts.length > 0 ? `<${resolvedTag} ${parts.join(" ")}>` : `<${resolvedTag}>`;
    if (VOID_TAGS2.has(resolvedTag)) return `${indent}${open}`;
    const resolvedText = resolvePreviewText(node, safeArgs);
    const children = Array.isArray(node.children) ? node.children : [];
    if (children.length === 0) {
      return `${indent}${open}${resolvedText}</${resolvedTag}>`;
    }
    const lines = [`${indent}${open}`];
    if (resolvedText.trim()) lines.push(`${indent}  ${resolvedText}`);
    const childHtml = previewHtml(children, safeArgs, safeDepth + 1, attributes, false);
    if (childHtml) lines.push(childHtml);
    lines.push(`${indent}</${resolvedTag}>`);
    return lines.join("\n");
  }).filter(Boolean).join("\n");
}
function previewNodeJsx(node, attributes = {}, depth = 2, isRoot = false, tagBindings = []) {
  const indent = "  ".repeat(depth);
  if (node.visibility) {
    const { visibility, ...unconditionalNode } = node;
    return `${indent}{${conditionExpression(visibility)} && (
${previewNodeJsx(unconditionalNode, attributes, depth + 1, isRoot, tagBindings)}
${indent})}`;
  }
  const fallbackTag = (node.tag || "div").trim().toLowerCase();
  const tagBindKey = typeof node.tagBind === "string" && node.tagBind.trim() ? node.tagBind.trim() : "";
  let jsxTag = fallbackTag;
  if (tagBindKey && !VOID_TAGS2.has(fallbackTag)) {
    jsxTag = `Tag${tagBindings.length}`;
    tagBindings.push(
      `const ${jsxTag} = ${boundTagExpression(fallbackTag, tagBindKey)};`
    );
  }
  const attrs = node.attrs || {};
  const bindKey = typeof node.bind === "string" && node.bind.trim() ? node.bind.trim() : "";
  const metadataKey = getMetadataBindingKey(node);
  const boundDef = metadataKey && attributes[metadataKey] ? attributes[metadataKey] : null;
  const rootAttrs = isRoot && attributes.attrs && typeof attributes.attrs === "object" ? attributes.attrs : null;
  const classExprs = [
    ...collectClassnameExpressions(rootAttrs?.classnames, null),
    ...collectClassnameExpressions(attrs.classnames, node.classBind?.trim() || bindKey || null, { interpolateStatic: true }),
    ...collectClassnameExpressions(boundDef?.attrs?.classnames, metadataKey || null)
  ];
  if (isRoot) {
    for (const [attrKey, def] of Object.entries(attributes)) {
      if (attrKey === "attrs" || attrKey === bindKey || attrKey === metadataKey) continue;
      if (def?.attrs?.classnames) {
        classExprs.push(
          ...collectClassnameExpressions(def.attrs.classnames, attrKey)
        );
      }
    }
    classExprs.push("values.className");
  }
  const jsxProps = [];
  if (classExprs.length > 0) {
    jsxProps.push(`className={[${classExprs.join(", ")}].filter(Boolean).join(' ')}`);
  }
  const resolvedId = boundDef?.attrs?.id || attrs.id || rootAttrs?.id || "";
  if (resolvedId) {
    jsxProps.push(`id={${JSON.stringify(resolvedId)}}`);
  }
  const mergedStyle = {
    ...rootAttrs?.style || {},
    ...boundDef?.attrs?.style || {},
    ...attrs.style || {}
  };
  if (Object.keys(mergedStyle).length > 0) {
    jsxProps.push(`style={${JSON.stringify(mergedStyle)}}`);
  }
  if (node.htmlAttrs && typeof node.htmlAttrs === "object") {
    for (const [attrName, attrVal] of Object.entries(node.htmlAttrs)) {
      const formatted = formatPreviewJsxHtmlAttr(attrName, attrVal);
      if (formatted) jsxProps.push(formatted);
    }
  }
  const openTag = jsxProps.length > 0 ? `<${jsxTag} ${jsxProps.join(" ")}>` : `<${jsxTag}>`;
  if (VOID_TAGS2.has(fallbackTag)) return `${indent}${openTag.slice(0, -1)} />`;
  const children = Array.isArray(node.children) ? node.children : [];
  const text = typeof node.text === "string" ? node.text : "";
  const textExpression = interpolatedTextExpression(text);
  if (children.length === 0) {
    if (bindKey) {
      const content = text ? `{values.${bindKey} || ${textExpression ?? JSON.stringify(text)}}` : `{values.${bindKey} ?? ''}`;
      return `${indent}${openTag}${content}</${jsxTag}>`;
    }
    return `${indent}${openTag}${textExpression ? `{${textExpression}}` : text}</${jsxTag}>`;
  }
  const lines = [`${indent}${openTag}`];
  if (bindKey) {
    lines.push(
      `${indent}  ${text ? `{values.${bindKey} || ${textExpression ?? JSON.stringify(text)}}` : `{values.${bindKey} ?? ''}`}`
    );
  } else if (text.trim()) {
    lines.push(`${indent}  ${textExpression ? `{${textExpression}}` : text}`);
  }
  for (const child of children) {
    lines.push(previewNodeJsx(child, attributes, depth + 1, false, tagBindings));
  }
  lines.push(`${indent}</${jsxTag}>`);
  return lines.join("\n");
}
function previewJsx(slug, nodes, attributes = {}, args = {}) {
  const componentName = toPascalCase(slug) || "Component";
  const tagBindings = [];
  const body = nodes.length === 1 && !nodes[0].visibility ? previewNodeJsx(nodes[0], attributes, 2, true, tagBindings) : [
    "    <>",
    ...nodes.map(
      (el, idx) => previewNodeJsx(el, attributes, 3, idx === 0, tagBindings)
    ),
    "    </>"
  ].join("\n");
  const tagDecls = tagBindings.length > 0 ? `${tagBindings.map((line) => `  ${line}`).join("\n")}
` : "";
  const boundKeys = new Set(
    flattenTree(nodes).flatMap((row) => {
      const htmlAttrKeys = Object.values(row.node.htmlAttrs || {}).flatMap(
        (v) => typeof v === "string" ? [...v.matchAll(INTERPOLATION_RE)].map((m) => m[1]) : []
      );
      const textKeys = typeof row.node.text === "string" ? [...row.node.text.matchAll(INTERPOLATION_RE)].map((m) => m[1]) : [];
      const classnames = row.node.attrs?.classnames;
      const classKeys = (Array.isArray(classnames) ? classnames : [classnames]).flatMap(
        (rule) => typeof rule === "string" ? [...rule.matchAll(INTERPOLATION_RE)].map((m) => m[1]) : []
      );
      return [row.node.bind?.trim(), row.node.tagBind?.trim(), row.node.visibility?.attr, ...htmlAttrKeys, ...textKeys, ...classKeys];
    }).filter(Boolean)
  );
  const liveEntries = Object.entries(args || {}).filter(
    ([k, v]) => boundKeys.has(k) && v !== void 0
  );
  const liveComment = liveEntries.length > 0 ? `  // Live Controls args: ${JSON.stringify(Object.fromEntries(liveEntries))}
` : "";
  return `import defaultAttributes from './default-attributes.json';
import './styles.scss';

export default function ${componentName}(props) {
  const values = { ...defaultAttributes, ...props };
${tagDecls}${liveComment}
  return (
${body}
  );
}
`;
}

// src/addons/shared/RuleValueInput.jsx
import React, { useEffect, useState } from "react";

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

// src/addons/shared/RuleValueInput.jsx
import { jsx, jsxs } from "react/jsx-runtime";
function NumberRuleValue({ value, onChange }) {
  const [draft, setDraft] = useState(Number.isFinite(value) ? String(value) : "");
  useEffect(() => {
    if (Number.isFinite(value) && (!draft.trim() || Number(draft) !== value)) {
      setDraft(String(value));
    }
  }, [value]);
  return /* @__PURE__ */ jsx(
    "input",
    {
      style: inputStyle,
      inputMode: "decimal",
      value: draft,
      onChange: (e) => {
        const next = e.target.value;
        setDraft(next);
        onChange(next.trim() ? Number(next) : NaN);
      }
    }
  );
}
function RuleValueInput({ value, onChange, label }) {
  const valueType = value === null ? "number" : typeof value;
  return /* @__PURE__ */ jsxs("div", { style: fieldStyle, children: [
    /* @__PURE__ */ jsxs("label", { children: [
      label,
      " value type",
      /* @__PURE__ */ jsxs(
        "select",
        {
          style: inputStyle,
          value: valueType,
          onChange: (e) => onChange(e.target.value === "number" ? 0 : e.target.value === "boolean" ? false : ""),
          children: [
            /* @__PURE__ */ jsx("option", { value: "string", children: "Text" }),
            /* @__PURE__ */ jsx("option", { value: "number", children: "Number" }),
            /* @__PURE__ */ jsx("option", { value: "boolean", children: "Boolean" })
          ]
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("label", { children: [
      label,
      " value",
      valueType === "boolean" ? /* @__PURE__ */ jsxs("select", { style: inputStyle, value: String(value), onChange: (e) => onChange(e.target.value === "true"), children: [
        /* @__PURE__ */ jsx("option", { value: "true", children: "true" }),
        /* @__PURE__ */ jsx("option", { value: "false", children: "false" })
      ] }) : valueType === "number" ? /* @__PURE__ */ jsx(NumberRuleValue, { value, onChange }) : /* @__PURE__ */ jsx("input", { style: inputStyle, value, onChange: (e) => onChange(e.target.value) })
    ] })
  ] });
}

// src/addons/shared/ClassnamesEditor.jsx
import { Fragment, jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
var itemStyle = { display: "grid", gap: 2 };
function ClassnamesEditor({
  entries,
  onChange,
  attributeKeys: attributeKeys2 = [],
  defaultAttribute = "",
  allowAttributeSelection = true,
  staticPlaceholder = "class-name or class-{{attrKey}}",
  validateEntry,
  readOnly = false
}) {
  const updateEntry = (index, update) => onChange(entries.map((entry, i) => i === index ? update(entry) : entry));
  return /* @__PURE__ */ jsxs2("fieldset", { disabled: readOnly, style: { display: "grid", gap: 6, border: 0, padding: 0, margin: 0, minWidth: 0 }, children: [
    entries.map((entry, index) => {
      const conditional = entry && typeof entry === "object" && !Array.isArray(entry);
      const error = validateEntry(entry);
      return /* @__PURE__ */ jsxs2("div", { style: itemStyle, children: [
        /* @__PURE__ */ jsxs2("div", { style: { display: "flex", gap: 4 }, children: [
          /* @__PURE__ */ jsxs2("label", { style: fieldStyle, children: [
            "Class ",
            index + 1,
            " type",
            /* @__PURE__ */ jsxs2(
              "select",
              {
                style: inputStyle,
                value: conditional ? "conditional" : "static",
                onChange: (e) => updateEntry(index, () => e.target.value === "conditional" ? { when: "", class: "" } : ""),
                children: [
                  /* @__PURE__ */ jsx2("option", { value: "static", children: "Static" }),
                  /* @__PURE__ */ jsx2("option", { value: "conditional", children: "Conditional" })
                ]
              }
            )
          ] }),
          !readOnly && /* @__PURE__ */ jsx2("button", { type: "button", "aria-label": `Remove class ${index + 1}`, onClick: () => onChange(entries.filter((_, i) => i !== index)), children: "\xD7" })
        ] }),
        conditional ? /* @__PURE__ */ jsxs2(Fragment, { children: [
          allowAttributeSelection ? /* @__PURE__ */ jsxs2("label", { style: fieldStyle, children: [
            "Attribute",
            /* @__PURE__ */ jsxs2(
              "select",
              {
                style: inputStyle,
                value: entry.attr || "",
                onChange: (e) => updateEntry(index, (rule) => {
                  const { attr, ...rest } = rule;
                  return e.target.value ? { ...rest, attr: e.target.value } : rest;
                }),
                children: [
                  /* @__PURE__ */ jsx2("option", { value: "", children: defaultAttribute ? `Use default (${defaultAttribute})` : "Select an attribute" }),
                  entry.attr && !attributeKeys2.includes(entry.attr) && /* @__PURE__ */ jsxs2("option", { value: entry.attr, children: [
                    entry.attr,
                    " (not in attributes)"
                  ] }),
                  attributeKeys2.map((key) => /* @__PURE__ */ jsx2("option", { value: key, children: key }, key))
                ]
              }
            )
          ] }) : /* @__PURE__ */ jsxs2("small", { children: [
            "Controlling attribute: ",
            defaultAttribute || "Enter an attribute key"
          ] }),
          /* @__PURE__ */ jsxs2("label", { style: fieldStyle, children: [
            "Operator",
            /* @__PURE__ */ jsxs2(
              "select",
              {
                style: inputStyle,
                value: getClassRuleOperator(entry),
                onChange: (e) => updateEntry(index, (rule) => setClassRuleOperator(rule, e.target.value)),
                children: [
                  !getClassRuleOperator(entry) && /* @__PURE__ */ jsx2("option", { value: "", disabled: true, children: "Select an operator" }),
                  /* @__PURE__ */ jsx2("option", { value: "when", children: "Equal to" }),
                  /* @__PURE__ */ jsx2("option", { value: "notWhen", children: "Not equal to" }),
                  getClassRuleOperator(entry) === "both" && /* @__PURE__ */ jsx2("option", { value: "both", disabled: true, children: "Equal and not equal (existing rule)" })
                ]
              }
            )
          ] }),
          ["when", "notWhen"].filter((condition) => Object.hasOwn(entry, condition)).map((condition) => /* @__PURE__ */ jsx2(
            RuleValueInput,
            {
              value: entry[condition],
              label: condition === "when" ? "When equal to" : "When not equal to",
              onChange: (value) => updateEntry(index, (rule) => ({ ...rule, [condition]: value }))
            },
            condition
          )),
          /* @__PURE__ */ jsxs2("label", { style: fieldStyle, children: [
            "Class name (optional ",
            "{{value}}",
            ")",
            /* @__PURE__ */ jsx2(
              "input",
              {
                style: inputStyle,
                value: entry.template ?? entry.class ?? "",
                placeholder: "class-name or class-{{value}}",
                onChange: (e) => updateEntry(index, (rule) => ({
                  ...rule,
                  [Object.hasOwn(rule, "template") ? "template" : "class"]: e.target.value
                }))
              }
            )
          ] })
        ] }) : /* @__PURE__ */ jsxs2("label", { style: fieldStyle, children: [
          "Class name",
          /* @__PURE__ */ jsx2(
            "input",
            {
              style: inputStyle,
              value: typeof entry === "string" ? entry : JSON.stringify(entry),
              placeholder: staticPlaceholder,
              onChange: (e) => updateEntry(index, () => e.target.value)
            }
          )
        ] }),
        error && /* @__PURE__ */ jsx2("small", { role: "status", style: { color: "#b42318" }, children: error })
      ] }, index);
    }),
    !readOnly && /* @__PURE__ */ jsx2("button", { type: "button", onClick: () => onChange([...entries, ""]), children: "+ Add Class" })
  ] });
}

// src/addons/shared/events.js
var ATTRIBUTES_UPDATED_EVENT = "caweb/attributes/updated";
var LIVE_PREVIEW_EVENT = "caweb/element-builder/preview";
var LIVE_PREVIEW_CLEAR_EVENT = "caweb/element-builder/preview-clear";
var LIVE_PREVIEW_READY_EVENT = "caweb/element-builder/preview-ready";

// src/addons/element-builder/styles.js
var fullRowStyle = {
  gridColumn: "1 / -1",
  display: "flex",
  gap: 8,
  alignItems: "center",
  flexWrap: "wrap",
  width: "100%"
};
var targetRowStyle = {
  display: "flex",
  gap: 6,
  flexWrap: "wrap",
  width: "100%"
};
var growInputStyle = (flexBasis) => ({
  ...inputStyle,
  width: "auto",
  flex: `1 1 ${flexBasis}px`,
  minWidth: 0
});
var livePreviewLabelStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  fontSize: 12,
  marginLeft: "auto"
};
var treeListStyle = {
  display: "grid",
  gap: 4
};
var treeNodeButtonStyle = (depth, activeRow) => ({
  textAlign: "left",
  padding: `4px 8px 4px ${8 + depth * 14}px`,
  border: activeRow ? "1px solid #046b99" : "1px solid #d9dee3",
  background: activeRow ? "#e6f4fa" : "#fff",
  borderRadius: 4,
  fontFamily: "monospace",
  fontSize: 12,
  cursor: "pointer"
});
var treeActionsStyle = {
  display: "flex",
  gap: 6,
  flexWrap: "wrap"
};
var monoTextareaStyle = {
  ...inputStyle,
  fontFamily: "monospace"
};
var detailsStyle = {
  fontSize: 12
};
var detailsSummaryStyle = {
  cursor: "pointer",
  fontWeight: 600
};
var extraAttrsListStyle = {
  display: "grid",
  gap: 6,
  marginTop: 6
};
var extraAttrItemStyle = {
  display: "grid",
  gap: 2
};
var extraAttrRowStyle = {
  display: "flex",
  gap: 4
};
var extraAttrNameInputStyle = (hasError) => ({
  ...inputStyle,
  flex: "1 1 42%",
  minWidth: 0,
  borderColor: hasError ? "#c92a2a" : void 0
});
var extraAttrValueInputStyle = {
  ...inputStyle,
  flex: "1 1 48%",
  minWidth: 0
};
var errorTextStyle = {
  color: "#c92a2a"
};

// src/addons/element-builder/index.jsx
import { Fragment as Fragment2, jsx as jsx3, jsxs as jsxs3 } from "react/jsx-runtime";
var ADDON_ID = "caweb/element-builder";
var PANEL_ID = `${ADDON_ID}/panel`;
var WIDE_BREAKPOINT = builder_default2.layout?.wideBreakpoint ?? 820;
var TREE_PANE_WIDTH = builder_default2.layout?.treeWidth ?? 240;
var SELECTED_PANE_WIDTH = builder_default2.layout?.selectedWidth ?? 280;
var COMMON_HTML_ATTRS = builder_default2.commonHtmlAttrs || [];
var ATTRS_CLASSNAMES_DOCS = builder_default2.attrsClassnames || {};
var livePreviewOwners = /* @__PURE__ */ new Map();
var deletedElementsByDir = /* @__PURE__ */ new Map();
function observeStoryArgs(channel, api, storyId, onArgs) {
  const handleUpdate = (event) => {
    if (event.storyId === storyId) onArgs(event.args);
  };
  const handlePrepared = (event) => {
    if (event.id === storyId) onArgs(event.args);
  };
  channel.on(STORY_ARGS_UPDATED, handleUpdate);
  channel.on(STORY_PREPARED, handlePrepared);
  const story = api.getCurrentStoryData();
  if (story?.id === storyId && story.type === "story") onArgs(story.args || {});
  return () => {
    channel.off(STORY_ARGS_UPDATED, handleUpdate);
    channel.off(STORY_PREPARED, handlePrepared);
  };
}
function clearLivePreview(channel, storyId, owner) {
  if (livePreviewOwners.get(storyId) === owner.id) {
    livePreviewOwners.delete(storyId);
  }
  if (owner.storyId !== storyId) return;
  channel.emit(LIVE_PREVIEW_CLEAR_EVENT, { storyId, ownerId: owner.id });
  owner.storyId = null;
}
function observeLivePreview(channel, storyId, owner, preview) {
  const sendPreview = () => {
    const enabled = preview.active && preview.livePreview && preview.isDirty && preview.elements.length > 0;
    if (enabled && livePreviewOwners.get(storyId) === owner.id) {
      owner.storyId = storyId;
      channel.emit(LIVE_PREVIEW_EVENT, {
        storyId,
        ownerId: owner.id,
        elements: preview.elements,
        attributes: preview.attributes,
        args: preview.args
      });
    } else if (!enabled) {
      clearLivePreview(channel, storyId, owner);
    }
  };
  const handleReady = (payload) => {
    if (payload?.storyId === storyId) sendPreview();
  };
  channel.on(LIVE_PREVIEW_READY_EVENT, handleReady);
  sendPreview();
  return () => channel.off(LIVE_PREVIEW_READY_EVENT, handleReady);
}
function normalizeLoadedNodes(nodes = []) {
  return nodes.map((node) => ({
    ...node,
    id: node.id || makeNodeId(),
    tagBind: typeof node.tagBind === "string" ? node.tagBind : "",
    metadataBind: typeof node.metadataBind === "string" ? node.metadataBind : "",
    attrs: {
      classnames: Array.isArray(node.attrs?.classnames) ? node.attrs.classnames : typeof node.attrs?.classnames === "string" && node.attrs.classnames.trim() ? node.attrs.classnames.split(/\s+/).filter(Boolean) : [],
      id: typeof node.attrs?.id === "string" ? node.attrs.id : "",
      style: node.attrs?.style && typeof node.attrs.style === "object" && !Array.isArray(node.attrs.style) ? node.attrs.style : {}
    },
    htmlAttrs: node.htmlAttrs && typeof node.htmlAttrs === "object" && !Array.isArray(node.htmlAttrs) ? node.htmlAttrs : {},
    text: typeof node.text === "string" ? node.text : "",
    bind: typeof node.bind === "string" ? node.bind : "",
    children: Array.isArray(node.children) ? normalizeLoadedNodes(node.children) : []
  }));
}
function selectionStorageKey(dir) {
  return `caweb:element-builder:selected:${dir.trim()}`;
}
function ElementBuilderPanel({ active }) {
  const api = useStorybookApi();
  const [managerArgs, updateStoryArgs] = useArgs();
  const story = api.getCurrentStoryData();
  const storyId = story?.id || "";
  const storyTitle = story?.title || "";
  const [observedArgs, setObservedArgs] = useState2(null);
  const storyArgs = observedArgs?.storyId === storyId ? observedArgs.args : managerArgs || {};
  const formRef = useRef(null);
  const previewOwnerRef = useRef(null);
  if (!previewOwnerRef.current) {
    previewOwnerRef.current = { id: makeNodeId(), storyId: null };
  }
  const [isWide, setIsWide] = useState2(true);
  const [componentDir, setComponentDir] = useState2(() => guessDirFromTitle(storyTitle));
  const [loadedDir, setLoadedDir] = useState2("");
  const [elements, setElements] = useState2([]);
  const [selectedId, setSelectedId] = useState2("");
  const [styleDraft, setStyleDraft] = useState2("{}");
  const [attributesMap, setAttributesMap] = useState2({});
  const [previewMode, setPreviewMode] = useState2("html");
  const [livePreview, setLivePreview] = useState2(true);
  const [isDirty, setIsDirty] = useState2(false);
  const [status, setStatus] = useState2("");
  const [deletions, setDeletions] = useState2([]);
  const attrKeys = Object.keys(attributesMap).filter((k) => k !== "attrs");
  const previewElements = useMemo(
    () => previewableElements(elements, attributesMap, storyArgs),
    [elements, attributesMap, storyArgs]
  );
  useEffect2(() => {
    if (!storyId) return void 0;
    return observeStoryArgs(addons.getChannel(), api, storyId, (args) => {
      setObservedArgs({ storyId, args });
    });
  }, [api, storyId]);
  useEffect2(() => {
    const el = formRef.current;
    if (!el || typeof ResizeObserver === "undefined") return void 0;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width ?? 0;
      setIsWide(width >= WIDE_BREAKPOINT);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const refreshAttributes = useCallback(async (dir) => {
    const cleanDir = dir.trim();
    if (!cleanDir) return;
    try {
      const attrRes = await fetch(
        `/__caweb/attributes?componentDir=${encodeURIComponent(cleanDir)}`,
        { cache: "no-store" }
      );
      if (attrRes.ok) {
        const attrData = await attrRes.json();
        setAttributesMap(attrData.attributes || {});
      }
    } catch {
    }
  }, []);
  const loadDirectory = useCallback(async (dir) => {
    const cleanDir = dir.trim();
    if (!cleanDir) {
      setStatus("Enter a directory under src/components or src/semantics.");
      return;
    }
    setStatus(`Loading ${cleanDir}...`);
    try {
      const [elRes, attrRes] = await Promise.all([
        fetch(`/__caweb/elements?componentDir=${encodeURIComponent(cleanDir)}`, {
          cache: "no-store"
        }),
        fetch(`/__caweb/attributes?componentDir=${encodeURIComponent(cleanDir)}`, {
          cache: "no-store"
        })
      ]);
      const elData = await elRes.json();
      if (!elRes.ok) {
        setStatus(`Error loading elements: ${elData.error}`);
        return;
      }
      const loaded = normalizeLoadedNodes(elData.elements || []);
      const flat = flattenTree(loaded);
      const savedSelectedId = window.sessionStorage.getItem(selectionStorageKey(cleanDir));
      const initialNode = savedSelectedId && findNode(loaded, savedSelectedId) || flat.find((row) => row.node.text !== "")?.node || loaded[0] || null;
      setElements(loaded);
      setSelectedId(initialNode?.id || "");
      setStyleDraft(JSON.stringify(initialNode?.attrs?.style || {}, null, 2));
      setIsDirty(false);
      setLoadedDir(cleanDir);
      const history = (deletedElementsByDir.get(cleanDir) || []).filter((entry) => entry.persisted && !findNode(loaded, entry.node.id));
      deletedElementsByDir.set(cleanDir, history);
      setDeletions(history);
      if (attrRes.ok) {
        const attrData = await attrRes.json();
        setAttributesMap(attrData.attributes || {});
      }
      setStatus(`Loaded ${flat.length} element(s) from ${cleanDir}.`);
    } catch (err) {
      setStatus(`Error loading: ${err.message}`);
    }
  }, []);
  useEffect2(() => {
    if (!storyTitle) return;
    const guessed = guessDirFromTitle(storyTitle);
    setComponentDir(guessed);
    loadDirectory(guessed);
  }, [storyTitle, loadDirectory]);
  useEffect2(() => {
    const channel = addons.getChannel();
    const handleAttributesUpdated = (payload) => {
      const updatedDir = payload?.componentDir?.trim();
      if (!updatedDir || updatedDir === componentDir.trim()) {
        refreshAttributes(componentDir);
      }
    };
    channel.on(ATTRIBUTES_UPDATED_EVENT, handleAttributesUpdated);
    return () => {
      channel.off(ATTRIBUTES_UPDATED_EVENT, handleAttributesUpdated);
    };
  }, [componentDir, refreshAttributes]);
  useEffect2(() => {
    if (active) {
      refreshAttributes(componentDir);
    }
  }, [active, componentDir, refreshAttributes]);
  useEffect2(() => {
    if (!storyId) return;
    return observeLivePreview(addons.getChannel(), storyId, previewOwnerRef.current, {
      active,
      livePreview,
      isDirty,
      elements: previewElements,
      attributes: attributesMap,
      args: storyArgs || {}
    });
  }, [active, livePreview, isDirty, storyId, previewElements, attributesMap, storyArgs]);
  useEffect2(() => {
    return () => {
      if (storyId) {
        clearLivePreview(addons.getChannel(), storyId, previewOwnerRef.current);
      }
    };
  }, [storyId]);
  const selectedNode = findNode(elements, selectedId);
  const slug = componentDir.trim().split("/").filter(Boolean).pop() || "component";
  const tagBindKey = selectedNode?.tagBind?.trim() || "";
  const boundTagArgValue = tagBindKey && storyArgs ? storyArgs[tagBindKey] : void 0;
  const resolvedSelectedTag = selectedNode ? resolveTagName(selectedNode.tag, boundTagArgValue) : "";
  const boundKey = selectedNode?.bind?.trim() || "";
  const boundArgValue = boundKey && storyArgs ? storyArgs[boundKey] : void 0;
  const resolvedBoundText = selectedNode ? resolvePreviewText(selectedNode, storyArgs || {}) : "";
  const htmlAttrEntries = Object.entries(selectedNode?.htmlAttrs || {});
  const htmlAttrSuggestions = [.../* @__PURE__ */ new Set([
    ...COMMON_HTML_ATTRS,
    ...builder_default2.tagHtmlAttrs?.[resolvedSelectedTag] || []
  ])];
  const htmlAttrsListId = `caweb-element-html-attrs-${previewOwnerRef.current.id}`;
  const classEntries = selectedNode?.attrs?.classnames || [];
  const metadataKey = getMetadataBindingKey(selectedNode);
  const inheritedAttrs = attributesMap[metadataKey]?.attrs;
  const inheritedClasses = Array.isArray(inheritedAttrs?.classnames) ? inheritedAttrs.classnames : typeof inheritedAttrs?.classnames === "string" && inheritedAttrs.classnames.trim() ? [inheritedAttrs.classnames] : [];
  const inheritedId = typeof inheritedAttrs?.id === "string" ? inheritedAttrs.id : "";
  const inheritedStyle = inheritedAttrs?.style || {};
  const unbindMetadataHint = selectedNode?.metadataBind?.trim() ? "Clear the metadata binding" : "Unbind the content attribute";
  const visibility = selectedNode?.visibility;
  const visibilityError = validateVisibilityRule(visibility, attrKeys);
  const bindingError = selectedNode ? validateBindings(selectedNode, attributesMap, storyArgs) : null;
  function selectNode(node) {
    setSelectedId(node.id);
    setStyleDraft(JSON.stringify(node.attrs?.style || {}, null, 2));
    if (componentDir.trim() && node.id) {
      window.sessionStorage.setItem(selectionStorageKey(componentDir), node.id);
    }
  }
  function updateElements(updater) {
    if (storyId && active && livePreview) {
      livePreviewOwners.set(storyId, previewOwnerRef.current.id);
    }
    setIsDirty(true);
    setElements(updater);
  }
  function handleUndoDelete() {
    const deleted = [...deletions].reverse().find((entry) => !findNode(elements, entry.node.id));
    if (!deleted) return;
    try {
      const restored = restoreNode(elements, deleted);
      updateElements(() => restored);
      setStatus("Restored the deleted element. Save to persist the restoration.");
    } catch (error) {
      setStatus(`Undo error: ${error.message}`);
    }
  }
  function mutateSelected(patchFn) {
    if (!selectedId) return;
    updateElements((prev) => updateNode(prev, selectedId, patchFn));
  }
  async function handleSave(e) {
    e.preventDefault();
    const { nodes: cleanedElements, errors } = sanitizeNodesForSave(elements, attributesMap, storyArgs);
    if (errors.length > 0) {
      setStatus(`Validation error: ${errors[0]}`);
      return;
    }
    setStatus(`Saving elements.json, ${slug}.html, and ${slug}.jsx...`);
    try {
      const res = await fetch("/__caweb/elements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          componentDir: componentDir.trim(),
          elements: cleanedElements
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      setElements(cleanedElements);
      setIsDirty(false);
      const dir = componentDir.trim();
      const history = (deletedElementsByDir.get(dir) || []).filter((entry) => !findNode(cleanedElements, entry.node.id)).map((entry) => ({ ...entry, persisted: true }));
      deletedElementsByDir.set(dir, history);
      setDeletions(history);
      setStatus(`Saved elements.json, ${slug}.html, and ${slug}.jsx (story refreshes via HMR).`);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }
  const flatRows = flattenTree(elements);
  const selectedRow = flatRows.find((r) => r.node.id === selectedId);
  const canUndoDelete = componentDir.trim() === loadedDir && deletions.some((entry) => !findNode(elements, entry.node.id));
  return /* @__PURE__ */ jsxs3("form", { ref: formRef, onSubmit: handleSave, style: formStyle, children: [
    /* @__PURE__ */ jsxs3("div", { style: fullRowStyle, children: [
      /* @__PURE__ */ jsx3("button", { type: "submit", children: "Save Elements, HTML & JSX" }),
      /* @__PURE__ */ jsx3("button", { type: "button", onClick: handleUndoDelete, disabled: !canUndoDelete, children: "Undo Delete" }),
      isDirty && /* @__PURE__ */ jsx3("button", { type: "button", onClick: () => loadDirectory(componentDir), children: "Discard Unsaved Changes" }),
      status && /* @__PURE__ */ jsx3("small", { children: status })
    ] }),
    /* @__PURE__ */ jsxs3("fieldset", { style: { ...fieldsetStyle, gridColumn: "1 / -1" }, children: [
      /* @__PURE__ */ jsx3("legend", { style: legendStyle, children: "Target Component" }),
      /* @__PURE__ */ jsxs3("div", { style: targetRowStyle, children: [
        /* @__PURE__ */ jsx3(
          "input",
          {
            style: growInputStyle(220),
            value: componentDir,
            onChange: (e) => setComponentDir(e.target.value),
            placeholder: builder_default2.panel?.defaultDir || "src/components/panel",
            required: true
          }
        ),
        /* @__PURE__ */ jsx3("button", { type: "button", onClick: () => loadDirectory(componentDir), children: "Load" }),
        /* @__PURE__ */ jsx3(
          "button",
          {
            type: "button",
            onClick: () => {
              const child = createNode("div");
              updateElements((prev) => appendChildNode(prev, selectedId || null, child));
              selectNode(child);
            },
            children: "+ Add Child"
          }
        ),
        /* @__PURE__ */ jsx3(
          "button",
          {
            type: "button",
            onClick: () => {
              const sibling = createNode("div");
              updateElements(
                (prev) => appendChildNode(prev, selectedRow?.parentId || null, sibling)
              );
              selectNode(sibling);
            },
            children: "+ Add Sibling"
          }
        ),
        /* @__PURE__ */ jsxs3("label", { style: livePreviewLabelStyle, children: [
          /* @__PURE__ */ jsx3(
            "input",
            {
              type: "checkbox",
              checked: livePreview,
              onChange: (e) => {
                if (e.target.checked && isDirty && storyId && active) {
                  livePreviewOwners.set(storyId, previewOwnerRef.current.id);
                }
                setLivePreview(e.target.checked);
              }
            }
          ),
          "Live preview"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs3("div", { style: panelsRowStyle(isWide), children: [
      /* @__PURE__ */ jsxs3("fieldset", { style: sidePaneStyle(isWide, TREE_PANE_WIDTH), children: [
        /* @__PURE__ */ jsx3("legend", { style: legendStyle, children: "Element Tree" }),
        /* @__PURE__ */ jsx3("div", { style: treeListStyle, children: flatRows.map(({ node, depth }) => {
          const activeRow = node.id === selectedId;
          const rowTagBind = node.tagBind?.trim() || "";
          const rowTag = resolveTagName(
            node.tag,
            rowTagBind && storyArgs ? storyArgs[rowTagBind] : void 0
          );
          const label = [
            rowTagBind ? `<${rowTag} \u2190 ${rowTagBind}>` : `<${rowTag}>`,
            node.attrs?.classnames?.length ? `.${node.attrs.classnames.filter((item) => typeof item === "string").join(".")}` : "",
            node.attrs?.id ? `#${node.attrs.id}` : ""
          ].filter(Boolean).join("");
          return /* @__PURE__ */ jsx3(
            "button",
            {
              type: "button",
              onClick: () => selectNode(node),
              style: treeNodeButtonStyle(depth, activeRow),
              children: label
            },
            node.id
          );
        }) }),
        selectedRow && /* @__PURE__ */ jsxs3("div", { style: treeActionsStyle, children: [
          /* @__PURE__ */ jsx3(
            "button",
            {
              type: "button",
              disabled: selectedRow.index <= 0,
              onClick: () => updateElements((prev) => moveSibling(prev, selectedId, -1)),
              children: "\u2191"
            }
          ),
          /* @__PURE__ */ jsx3(
            "button",
            {
              type: "button",
              disabled: selectedRow.index >= selectedRow.siblingCount - 1,
              onClick: () => updateElements((prev) => moveSibling(prev, selectedId, 1)),
              children: "\u2193"
            }
          ),
          /* @__PURE__ */ jsx3(
            "button",
            {
              type: "button",
              disabled: flatRows.length <= 1 || componentDir.trim() !== loadedDir,
              onClick: () => {
                const siblings = selectedRow.parentId ? findNode(elements, selectedRow.parentId)?.children || [] : elements;
                const deleted = {
                  node: selectedRow.node,
                  parentId: selectedRow.parentId,
                  index: selectedRow.index,
                  beforeId: siblings[selectedRow.index - 1]?.id,
                  afterId: siblings[selectedRow.index + 1]?.id,
                  persisted: false
                };
                const dir = componentDir.trim();
                const history = [...(deletedElementsByDir.get(dir) || []).filter((entry) => entry.node.id !== deleted.node.id), deleted];
                deletedElementsByDir.set(dir, history);
                setDeletions(history);
                const next = removeNode(elements, selectedId);
                const fallback = next[0] || null;
                updateElements(() => next);
                setSelectedId(fallback?.id || "");
                setStyleDraft(JSON.stringify(fallback?.attrs?.style || {}, null, 2));
              },
              children: "Delete"
            }
          )
        ] })
      ] }),
      selectedNode && /* @__PURE__ */ jsxs3("fieldset", { style: sidePaneStyle(isWide, SELECTED_PANE_WIDTH), children: [
        /* @__PURE__ */ jsx3("legend", { style: legendStyle, children: "Selected Element" }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Visibility",
          /* @__PURE__ */ jsxs3(
            "select",
            {
              style: inputStyle,
              value: visibility !== void 0 ? "conditional" : "always",
              onChange: (e) => {
                if (e.target.value === "conditional") {
                  mutateSelected((node) => ({ ...node, visibility: { attr: "", when: "" } }));
                } else {
                  mutateSelected((node) => {
                    const { visibility: ignored, ...rest } = node;
                    return rest;
                  });
                }
              },
              children: [
                /* @__PURE__ */ jsx3("option", { value: "always", children: "Always visible" }),
                /* @__PURE__ */ jsx3("option", { value: "conditional", children: "Conditional" })
              ]
            }
          )
        ] }),
        visibility && typeof visibility === "object" && !Array.isArray(visibility) && /* @__PURE__ */ jsxs3("div", { style: extraAttrItemStyle, children: [
          /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
            "Visibility attribute",
            /* @__PURE__ */ jsxs3(
              "select",
              {
                style: inputStyle,
                value: visibility.attr || "",
                onChange: (e) => mutateSelected((node) => ({
                  ...node,
                  visibility: { ...node.visibility, attr: e.target.value }
                })),
                children: [
                  /* @__PURE__ */ jsx3("option", { value: "", children: "Select an attribute" }),
                  visibility.attr && !attrKeys.includes(visibility.attr) && /* @__PURE__ */ jsxs3("option", { value: visibility.attr, children: [
                    visibility.attr,
                    " (not in attributes)"
                  ] }),
                  attrKeys.map((key) => /* @__PURE__ */ jsx3("option", { value: key, children: key }, key))
                ]
              }
            )
          ] }),
          /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
            "Visibility operator",
            /* @__PURE__ */ jsxs3(
              "select",
              {
                style: inputStyle,
                value: getClassRuleOperator(visibility),
                onChange: (e) => {
                  const operator = e.target.value;
                  mutateSelected((node) => ({
                    ...node,
                    visibility: setClassRuleOperator(node.visibility, operator)
                  }));
                },
                children: [
                  !getClassRuleOperator(visibility) && /* @__PURE__ */ jsx3("option", { value: "", disabled: true, children: "Select an operator" }),
                  /* @__PURE__ */ jsx3("option", { value: "when", children: "Equal to" }),
                  /* @__PURE__ */ jsx3("option", { value: "notWhen", children: "Not equal to" }),
                  getClassRuleOperator(visibility) === "both" && /* @__PURE__ */ jsx3("option", { value: "both", disabled: true, children: "Equal and not equal (existing rule)" })
                ]
              }
            )
          ] }),
          ["when", "notWhen"].filter((condition) => Object.hasOwn(visibility, condition)).map((condition) => /* @__PURE__ */ jsx3(
            RuleValueInput,
            {
              value: visibility[condition],
              label: condition === "when" ? "Visibility when equal to" : "Visibility when not equal to",
              onChange: (value) => mutateSelected((node) => ({
                ...node,
                visibility: { ...node.visibility, [condition]: value }
              }))
            },
            condition
          ))
        ] }),
        visibilityError && /* @__PURE__ */ jsxs3("small", { style: errorTextStyle, children: [
          visibilityError,
          " Not applied in preview."
        ] }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Tag (fallback)",
          /* @__PURE__ */ jsx3(
            "select",
            {
              style: inputStyle,
              value: selectedNode.tag,
              onChange: (e) => mutateSelected((n) => ({ ...n, tag: e.target.value })),
              children: (builder_default2.tags || []).map((t) => /* @__PURE__ */ jsx3("option", { value: t.value, children: t.label }, t.value))
            }
          )
        ] }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Bind tag key",
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              list: "caweb-element-bind-keys",
              value: selectedNode.tagBind || "",
              onChange: (e) => mutateSelected((n) => ({ ...n, tagBind: e.target.value })),
              placeholder: "titleHeadingLevel"
            }
          )
        ] }),
        tagBindKey && /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Bound tag value (`",
          tagBindKey,
          "`)",
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              value: String(boundTagArgValue ?? ""),
              readOnly: true,
              placeholder: selectedNode.tag
            }
          ),
          /* @__PURE__ */ jsxs3("small", { children: [
            "Rendered tag: <",
            resolvedSelectedTag,
            ">"
          ] }),
          /* @__PURE__ */ jsx3("small", { children: "Read-only here. Change the value in Controls." })
        ] }),
        bindingError && /* @__PURE__ */ jsx3("small", { style: errorTextStyle, children: bindingError }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Metadata attribute key",
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              list: "caweb-element-bind-keys",
              value: selectedNode.metadataBind || "",
              onChange: (e) => mutateSelected((node) => ({ ...node, metadataBind: e.target.value })),
              placeholder: "image"
            }
          ),
          /* @__PURE__ */ jsx3("small", { children: "Inherit classes, ID, and styles only. When empty, use the content binding's metadata." })
        ] }),
        /* @__PURE__ */ jsxs3("details", { style: detailsStyle, children: [
          /* @__PURE__ */ jsxs3("summary", { style: detailsSummaryStyle, children: [
            "attrs.classnames",
            classEntries.length + inheritedClasses.length ? ` (${classEntries.length + inheritedClasses.length})` : ""
          ] }),
          /* @__PURE__ */ jsxs3("div", { style: extraAttrsListStyle, children: [
            ATTRS_CLASSNAMES_DOCS.docsUrl && /* @__PURE__ */ jsx3("a", { href: ATTRS_CLASSNAMES_DOCS.docsUrl, target: "_blank", rel: "noopener noreferrer", children: ATTRS_CLASSNAMES_DOCS.docsLabel?.trim() || "Docs" }),
            inheritedClasses.length > 0 && /* @__PURE__ */ jsxs3(Fragment2, { children: [
              /* @__PURE__ */ jsxs3("small", { children: [
                'Inherited from "',
                metadataKey,
                '". ',
                unbindMetadataHint,
                " to remove these classes."
              ] }),
              /* @__PURE__ */ jsx3(
                ClassnamesEditor,
                {
                  entries: inheritedClasses,
                  readOnly: true,
                  defaultAttribute: metadataKey,
                  allowAttributeSelection: false,
                  staticPlaceholder: "class-name",
                  validateEntry: (entry) => validateClassnames([entry])
                }
              )
            ] }),
            /* @__PURE__ */ jsx3(
              ClassnamesEditor,
              {
                entries: classEntries,
                onChange: (classnames) => mutateSelected((node) => ({
                  ...node,
                  attrs: { ...node.attrs, classnames }
                })),
                attributeKeys: attrKeys,
                defaultAttribute: selectedNode.classBind || selectedNode.bind,
                validateEntry: (entry) => validateElementClassnames([entry], selectedNode.classBind, selectedNode.bind, attrKeys)
              },
              selectedNode.id
            ),
            (selectedNode.classBind || classEntries.some((entry) => entry && typeof entry === "object" && !entry.attr)) && /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
              "Default class rule attribute",
              /* @__PURE__ */ jsxs3(
                "select",
                {
                  style: inputStyle,
                  value: selectedNode.classBind || "",
                  onChange: (e) => {
                    const value = e.target.value;
                    mutateSelected((node) => ({ ...node, classBind: value }));
                  },
                  children: [
                    /* @__PURE__ */ jsx3("option", { value: "", children: "Use content binding (if set)" }),
                    selectedNode.classBind && !attrKeys.includes(selectedNode.classBind) && /* @__PURE__ */ jsxs3("option", { value: selectedNode.classBind, children: [
                      selectedNode.classBind,
                      " (not in attributes)"
                    ] }),
                    attrKeys.map((key) => /* @__PURE__ */ jsx3("option", { value: key, children: key }, key))
                  ]
                }
              )
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "attrs.id",
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              value: inheritedId || selectedNode.attrs?.id || "",
              readOnly: Boolean(inheritedId),
              onChange: inheritedId ? void 0 : (e) => mutateSelected((n) => ({
                ...n,
                attrs: { ...n.attrs, id: e.target.value }
              })),
              placeholder: "panel-header"
            }
          ),
          inheritedId && /* @__PURE__ */ jsxs3("small", { children: [
            'Inherited from "',
            metadataKey,
            '". ',
            unbindMetadataHint,
            " to edit the ID."
          ] })
        ] }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Bind attribute key",
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              list: "caweb-element-bind-keys",
              value: selectedNode.bind || "",
              onChange: (e) => mutateSelected((n) => ({ ...n, bind: e.target.value })),
              placeholder: "heading"
            }
          ),
          /* @__PURE__ */ jsx3("datalist", { id: "caweb-element-bind-keys", children: attrKeys.map((k) => /* @__PURE__ */ jsx3("option", { value: k }, k)) })
        ] }),
        boundKey && /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Bound Control value (`",
          boundKey,
          "`)",
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              value: boundArgValue ?? "",
              onChange: (e) => updateStoryArgs({ [boundKey]: e.target.value }),
              placeholder: selectedNode.text || `Synced with Controls.${boundKey}`
            }
          ),
          resolvedBoundText && /* @__PURE__ */ jsxs3("small", { children: [
            "Rendered text: ",
            resolvedBoundText
          ] })
        ] }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Inner text (fallback when unbound or empty)",
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              value: selectedNode.text ?? "",
              onChange: (e) => mutateSelected((n) => ({ ...n, text: e.target.value })),
              placeholder: "Optional text or {{attrKey}}"
            }
          )
        ] }),
        Object.keys(inheritedStyle).length > 0 && /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "Inherited attrs.style (`",
          metadataKey,
          "`)",
          /* @__PURE__ */ jsx3(
            "textarea",
            {
              style: monoTextareaStyle,
              rows: 2,
              value: JSON.stringify(inheritedStyle, null, 2),
              readOnly: true
            }
          ),
          /* @__PURE__ */ jsxs3("small", { children: [
            unbindMetadataHint,
            " to remove these styles. Local styles can override individual properties."
          ] })
        ] }),
        /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
          "attrs.style (JSON object)",
          /* @__PURE__ */ jsx3(
            "textarea",
            {
              style: monoTextareaStyle,
              rows: 2,
              value: styleDraft,
              onChange: (e) => {
                const raw = e.target.value;
                setStyleDraft(raw);
                try {
                  const parsed = JSON.parse(raw || "{}");
                  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                    mutateSelected((n) => ({
                      ...n,
                      attrs: { ...n.attrs, style: parsed }
                    }));
                  }
                } catch {
                }
              }
            }
          )
        ] }),
        /* @__PURE__ */ jsxs3("details", { style: detailsStyle, children: [
          /* @__PURE__ */ jsxs3("summary", { style: detailsSummaryStyle, children: [
            "Extra HTML attributes",
            htmlAttrEntries.length ? ` (${htmlAttrEntries.length})` : ""
          ] }),
          /* @__PURE__ */ jsxs3("div", { style: extraAttrsListStyle, children: [
            /* @__PURE__ */ jsx3("datalist", { id: htmlAttrsListId, children: htmlAttrSuggestions.map((name) => /* @__PURE__ */ jsx3("option", { value: name }, name)) }),
            htmlAttrEntries.map(([attrName, attrVal], idx) => {
              const nameError = validateHtmlAttrName(attrName);
              return /* @__PURE__ */ jsxs3("div", { style: extraAttrItemStyle, children: [
                /* @__PURE__ */ jsxs3("div", { style: extraAttrRowStyle, children: [
                  /* @__PURE__ */ jsx3(
                    "input",
                    {
                      style: extraAttrNameInputStyle(Boolean(nameError)),
                      list: htmlAttrsListId,
                      value: attrName,
                      placeholder: "aria-label",
                      onChange: (e) => {
                        const nextKey = e.target.value;
                        mutateSelected((n) => {
                          const entries = Object.entries(n.htmlAttrs || {});
                          entries[idx] = [nextKey, attrVal];
                          return { ...n, htmlAttrs: Object.fromEntries(entries) };
                        });
                      }
                    }
                  ),
                  /* @__PURE__ */ jsx3(
                    "input",
                    {
                      style: extraAttrValueInputStyle,
                      value: String(attrVal ?? ""),
                      placeholder: "value or {{attrKey}}",
                      onChange: (e) => {
                        const nextVal = e.target.value;
                        mutateSelected((n) => {
                          const entries = Object.entries(n.htmlAttrs || {});
                          entries[idx] = [attrName, nextVal];
                          return { ...n, htmlAttrs: Object.fromEntries(entries) };
                        });
                      }
                    }
                  ),
                  /* @__PURE__ */ jsx3(
                    "button",
                    {
                      type: "button",
                      title: "Remove attribute",
                      onClick: () => {
                        mutateSelected((n) => {
                          const entries = Object.entries(n.htmlAttrs || {});
                          entries.splice(idx, 1);
                          return { ...n, htmlAttrs: Object.fromEntries(entries) };
                        });
                      },
                      children: "\xD7"
                    }
                  )
                ] }),
                nameError && /* @__PURE__ */ jsx3("small", { style: errorTextStyle, children: nameError })
              ] }, idx);
            }),
            /* @__PURE__ */ jsx3(
              "button",
              {
                type: "button",
                onClick: () => {
                  mutateSelected((n) => ({
                    ...n,
                    htmlAttrs: { ...n.htmlAttrs || {}, "": "" }
                  }));
                },
                children: "+ Add attribute"
              }
            )
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs3("fieldset", { style: previewPaneStyle(isWide), children: [
        /* @__PURE__ */ jsx3("legend", { style: legendStyle, children: "Generated Output Preview" }),
        /* @__PURE__ */ jsxs3("div", { style: previewTabsStyle, children: [
          /* @__PURE__ */ jsxs3(
            "button",
            {
              type: "button",
              onClick: () => setPreviewMode("html"),
              style: previewTabButtonStyle(previewMode === "html"),
              children: [
                slug,
                ".html"
              ]
            }
          ),
          /* @__PURE__ */ jsxs3(
            "button",
            {
              type: "button",
              onClick: () => setPreviewMode("jsx"),
              style: previewTabButtonStyle(previewMode === "jsx"),
              children: [
                slug,
                ".jsx"
              ]
            }
          )
        ] }),
        /* @__PURE__ */ jsx3("pre", { style: previewPreStyle, children: previewMode === "jsx" ? previewJsx(slug, previewElements, attributesMap, storyArgs || {}) : previewHtml(previewElements, storyArgs || {}, 0, attributesMap) })
      ] })
    ] })
  ] });
}
addons.register(ADDON_ID, () => {
  addons.add(PANEL_ID, {
    type: types.PANEL,
    title: builder_default2.panel?.title || "Element Builder",
    render: ({ active }) => active ? /* @__PURE__ */ jsx3(ElementBuilderPanel, { active }) : null
  });
});

// src/addons/attribute-builder/index.jsx
import React5, { useCallback, useEffect as useEffect3, useRef, useState as useState3 } from "react";
import { STORY_PREPARED } from "storybook/internal/core-events";
import { addons as addons2, types as types2, useStorybookApi as useStorybookApi2 } from "storybook/manager-api";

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

// src/addons/shared/events.js
var ATTRIBUTES_UPDATED_EVENT = "caweb/attributes/updated";
var ATTRIBUTES_LOADED_EVENT = "caweb/attributes/loaded";
var CONTROLS_PREVIEW_EVENT = "caweb/attribute-builder/controls-preview";
var CONTROLS_PREVIEW_READY_EVENT = "caweb/attribute-builder/controls-preview-ready";

// src/utils/attributeRequirements.js
function validateAttributeRequirements(key, definition) {
  const errors = [];
  if (typeof key !== "string" || !key.trim() || key === "attrs") {
    errors.push("A valid non-reserved attribute key is required.");
  }
  if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
    errors.push("Attribute definition must be an object.");
    return errors;
  }
  if (typeof definition.label !== "string" || !definition.label.trim()) {
    errors.push("label must be a non-empty string.");
  }
  if (typeof definition.description !== "string" || !definition.description.trim()) {
    errors.push("description must be a non-empty string.");
  }
  return errors;
}

// src/addons/attribute-builder/formModel.js
var ROOT_ATTRS_KEY = "__root_attrs__";
function getOrderedAttributeKeys(attributes = {}, order = []) {
  return [.../* @__PURE__ */ new Set([...order, ...Object.keys(attributes)])].filter((key) => typeof key === "string" && key !== "attrs" && Object.prototype.hasOwnProperty.call(attributes, key));
}
var KNOWN_KEYS = /* @__PURE__ */ new Set([
  "label",
  "name",
  "type",
  "priority",
  "category",
  "description",
  "required",
  "control",
  "options",
  "labels",
  "attrs",
  "if",
  "validation",
  "divi"
]);
function extractControlType(controlValue) {
  if (typeof controlValue === "string") {
    const trimmed = controlValue.trim();
    if (trimmed.startsWith("{")) {
      try {
        return JSON.parse(trimmed)?.type || "";
      } catch {
        return "";
      }
    }
    return trimmed;
  }
  if (controlValue && typeof controlValue === "object") {
    return controlValue.type || "";
  }
  return "";
}
function resolveDiviTypeForControl(controlValue) {
  const controlType = extractControlType(controlValue);
  const target = builder_default.controlToDiviType?.[controlType];
  if (!target) return null;
  const diviOptions = builder_default.fields?.diviType?.options || [];
  const exists = diviOptions.some(
    (opt) => typeof opt === "string" ? opt === target : opt?.value === target
  );
  return exists ? target : null;
}
function isBooleanDefaultField(form) {
  return extractControlType(form.control) === "boolean";
}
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
function parseSmartValue(raw) {
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  if (trimmed === "true" || trimmed === "false" || trimmed === "null" || /^-?\d+(\.\d+)?$/.test(trimmed) || trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return raw;
    }
  }
  return raw;
}
function formatSmartValue(value) {
  if (value === void 0) return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}
function formatClassnames(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.some((item) => typeof item !== "string") ? JSON.stringify(value, null, 2) : value.join("\n");
  }
  return "";
}
function parseAttrsFields(classnamesText, idText, styleText, labelPrefix = "attrs") {
  const out = {};
  const text = classnamesText.trim();
  if (/^\[\s*[\{"\]]/.test(text)) {
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      throw new Error(`${labelPrefix}.classnames must be a JSON array.`);
    }
    out.classnames = parsed;
  } else {
    const lines = classnamesText.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.length === 1) out.classnames = lines[0];
    else if (lines.length > 1) out.classnames = lines;
  }
  if (idText.trim() !== "") {
    out.id = idText.trim();
  }
  if (styleText.trim() !== "") {
    const parsedStyle = JSON.parse(styleText);
    if (!parsedStyle || typeof parsedStyle !== "object" || Array.isArray(parsedStyle)) {
      throw new Error(`${labelPrefix}.style must be a valid JSON object.`);
    }
    out.style = parsedStyle;
  }
  return Object.keys(out).length > 0 ? out : null;
}
function createEmptyForm(defaultCategory = builder_default.panel?.defaultCategory || "General", defaultPriority = "") {
  const f = builder_default.fields || {};
  return {
    key: "",
    label: "",
    type: f.type?.default ?? "string",
    priority: defaultPriority !== "" && defaultPriority !== null && defaultPriority !== void 0 ? String(defaultPriority) : "",
    category: defaultCategory,
    description: "",
    attrRequired: false,
    control: f.control?.default ?? "",
    defaultValueText: "",
    optionsText: "",
    labelsText: "",
    attrsClassnamesText: "",
    attrsId: "",
    attrsStyleText: "",
    ifArg: "",
    ifOperator: f.ifOperator?.default ?? "eq",
    ifValueText: "",
    validationType: f.validationType?.default ?? "",
    validationDomain: "",
    allowRelative: false,
    required: false,
    itemField: "",
    diviType: f.diviType?.default ?? "",
    diviGroup: "",
    diviD4Name: "",
    diviD4Expand: "",
    extraDiviFields: {},
    extraFields: {}
  };
}
function createNewAttributeForm(defaultCategory, attributes = {}) {
  const priority = String(Object.keys(attributes).filter((key) => key !== "attrs").length + 1);
  return createEmptyForm(defaultCategory, priority);
}
function rootAttrsToForm(rootAttrs, defaultCategory) {
  const base = createEmptyForm(defaultCategory);
  const a = rootAttrs && typeof rootAttrs === "object" ? rootAttrs : {};
  return {
    ...base,
    key: ROOT_ATTRS_KEY,
    label: "Root HTML Attributes",
    attrsClassnamesText: formatClassnames(a.classnames),
    attrsId: typeof a.id === "string" ? a.id : "",
    attrsStyleText: a.style ? JSON.stringify(a.style, null, 2) : ""
  };
}
function formToRootAttrs(form) {
  return parseAttrsFields(
    form.attrsClassnamesText,
    form.attrsId,
    form.attrsStyleText,
    "attrs"
  );
}
function attributeToForm(attrKey, def, defaultValue) {
  const f = builder_default.fields || {};
  const op = def.if && typeof def.if === "object" ? Object.keys(def.if).find((k) => k !== "arg") || f.ifOperator?.default || "eq" : f.ifOperator?.default || "eq";
  const v = def.validation || {};
  const d = def.divi && typeof def.divi === "object" ? def.divi : {};
  const a = def.attrs && typeof def.attrs === "object" ? def.attrs : {};
  let diviD4Name = "";
  let diviD4Expand = "";
  if (typeof d.d4 === "string") {
    diviD4Name = d.d4;
  } else if (Array.isArray(d.d4)) {
    diviD4Name = d.d4.join(", ");
  } else if (d.d4 && typeof d.d4 === "object") {
    diviD4Name = d.d4.name || "";
    diviD4Expand = d.d4.expand || "";
  }
  const extraDiviFields = {};
  for (const [k, val] of Object.entries(d)) {
    if (k !== "type" && k !== "group" && k !== "d4") {
      extraDiviFields[k] = val;
    }
  }
  const extraFields = {};
  for (const [k, val] of Object.entries(def)) {
    if (!KNOWN_KEYS.has(k)) {
      extraFields[k] = val;
    }
  }
  const rawLabels = def.control && typeof def.control === "object" && def.control.labels || def.labels;
  const controlValue = typeof def.control === "string" ? def.control : def.control === false ? "false" : def.control && typeof def.control === "object" ? def.control.type || JSON.stringify(def.control) : f.control?.default ?? "";
  return {
    key: attrKey,
    label: def.label || def.name || "",
    type: def.type || f.type?.default || "string",
    priority: def.priority !== void 0 ? String(def.priority) : "",
    category: def.category || "",
    description: def.description || "",
    attrRequired: Boolean(def.required),
    control: controlValue,
    defaultValueText: formatSmartValue(defaultValue),
    optionsText: Array.isArray(def.options) ? def.options.map((opt) => typeof opt === "string" ? opt : JSON.stringify(opt)).join("\n") : "",
    labelsText: rawLabels && typeof rawLabels === "object" ? Object.entries(rawLabels).map(([k, val]) => `${k}: ${val}`).join("\n") : "",
    attrsClassnamesText: formatClassnames(a.classnames),
    attrsId: typeof a.id === "string" ? a.id : "",
    attrsStyleText: a.style ? JSON.stringify(a.style, null, 2) : "",
    ifArg: def.if?.arg || "",
    ifOperator: op,
    ifValueText: def.if ? formatSmartValue(def.if[op]) : "",
    validationType: v.type || "",
    validationDomain: v.domain || "",
    allowRelative: Boolean(v.allowRelative),
    required: Boolean(v.required),
    itemField: v.itemField || "",
    diviType: typeof d.type === "string" ? d.type : "",
    diviGroup: typeof d.group === "string" ? d.group : "",
    diviD4Name,
    diviD4Expand,
    extraDiviFields,
    extraFields
  };
}
function parseDefaultForType(type, raw, controlValue) {
  if (extractControlType(controlValue) === "boolean") {
    return String(raw).trim().toLowerCase() === "true";
  }
  if (type === "boolean") {
    const trimmed = String(raw).trim().toLowerCase();
    if (trimmed === "true") return true;
    if (trimmed === "false") return false;
    throw new Error('Default value for boolean must be "true" or "false".');
  }
  if (type === "number") {
    return raw.trim() === "" ? 0 : Number(raw);
  }
  if (type === "array") {
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error("Default value for array must be a valid JSON array.");
    }
    return parsed;
  }
  if (type === "object") {
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Default value for object must be a valid JSON object.");
    }
    return parsed;
  }
  return raw;
}
function formToPayload(form) {
  const definition = {
    ...form.extraFields,
    label: form.label.trim(),
    type: form.type
  };
  if (form.priority.trim() !== "") definition.priority = Number(form.priority);
  if (form.category.trim() !== "") definition.category = form.category.trim();
  if (form.description.trim() !== "") definition.description = form.description.trim();
  if (form.attrRequired) definition.required = true;
  let parsedControl;
  if (form.control.trim() !== "") {
    const rawCtrl = form.control.trim();
    if (rawCtrl === "false") {
      parsedControl = false;
    } else if (rawCtrl.startsWith("{")) {
      parsedControl = JSON.parse(rawCtrl);
    } else {
      parsedControl = rawCtrl;
    }
  }
  const optionLines = form.optionsText.split("\n").map((line) => line.trim()).filter(Boolean);
  if (optionLines.length > 0) {
    definition.options = optionLines.map(parseSmartValue);
  }
  const labelLines = form.labelsText.split("\n").map((line) => line.trim()).filter(Boolean);
  let labelsMap = null;
  if (labelLines.length > 0) {
    if (!definition.options) {
      throw new Error("labels requires at least one entry in options.");
    }
    labelsMap = {};
    for (const line of labelLines) {
      const sep = line.indexOf(":");
      if (sep === -1) {
        throw new Error(`Label line "${line}" must use "value: Display Label" format.`);
      }
      labelsMap[line.slice(0, sep).trim()] = line.slice(sep + 1).trim();
    }
  }
  if (labelsMap && parsedControl !== false) {
    definition.control = parsedControl && typeof parsedControl === "object" ? { ...parsedControl, labels: labelsMap } : { ...parsedControl ? { type: parsedControl } : {}, labels: labelsMap };
  } else if (parsedControl !== void 0) {
    definition.control = parsedControl;
  }
  const attrAttrs = parseAttrsFields(
    form.attrsClassnamesText,
    form.attrsId,
    form.attrsStyleText
  );
  if (attrAttrs) {
    definition.attrs = attrAttrs;
  }
  if (form.ifArg.trim() !== "") {
    const condValue = form.ifOperator === "truthy" || form.ifOperator === "exists" ? form.ifValueText.trim() !== "false" : parseSmartValue(form.ifValueText);
    definition.if = {
      arg: form.ifArg.trim(),
      [form.ifOperator]: condValue
    };
  }
  const validation = {};
  if (form.validationType) validation.type = form.validationType;
  if (form.validationDomain.trim()) validation.domain = form.validationDomain.trim();
  if (form.allowRelative) validation.allowRelative = true;
  if (form.required) validation.required = true;
  if (form.type === "array" && form.itemField.trim()) {
    validation.itemField = form.itemField.trim();
  }
  if (Object.keys(validation).length > 0) {
    definition.validation = validation;
  }
  const divi = { ...form.extraDiviFields };
  if (form.diviType.trim()) divi.type = form.diviType.trim();
  if (form.diviGroup.trim()) divi.group = form.diviGroup.trim();
  const d4Names = form.diviD4Name.split(",").map((s) => s.trim()).filter(Boolean);
  const d4Expand = form.diviD4Expand.trim();
  if (d4Expand) {
    divi.d4 = {
      ...d4Names[0] ? { name: d4Names[0] } : {},
      expand: d4Expand
    };
  } else if (d4Names.length > 1) {
    divi.d4 = d4Names;
  } else if (d4Names.length === 1) {
    divi.d4 = d4Names[0];
  }
  if (Object.keys(divi).length > 0) {
    definition.divi = divi;
  }
  return {
    key: form.key.trim(),
    definition,
    defaultValue: parseDefaultForType(form.type, form.defaultValueText, form.control)
  };
}

// src/utils/buildArgTypes.js
var getAttributeEntries = (attributes = {}) => Object.entries(attributes).filter(([key]) => key !== "attrs");
var sortByPriority = (entries) => [...entries].sort(
  ([, a], [, b]) => (a?.priority ?? Number.MAX_SAFE_INTEGER) - (b?.priority ?? Number.MAX_SAFE_INTEGER)
);
var buildCategoryPrefixMap = (attributes = {}) => {
  const minPriorityByCategory = /* @__PURE__ */ new Map();
  getAttributeEntries(attributes).forEach(([, config]) => {
    if (!config?.category || typeof config.priority !== "number" || config.priority <= 0) {
      return;
    }
    const current = minPriorityByCategory.get(config.category);
    if (current === void 0 || config.priority < current) {
      minPriorityByCategory.set(config.category, config.priority);
    }
  });
  const prefixMap = /* @__PURE__ */ new Map();
  minPriorityByCategory.forEach((priority, category) => {
    prefixMap.set(category, "\u200B".repeat(priority));
  });
  return prefixMap;
};
function applyPriorityOrder(rawArgTypes, rawArgs = {}) {
  const sortedEntries = sortByPriority(Object.entries(rawArgTypes));
  const argTypes = Object.fromEntries(sortedEntries);
  const args = {};
  for (const [key] of sortedEntries) {
    if (Object.prototype.hasOwnProperty.call(rawArgs, key)) {
      args[key] = rawArgs[key];
    }
  }
  for (const [key, value] of Object.entries(rawArgs)) {
    if (!Object.prototype.hasOwnProperty.call(args, key)) {
      args[key] = value;
    }
  }
  return { argTypes, args };
}
var buildArgTypes = (attributes = {}, defaultAttributes = {}) => {
  const rawArgTypes = {};
  const categoryPrefixes = buildCategoryPrefixMap(attributes);
  sortByPriority(getAttributeEntries(attributes)).forEach(([key, config]) => {
    let resolvedIf = config.if;
    if (config.if && "includes" in config.if) {
      const targetArg = config.if.arg;
      const targetValue = config.if.includes;
      const mirrorKey = `__${targetArg}_includes_${String(targetValue)}`;
      rawArgTypes[mirrorKey] = {
        priority: config.priority,
        control: false,
        table: { disable: true }
      };
      resolvedIf = { arg: mirrorKey, truthy: true };
    }
    const categoryPrefix = config.category ? categoryPrefixes.get(config.category) || "" : "";
    const entry = {
      name: config.label ?? config.name,
      description: config.description,
      ...config.priority !== void 0 && { priority: config.priority },
      ...config.validation && { validation: config.validation },
      ...resolvedIf && { if: resolvedIf },
      table: {
        category: config.category ? `${categoryPrefix}${config.category}` : config.category,
        defaultValue: {
          summary: typeof defaultAttributes[key] === "string" ? defaultAttributes[key] : JSON.stringify(defaultAttributes[key])
        }
      }
    };
    if (config.control === false) {
      entry.control = false;
      if (config.options) {
        entry.options = config.options;
      }
    } else if (config.options) {
      entry.options = config.options;
      if (config.control && typeof config.control === "object") {
        entry.control = {
          type: config.control.type || "select",
          ...config.control,
          ...config.labels && !config.control.labels && { labels: config.labels }
        };
      } else {
        entry.control = {
          type: config.control || "select",
          ...config.labels && { labels: config.labels }
        };
      }
    } else {
      if (config.type !== void 0) {
        entry.type = {
          name: config.type,
          required: config.required ?? false
        };
      }
      if (config.control) {
        entry.control = config.control;
      } else if (config.type === "array" || config.type === "object") {
        entry.control = "object";
      } else if (config.type === "boolean") {
        entry.control = "boolean";
      } else if (config.type === "number") {
        entry.control = "number";
      } else if (config.type === "string") {
        entry.control = "text";
      }
    }
    rawArgTypes[key] = entry;
  });
  return applyPriorityOrder(rawArgTypes).argTypes;
};

// src/addons/attribute-builder/controlsPreview.js
var previews = /* @__PURE__ */ new Map();
var hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
async function saveControlsStory(api, saveStory) {
  const story = api.getCurrentStoryData();
  if (story?.type !== "story") throw new Error("Saving Controls requires the current story.");
  const clearedColors = Object.fromEntries(Object.entries(story.initialArgs || {}).filter(([key, value]) => {
    const control = story.argTypes?.[key]?.control;
    const type = typeof control === "string" ? control : control?.type;
    return type === "color" && typeof value === "string" && value !== "" && story.args?.[key] === void 0;
  }).map(([key]) => [key, ""]));
  if (Object.keys(clearedColors).length) {
    try {
      await api.updateStory(story.id, { args: { ...story.args, ...clearedColors } });
      api.updateStoryArgs(story, clearedColors);
    } catch (error) {
      console.error("Unable to persist cleared color controls:", error);
      throw error;
    }
  }
  return saveStory();
}
function normalizedArgType(key, argType, original = {}) {
  const preserved = { ...original };
  for (const field of ["name", "description", "priority", "validation", "if", "type", "control", "options"]) {
    delete preserved[field];
  }
  const control = typeof argType.control === "string" ? { type: argType.control, disable: false } : argType.control && typeof argType.control === "object" && !hasOwn(argType.control, "disable") ? { ...argType.control, disable: false } : argType.control;
  return {
    ...preserved,
    ...argType,
    name: argType.name || key,
    ...control !== void 0 && { control },
    table: { ...original.table, ...argType.table, category: argType.table?.category ?? "" }
  };
}
function updateControlsPreview({
  api,
  storyId,
  owner,
  attributes,
  defaults,
  selectedKey,
  payload,
  previewDefault
}) {
  const story = api.getCurrentStoryData();
  if (!story || story.type !== "story" || story.id !== storyId || story.refId) {
    throw new Error("Controls preview requires the current local story.");
  }
  const { key, definition, defaultValue } = payload;
  if (!key || key === "attrs" || key !== selectedKey && hasOwn(attributes, key)) {
    throw new Error("Enter an attribute key that is not already in use.");
  }
  let preview = previews.get(storyId);
  const originalArgTypes = preview?.argTypes || story.argTypes || {};
  if (key !== selectedKey && !hasOwn(attributes, key) && hasOwn(originalArgTypes, key)) {
    throw new Error("That key is already used by another story control.");
  }
  if (!preview) {
    preview = {
      owner,
      argTypes: { ...story.argTypes },
      args: {},
      lastKey: null,
      lastDefault: null,
      lastOwner: null
    };
    previews.set(storyId, preview);
  }
  const ownerChanged = preview.owner !== owner;
  preview.owner = owner;
  const draftAttributes = { ...attributes };
  if (selectedKey && selectedKey !== key) delete draftAttributes[selectedKey];
  draftAttributes[key] = definition;
  const draftDefaults = { ...defaults, [key]: defaultValue };
  const originalTypes = buildArgTypes(attributes, defaults);
  const draftTypes = buildArgTypes(draftAttributes, draftDefaults);
  const argTypes = { ...preview.argTypes };
  if (selectedKey && selectedKey !== key) delete argTypes[selectedKey];
  for (const [name, argType] of Object.entries(originalTypes)) {
    if (!hasOwn(attributes, name) && !hasOwn(draftTypes, name)) delete argTypes[name];
    if (name !== selectedKey && name !== key && hasOwn(attributes, name) && argTypes[name]) {
      const oldCategory = argType.table?.category;
      const nextCategory = draftTypes[name]?.table?.category;
      if (argTypes[name].table?.category === oldCategory && oldCategory !== nextCategory) {
        argTypes[name] = { ...argTypes[name], table: { ...argTypes[name].table, category: nextCategory ?? "" } };
      }
    }
  }
  for (const [name, argType] of Object.entries(draftTypes)) {
    if (name === key || !hasOwn(draftAttributes, name)) {
      argTypes[name] = normalizedArgType(name, argType, preview.argTypes[name]);
    }
  }
  const args = story.args || {};
  const updates = {};
  if (ownerChanged) {
    for (const [name, saved] of Object.entries(preview.args)) {
      updates[name] = saved.present ? saved.value : void 0;
    }
    preview.args = {};
  }
  const remember = (name) => {
    if (!hasOwn(preview.args, name)) {
      const value = hasOwn(updates, name) ? updates[name] : args[name];
      preview.args[name] = {
        present: hasOwn(updates, name) ? value !== void 0 : hasOwn(args, name),
        value
      };
    }
  };
  if (preview.lastKey && preview.lastKey !== key && preview.lastKey !== selectedKey && hasOwn(preview.args, preview.lastKey)) {
    const saved = preview.args[preview.lastKey];
    updates[preview.lastKey] = saved.present ? saved.value : void 0;
  }
  const signature = JSON.stringify(defaultValue);
  if ((previewDefault || key !== selectedKey) && (preview.lastKey !== key || preview.lastDefault !== signature || preview.lastOwner !== owner)) {
    remember(key);
    updates[key] = defaultValue;
  }
  for (const [name] of Object.entries(draftTypes)) {
    if (!hasOwn(draftAttributes, name)) {
      const match = name.match(/^__(.+)_includes_(.+)$/);
      if (!match) continue;
      const value = hasOwn(updates, match[1]) ? updates[match[1]] : args[match[1]];
      const included = Array.isArray(value) && value.some((item) => typeof item === "string" ? item === match[2] : item?.platform === match[2]);
      if (args[name] !== included) {
        remember(name);
        updates[name] = included;
      }
    }
  }
  preview.lastKey = key;
  preview.lastDefault = signature;
  preview.lastOwner = owner;
  preview.currentArgTypes = applyPriorityOrder(argTypes).argTypes;
  const result = api.updateStory(storyId, { argTypes: preview.currentArgTypes });
  sendControlsPreview(api, storyId, owner);
  if (Object.keys(updates).length) api.updateStoryArgs(story, updates);
  return result;
}
function clearControlsPreview(api, storyId, owner, { keepChanges = false } = {}) {
  const preview = previews.get(storyId);
  if (!preview || preview.owner !== owner) return;
  previews.delete(storyId);
  if (keepChanges) {
    api.emit(CONTROLS_PREVIEW_EVENT, { storyId, argTypes: null });
    return;
  }
  const result = api.updateStory(storyId, { argTypes: preview.argTypes });
  api.emit(CONTROLS_PREVIEW_EVENT, { storyId, argTypes: null });
  const story = api.getData?.(storyId) || api.getCurrentStoryData();
  if (story?.id === storyId && story.type === "story") {
    const updates = Object.fromEntries(Object.entries(preview.args).map(([name, saved]) => [name, saved.present ? saved.value : void 0]));
    if (Object.keys(updates).length) api.updateStoryArgs(story, updates);
  }
  return result;
}
function sendControlsPreview(api, storyId, owner) {
  const preview = previews.get(storyId);
  if (preview?.owner !== owner || !preview.currentArgTypes) return;
  const argTypes = Object.fromEntries(Object.entries(preview.currentArgTypes).filter(([, argType]) => argType?.validation).map(([key, argType]) => [key, {
    name: argType.name,
    validation: argType.validation,
    table: { disable: argType.table?.disable }
  }]));
  api.emit(CONTROLS_PREVIEW_EVENT, { storyId, argTypes });
}
function refreshControlsPreview(storyId, owner, argTypes) {
  const preview = previews.get(storyId);
  if (preview?.owner === owner && argTypes && typeof argTypes === "object") {
    preview.argTypes = { ...argTypes };
    return true;
  }
  return false;
}

// src/addons/attribute-builder/controlsPreviewPanel.jsx
import React, { useEffect, useState } from "react";
import { addons, types, useStorybookApi } from "storybook/manager-api";
import { jsx } from "react/jsx-runtime";
function ControlsPreviewPanel({ active, renderPanel }) {
  const api = useStorybookApi();
  const storyId = api.getCurrentStoryData()?.id;
  const [, setVersion] = useState(0);
  useEffect(() => {
    const channel = addons.getChannel();
    const refresh = (payload) => {
      if (payload?.storyId === storyId) setVersion((version) => version + 1);
    };
    channel.on(CONTROLS_PREVIEW_EVENT, refresh);
    return () => channel.off(CONTROLS_PREVIEW_EVENT, refresh);
  }, [storyId]);
  const panel = renderPanel({ active });
  if (!React.isValidElement(panel)) return panel;
  const controls = panel.props.children;
  if (!React.isValidElement(controls) || typeof controls.props.saveStory !== "function") return panel;
  return React.cloneElement(panel, void 0, React.cloneElement(controls, {
    saveStory: () => saveControlsStory(api, controls.props.saveStory)
  }));
}
function registerControlsPreviewPanel() {
  const controls = Object.entries(addons.getElements(types.PANEL)).find(([, entry2]) => entry2.paramKey === "controls");
  if (!controls) return;
  const [id, entry] = controls;
  if (typeof entry.render !== "function") {
    console.error("Unable to subscribe Controls to Attribute Builder previews: panel render is unavailable.");
    return;
  }
  addons.add(id, {
    ...entry,
    render: ({ active }) => /* @__PURE__ */ jsx(ControlsPreviewPanel, { active, renderPanel: entry.render })
  });
}

// src/addons/attribute-builder/sections.jsx
import React4 from "react";

// src/utils/classnameRules.js
var RULE_KEYS = /* @__PURE__ */ new Set(["attr", "when", "notWhen", "class", "template"]);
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

// src/addons/shared/ClassnamesEditor.jsx
import React3 from "react";

// src/addons/element-builder/treeModel.js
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

// src/addons/shared/RuleValueInput.jsx
import React2, { useEffect as useEffect2, useState as useState2 } from "react";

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
import { jsx as jsx2, jsxs } from "react/jsx-runtime";
function NumberRuleValue({ value, onChange }) {
  const [draft, setDraft] = useState2(Number.isFinite(value) ? String(value) : "");
  useEffect2(() => {
    if (Number.isFinite(value) && (!draft.trim() || Number(draft) !== value)) {
      setDraft(String(value));
    }
  }, [value]);
  return /* @__PURE__ */ jsx2(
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
            /* @__PURE__ */ jsx2("option", { value: "string", children: "Text" }),
            /* @__PURE__ */ jsx2("option", { value: "number", children: "Number" }),
            /* @__PURE__ */ jsx2("option", { value: "boolean", children: "Boolean" })
          ]
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("label", { children: [
      label,
      " value",
      valueType === "boolean" ? /* @__PURE__ */ jsxs("select", { style: inputStyle, value: String(value), onChange: (e) => onChange(e.target.value === "true"), children: [
        /* @__PURE__ */ jsx2("option", { value: "true", children: "true" }),
        /* @__PURE__ */ jsx2("option", { value: "false", children: "false" })
      ] }) : valueType === "number" ? /* @__PURE__ */ jsx2(NumberRuleValue, { value, onChange }) : /* @__PURE__ */ jsx2("input", { style: inputStyle, value, onChange: (e) => onChange(e.target.value) })
    ] })
  ] });
}

// src/addons/shared/ClassnamesEditor.jsx
import { Fragment, jsx as jsx3, jsxs as jsxs2 } from "react/jsx-runtime";
var itemStyle = { display: "grid", gap: 2 };
function ClassnamesEditor({
  entries,
  onChange,
  attributeKeys = [],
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
                  /* @__PURE__ */ jsx3("option", { value: "static", children: "Static" }),
                  /* @__PURE__ */ jsx3("option", { value: "conditional", children: "Conditional" })
                ]
              }
            )
          ] }),
          !readOnly && /* @__PURE__ */ jsx3("button", { type: "button", "aria-label": `Remove class ${index + 1}`, onClick: () => onChange(entries.filter((_, i) => i !== index)), children: "\xD7" })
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
                  /* @__PURE__ */ jsx3("option", { value: "", children: defaultAttribute ? `Use default (${defaultAttribute})` : "Select an attribute" }),
                  entry.attr && !attributeKeys.includes(entry.attr) && /* @__PURE__ */ jsxs2("option", { value: entry.attr, children: [
                    entry.attr,
                    " (not in attributes)"
                  ] }),
                  attributeKeys.map((key) => /* @__PURE__ */ jsx3("option", { value: key, children: key }, key))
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
                  !getClassRuleOperator(entry) && /* @__PURE__ */ jsx3("option", { value: "", disabled: true, children: "Select an operator" }),
                  /* @__PURE__ */ jsx3("option", { value: "when", children: "Equal to" }),
                  /* @__PURE__ */ jsx3("option", { value: "notWhen", children: "Not equal to" }),
                  getClassRuleOperator(entry) === "both" && /* @__PURE__ */ jsx3("option", { value: "both", disabled: true, children: "Equal and not equal (existing rule)" })
                ]
              }
            )
          ] }),
          ["when", "notWhen"].filter((condition) => Object.hasOwn(entry, condition)).map((condition) => /* @__PURE__ */ jsx3(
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
            /* @__PURE__ */ jsx3(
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
          /* @__PURE__ */ jsx3(
            "input",
            {
              style: inputStyle,
              value: typeof entry === "string" ? entry : JSON.stringify(entry),
              placeholder: staticPlaceholder,
              onChange: (e) => updateEntry(index, () => e.target.value)
            }
          )
        ] }),
        error && /* @__PURE__ */ jsx3("small", { role: "status", style: { color: "#b42318" }, children: error })
      ] }, index);
    }),
    !readOnly && /* @__PURE__ */ jsx3("button", { type: "button", onClick: () => onChange([...entries, ""]), children: "+ Add Class" })
  ] });
}

// src/addons/attribute-builder/sections.jsx
import { Fragment as Fragment2, jsx as jsx4, jsxs as jsxs3 } from "react/jsx-runtime";
var fieldMeta = (name) => builder_default.fields?.[name] || {};
var sectionMeta = (name) => builder_default.sections?.[name] || { enabled: true, legend: name };
var SECTION_FIELDS = {
  core: [
    "key",
    "label",
    "type",
    "priority",
    "category",
    "control",
    "attrRequired",
    "description",
    "defaultValueText"
  ],
  options: ["optionsText", "labelsText"],
  condition: ["ifArg", "ifOperator", "ifValueText"],
  validation: [
    "validationType",
    "validationDomain",
    "allowRelative",
    "required",
    "itemField"
  ],
  divi: ["diviType", "diviGroup", "diviD4Name", "diviD4Expand"],
  attrs: ["attrsClassnamesText", "attrsId", "attrsStyleText"]
};
var DEFAULT_SECTION_BY_FIELD = Object.entries(SECTION_FIELDS).reduce(
  (map, [sectionName, names]) => {
    names.forEach((name) => {
      map[name] = sectionName;
    });
    return map;
  },
  {}
);
function resolveFieldSection(name) {
  const configured = fieldMeta(name).section;
  if (typeof configured === "string" && configured.trim() !== "") {
    return configured.trim();
  }
  return DEFAULT_SECTION_BY_FIELD[name] || "core";
}
function getOrderedSectionFields(sectionName) {
  const jsonKeys = Object.keys(builder_default.fields || {}).filter(
    (name) => resolveFieldSection(name) === sectionName
  );
  const remaining = (SECTION_FIELDS[sectionName] || []).filter(
    (name) => resolveFieldSection(name) === sectionName && !jsonKeys.includes(name)
  );
  const combined = [...jsonKeys, ...remaining];
  return combined.map((name, index) => ({
    name,
    index,
    priority: fieldMeta(name).priority ?? Number.MAX_SAFE_INTEGER
  })).sort((a, b) => a.priority - b.priority || a.index - b.index).map((entry) => entry.name);
}
function renderOptions(name) {
  const options = fieldMeta(name).options || [];
  return options.map((opt) => {
    const value = typeof opt === "string" ? opt : opt.value;
    const text = typeof opt === "string" ? opt : opt.label ?? opt.value;
    return /* @__PURE__ */ jsx4("option", { value, children: text }, value);
  });
}
function FieldHeading({ name, suffix = "", required = false }) {
  const meta = fieldMeta(name);
  const text = `${meta.label || name}${suffix}`;
  const url = meta.docsUrl?.trim();
  const linkLabel = meta.docsLabel?.trim() || "Docs";
  const heading = /* @__PURE__ */ jsxs3("span", { children: [
    required && /* @__PURE__ */ jsxs3(Fragment2, { children: [
      /* @__PURE__ */ jsx4("span", { "aria-hidden": "true", style: { color: "#b42318" }, children: "*" }),
      "\xA0"
    ] }),
    text
  ] });
  if (!url) {
    return heading;
  }
  return /* @__PURE__ */ jsxs3(
    "span",
    {
      style: {
        display: "inline-flex",
        justifyContent: "flex-start",
        alignItems: "baseline",
        gap: 6
      },
      children: [
        heading,
        /* @__PURE__ */ jsx4(
          "a",
          {
            href: url,
            target: "_blank",
            rel: "noopener noreferrer",
            onClick: (e) => e.stopPropagation(),
            style: { fontSize: 11, fontWeight: 400 },
            children: linkLabel
          }
        )
      ]
    }
  );
}
function TargetArgField({ form, update, attrKeys }) {
  const [isCustom, setIsCustom] = React4.useState(false);
  React4.useEffect(() => setIsCustom(false), [form.key]);
  const showCustom = isCustom || form.ifArg !== "" && !attrKeys.includes(form.ifArg);
  const selected = showCustom ? "custom" : form.ifArg ? `key:${form.ifArg}` : "none";
  return /* @__PURE__ */ jsxs3("div", { style: { display: "grid", gap: 4 }, children: [
    /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name: "ifArg" }),
      /* @__PURE__ */ jsxs3(
        "select",
        {
          style: inputStyle,
          value: selected,
          onChange: (e) => {
            const value = e.target.value;
            if (value === "custom") {
              setIsCustom(true);
              update("ifArg", showCustom ? form.ifArg : "");
            } else {
              setIsCustom(false);
              update("ifArg", value === "none" ? "" : value.slice(4));
            }
          },
          children: [
            /* @__PURE__ */ jsx4("option", { value: "none", children: "Select an attribute" }),
            attrKeys.map((key) => /* @__PURE__ */ jsx4("option", { value: `key:${key}`, children: key }, key)),
            /* @__PURE__ */ jsx4("option", { value: "custom", children: "Custom target arg" })
          ]
        }
      )
    ] }),
    showCustom && /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      "Custom target arg",
      /* @__PURE__ */ jsx4(
        "input",
        {
          style: inputStyle,
          value: form.ifArg,
          onChange: (e) => update("ifArg", e.target.value),
          placeholder: fieldMeta("ifArg").placeholder
        }
      )
    ] })
  ] });
}
function AttributeClassnamesField({ form, update, attrKeys = [] }) {
  const isRoot = form.key === ROOT_ATTRS_KEY;
  let classnames;
  try {
    classnames = parseAttrsFields(form.attrsClassnamesText, "", "")?.classnames;
  } catch (error) {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name: "attrsClassnamesText" }),
      /* @__PURE__ */ jsx4("textarea", { style: inputStyle, value: form.attrsClassnamesText, onChange: (e) => update("attrsClassnamesText", e.target.value) }),
      /* @__PURE__ */ jsx4("small", { role: "status", style: { color: "#b42318" }, children: error.message })
    ] });
  }
  const entries = Array.isArray(classnames) ? classnames : classnames ? [classnames] : [];
  return /* @__PURE__ */ jsxs3("div", { style: fieldStyle, children: [
    /* @__PURE__ */ jsx4(FieldHeading, { name: "attrsClassnamesText" }),
    /* @__PURE__ */ jsx4(
      ClassnamesEditor,
      {
        entries,
        onChange: (next) => update("attrsClassnamesText", JSON.stringify(next, null, 2)),
        attributeKeys: attrKeys,
        defaultAttribute: isRoot ? "" : form.key,
        allowAttributeSelection: isRoot,
        staticPlaceholder: "class-name",
        validateEntry: (entry) => {
          const error = validateClassnames([entry], { root: isRoot });
          if (error) return error;
          return isRoot && typeof entry === "object" && !attrKeys.includes(entry.attr) ? `Unknown controlling attribute: "${entry.attr}".` : null;
        }
      }
    )
  ] });
}
function renderField(name, form, update, attrKeys = []) {
  const meta = fieldMeta(name);
  if (Array.isArray(meta.options) && meta.options.length > 0) {
    const optionValues = meta.options.map(
      (opt) => typeof opt === "string" ? opt : opt.value
    );
    const currentValue = form[name] ?? "";
    const hasCustomValue = currentValue !== "" && !optionValues.includes(currentValue);
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name }),
      /* @__PURE__ */ jsxs3(
        "select",
        {
          style: inputStyle,
          value: currentValue,
          onChange: (e) => update(name, e.target.value),
          children: [
            hasCustomValue && /* @__PURE__ */ jsx4("option", { value: currentValue, children: currentValue }),
            renderOptions(name)
          ]
        }
      )
    ] }, name);
  }
  if (name === "key" || name === "label") {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name, suffix: " (required)", required: true }),
      /* @__PURE__ */ jsx4(
        "input",
        {
          style: inputStyle,
          value: form[name],
          onChange: (e) => update(name, e.target.value),
          placeholder: meta.placeholder,
          required: true,
          pattern: ".*\\S.*"
        }
      )
    ] }, name);
  }
  if (name === "priority") {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name }),
      /* @__PURE__ */ jsx4(
        "input",
        {
          style: inputStyle,
          type: "number",
          min: "1",
          value: form.priority,
          onChange: (e) => update("priority", e.target.value),
          placeholder: meta.placeholder
        }
      )
    ] }, name);
  }
  if (name === "attrRequired" || name === "allowRelative" || name === "required") {
    return /* @__PURE__ */ jsxs3(
      "label",
      {
        style: { display: "flex", alignItems: "center", gap: 4, fontSize: 12 },
        children: [
          /* @__PURE__ */ jsx4(
            "input",
            {
              type: "checkbox",
              checked: form[name],
              onChange: (e) => update(name, e.target.checked)
            }
          ),
          /* @__PURE__ */ jsx4(FieldHeading, { name })
        ]
      },
      name
    );
  }
  if (name === "description") {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name, suffix: " (required)", required: true }),
      /* @__PURE__ */ jsx4(
        "textarea",
        {
          style: inputStyle,
          rows: 2,
          value: form.description,
          onChange: (e) => update("description", e.target.value),
          placeholder: meta.placeholder,
          required: true
        }
      )
    ] }, name);
  }
  if (name === "defaultValueText") {
    if (isBooleanDefaultField(form)) {
      const isTrue = String(form.defaultValueText).trim().toLowerCase() === "true";
      return /* @__PURE__ */ jsxs3("div", { style: fieldStyle, children: [
        /* @__PURE__ */ jsx4(FieldHeading, { name, suffix: " (boolean)" }),
        /* @__PURE__ */ jsxs3(
          "button",
          {
            type: "button",
            role: "switch",
            "aria-checked": isTrue,
            onClick: () => update("defaultValueText", isTrue ? "false" : "true"),
            style: {
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              width: "fit-content",
              padding: "3px 8px 3px 3px",
              borderRadius: 999,
              border: "1px solid #c9d1d9",
              background: isTrue ? "#029cfd" : "#e6ebf1",
              color: isTrue ? "#fff" : "#2e3438",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer"
            },
            children: [
              /* @__PURE__ */ jsx4(
                "span",
                {
                  "aria-hidden": "true",
                  style: {
                    width: 16,
                    height: 16,
                    borderRadius: "50%",
                    background: "#fff",
                    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.2)",
                    transform: isTrue ? "translateX(2px)" : "translateX(0)",
                    transition: "transform 120ms ease"
                  }
                }
              ),
              /* @__PURE__ */ jsx4("span", { children: isTrue ? "True" : "False" })
            ]
          }
        )
      ] }, name);
    }
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(
        FieldHeading,
        {
          name,
          suffix: ` (${form.type === "array" || form.type === "object" ? "JSON" : form.type})`
        }
      ),
      /* @__PURE__ */ jsx4(
        "textarea",
        {
          style: inputStyle,
          rows: 2,
          value: form.defaultValueText,
          onChange: (e) => update("defaultValueText", e.target.value),
          placeholder: form.type === "array" ? "[]" : form.type === "object" ? "{}" : meta.placeholder
        }
      )
    ] }, name);
  }
  if (name === "optionsText" || name === "labelsText") {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name }),
      /* @__PURE__ */ jsx4(
        "textarea",
        {
          style: inputStyle,
          rows: 3,
          value: form[name],
          onChange: (e) => update(name, e.target.value),
          placeholder: meta.placeholder
        }
      )
    ] }, name);
  }
  if (name === "ifArg") {
    return /* @__PURE__ */ jsx4(TargetArgField, { form, update, attrKeys }, name);
  }
  if (name === "ifValueText") {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name }),
      /* @__PURE__ */ jsx4(
        "input",
        {
          style: inputStyle,
          value: form.ifValueText,
          onChange: (e) => update("ifValueText", e.target.value),
          placeholder: form.ifOperator === "truthy" || form.ifOperator === "exists" ? "true (or false)" : meta.placeholder
        }
      )
    ] }, name);
  }
  if (name === "itemField") {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name }),
      /* @__PURE__ */ jsx4(
        "input",
        {
          style: inputStyle,
          value: form.itemField,
          onChange: (e) => update("itemField", e.target.value),
          disabled: form.type !== "array",
          placeholder: meta.placeholder
        }
      )
    ] }, name);
  }
  if (name === "attrsClassnamesText") {
    return /* @__PURE__ */ jsx4(AttributeClassnamesField, { form, update, attrKeys }, `${name}:${form.key}`);
  }
  if (name === "attrsStyleText") {
    return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
      /* @__PURE__ */ jsx4(FieldHeading, { name }),
      /* @__PURE__ */ jsx4(
        "textarea",
        {
          style: { ...inputStyle, fontFamily: "monospace" },
          rows: name === "attrsClassnamesText" ? 3 : 2,
          value: form[name],
          onChange: (e) => update(name, e.target.value),
          placeholder: meta.placeholder
        }
      )
    ] }, name);
  }
  return /* @__PURE__ */ jsxs3("label", { style: fieldStyle, children: [
    /* @__PURE__ */ jsx4(FieldHeading, { name }),
    /* @__PURE__ */ jsx4(
      "input",
      {
        style: inputStyle,
        value: form[name],
        onChange: (e) => update(name, e.target.value),
        placeholder: meta.placeholder
      }
    )
  ] }, name);
}
function SectionFieldset({ sectionName, form, update, attrKeys }) {
  const sec = sectionMeta(sectionName);
  if (!sec.enabled) return null;
  const fields = getOrderedSectionFields(sectionName);
  return /* @__PURE__ */ jsxs3("fieldset", { style: fieldsetStyle, children: [
    /* @__PURE__ */ jsx4("legend", { style: legendStyle, children: sec.legend }),
    fields.map((name) => renderField(name, form, update, attrKeys))
  ] });
}
function CoreControlSection({ form, update }) {
  return /* @__PURE__ */ jsx4(SectionFieldset, { sectionName: "core", form, update });
}
function OptionsAndConditionSection({ form, update, attrKeys }) {
  const optSec = sectionMeta("options");
  const condSec = sectionMeta("condition");
  if (!optSec.enabled && !condSec.enabled) return null;
  return /* @__PURE__ */ jsxs3("div", { style: { display: "grid", gap: 10, width: "100%", minWidth: 0 }, children: [
    /* @__PURE__ */ jsx4(
      SectionFieldset,
      {
        sectionName: "options",
        form,
        update,
        attrKeys
      }
    ),
    /* @__PURE__ */ jsx4(
      SectionFieldset,
      {
        sectionName: "condition",
        form,
        update,
        attrKeys
      }
    )
  ] });
}
function ValidationSection({ form, update }) {
  return /* @__PURE__ */ jsx4(SectionFieldset, { sectionName: "validation", form, update });
}
function DiviMappingSection({ form, update }) {
  return /* @__PURE__ */ jsx4(SectionFieldset, { sectionName: "divi", form, update });
}
function HtmlAttrsSection({ form, update, attrKeys }) {
  return /* @__PURE__ */ jsx4(SectionFieldset, { sectionName: "attrs", form, update, attrKeys });
}

// src/addons/attribute-builder/index.jsx
import { Fragment as Fragment3, jsx as jsx5, jsxs as jsxs4 } from "react/jsx-runtime";
var ADDON_ID = "caweb/attribute-builder";
var PANEL_ID = `${ADDON_ID}/panel`;
var deletedAttributesByDir = /* @__PURE__ */ new Map();
function countAttributes(attributes = {}) {
  if (!attributes || typeof attributes !== "object" || Array.isArray(attributes)) {
    return 0;
  }
  return Object.keys(attributes).filter((k) => k !== "attrs").length;
}
function emitAttributesUpdated(dir, attributes, defaults, order, source) {
  addons2.getChannel().emit(ATTRIBUTES_UPDATED_EVENT, {
    componentDir: dir.trim(),
    attributes: attributes || {},
    defaults,
    order,
    source
  });
}
function observeAttributeUpdates(channel, componentDir, onUpdate) {
  const handleUpdate = (payload) => {
    if (typeof payload?.componentDir !== "string" || payload.componentDir.trim() !== componentDir.trim()) return;
    if (!payload.attributes || typeof payload.attributes !== "object" || Array.isArray(payload.attributes)) return;
    onUpdate(payload.attributes, payload.defaults, payload.order, payload.source);
  };
  channel.on(ATTRIBUTES_UPDATED_EVENT, handleUpdate);
  return () => channel.off(ATTRIBUTES_UPDATED_EVENT, handleUpdate);
}
function AttributeBuilderTitle() {
  const [count, setCount] = useState3(null);
  const baseTitle = builder_default.panel?.title || "Attribute Builder";
  useEffect3(() => {
    const channel = addons2.getChannel();
    const handleSync = (payload) => {
      if (payload && payload.attributes) {
        setCount(countAttributes(payload.attributes));
      }
    };
    channel.on(ATTRIBUTES_LOADED_EVENT, handleSync);
    channel.on(ATTRIBUTES_UPDATED_EVENT, handleSync);
    return () => {
      channel.off(ATTRIBUTES_LOADED_EVENT, handleSync);
      channel.off(ATTRIBUTES_UPDATED_EVENT, handleSync);
    };
  }, []);
  if (count === null) {
    return baseTitle;
  }
  return /* @__PURE__ */ jsxs4("span", { style: { display: "inline-flex", alignItems: "center", gap: 6 }, children: [
    /* @__PURE__ */ jsx5("span", { children: baseTitle }),
    /* @__PURE__ */ jsx5(
      "span",
      {
        style: {
          fontSize: 11,
          fontWeight: 700,
          lineHeight: 1,
          padding: "2px 6px",
          borderRadius: 999,
          background: "rgba(115, 130, 140, 0.16)"
        },
        children: count
      }
    )
  ] });
}
function AttributeBuilderPanel() {
  const api = useStorybookApi2();
  const story = api.getCurrentStoryData();
  const storyId = story?.id || "";
  const storyTitle = story?.title || "";
  const defaultCategory = storyTitle.split("/").pop()?.trim() || builder_default.panel?.defaultCategory || "General";
  const docsUrl = builder_default.panel?.docsUrl?.trim() || "";
  const docsLabel = builder_default.panel?.docsLabel?.trim() || "More info";
  const [componentDir, setComponentDir] = useState3(() => guessDirFromTitle(storyTitle));
  const [existingAttrs, setExistingAttrs] = useState3({});
  const [attributeOrder, setAttributeOrder] = useState3([]);
  const [existingDefaults, setExistingDefaults] = useState3({});
  const [loadedDir, setLoadedDir] = useState3("");
  const [selectedKey, setSelectedKey] = useState3("");
  const [form, setForm] = useState3(() => createNewAttributeForm(defaultCategory));
  const [automaticPriority, setAutomaticPriority] = useState3(true);
  const [isDirty, setIsDirty] = useState3(false);
  const [draftStoryId, setDraftStoryId] = useState3("");
  const [previewDefault, setPreviewDefault] = useState3(false);
  const [previewError, setPreviewError] = useState3("");
  const [previewVersion, setPreviewVersion] = useState3(0);
  const previewOwner = useRef({});
  const instanceId = useRef(`${Date.now()}-${Math.random()}`);
  const loadRequest = useRef(0);
  const [previewTab, setPreviewTab] = useState3("attributes");
  const [status, setStatus] = useState3("");
  const [deletions, setDeletions] = useState3([]);
  const [restoring, setRestoring] = useState3(false);
  const selection = useRef({});
  selection.current = { selectedKey, isDirty, defaultCategory };
  const reconcileSelection = useCallback((attributes, defaults) => {
    const { selectedKey: key, isDirty: dirty, defaultCategory: category } = selection.current;
    if (key && key !== ROOT_ATTRS_KEY && !Object.hasOwn(attributes, key)) {
      setSelectedKey("");
      if (dirty) return `"${key}" was removed; your unsaved edits are available as a new attribute.`;
      setAutomaticPriority(true);
      setForm(createNewAttributeForm(category, attributes));
      return `"${key}" was removed.`;
    }
    if (key && !dirty) {
      setForm(key === ROOT_ATTRS_KEY ? rootAttrsToForm(attributes.attrs, category) : attributeToForm(key, attributes[key], defaults?.[key]));
    }
    return "";
  }, []);
  useEffect3(() => {
    setDeletions(deletedAttributesByDir.get(componentDir.trim()) || []);
  }, [componentDir]);
  useEffect3(() => observeAttributeUpdates(addons2.getChannel(), componentDir, (attributes, defaults, order, source) => {
    if (source === instanceId.current) return;
    loadRequest.current += 1;
    setExistingAttrs(attributes);
    setAttributeOrder(Array.isArray(order) ? order : []);
    if (defaults && typeof defaults === "object" && !Array.isArray(defaults)) {
      setExistingDefaults(defaults);
    }
    setLoadedDir(componentDir.trim());
    const message = reconcileSelection(attributes, defaults);
    if (message) setStatus(message);
    else if (!selection.current.selectedKey) setStatus(`Attributes synchronized for ${componentDir.trim()}.`);
    setDeletions(deletedAttributesByDir.get(componentDir.trim()) || []);
  }), [componentDir, reconcileSelection]);
  useEffect3(() => {
    if (selectedKey || !automaticPriority) return;
    setForm((prev) => {
      const { priority } = createNewAttributeForm(defaultCategory, existingAttrs);
      return priority === prev.priority ? prev : { ...prev, priority };
    });
  }, [selectedKey, automaticPriority, existingAttrs, defaultCategory]);
  const update = useCallback((field, value) => {
    if (field === "priority") setAutomaticPriority(false);
    if (field === "defaultValueText" || field === "type" || field === "control") setPreviewDefault(true);
    setDraftStoryId(storyId);
    setIsDirty(true);
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "control") {
        const mappedDiviType = resolveDiviTypeForControl(value);
        if (mappedDiviType !== null) {
          next.diviType = mappedDiviType;
        }
        if (extractControlType(value) === "boolean") {
          next.defaultValueText = String(prev.defaultValueText).trim().toLowerCase() === "true" ? "true" : "false";
        }
      }
      return next;
    });
  }, [storyId]);
  const loadDirectory = useCallback(async (dir) => {
    const cleanDir = dir.trim();
    if (!cleanDir) {
      setStatus("Enter a directory under src/components or src/semantics.");
      return;
    }
    const request = ++loadRequest.current;
    setLoadedDir("");
    setStatus(`Loading ${cleanDir}...`);
    try {
      const res = await fetch(
        `/__caweb/attributes?componentDir=${encodeURIComponent(cleanDir)}`,
        { cache: "no-store" }
      );
      if (request !== loadRequest.current) return;
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        setStatus(
          "Dev endpoint /__caweb/attributes did not return JSON. Restart Storybook so .storybook/middleware.js loads."
        );
        return;
      }
      const data = await res.json();
      if (request !== loadRequest.current) return;
      if (!res.ok) {
        setStatus(`Error loading: ${data.error}`);
        return;
      }
      const loadedAttrs = data.attributes || {};
      const count = countAttributes(loadedAttrs);
      setExistingAttrs(loadedAttrs);
      setAttributeOrder(Array.isArray(data.order) ? data.order : []);
      setExistingDefaults(data.defaults || {});
      setLoadedDir(cleanDir);
      const selectionMessage = reconcileSelection(loadedAttrs, data.defaults);
      addons2.getChannel().emit(ATTRIBUTES_LOADED_EVENT, {
        componentDir: cleanDir,
        attributes: loadedAttrs
      });
      emitAttributesUpdated(cleanDir, loadedAttrs, data.defaults || {}, data.order, instanceId.current);
      setStatus(
        selectionMessage || `Loaded ${count} attribute(s) from ${cleanDir}. Pick one in the dropdown to edit.`
      );
    } catch (err) {
      if (request === loadRequest.current) setStatus(`Error loading: ${err.message}`);
    }
  }, [reconcileSelection]);
  useEffect3(() => {
    if (!storyTitle) return;
    const guessed = guessDirFromTitle(storyTitle);
    const nextCategory = storyTitle.split("/").pop()?.trim() || builder_default.panel?.defaultCategory || "General";
    setComponentDir(guessed);
    setSelectedKey("");
    setAutomaticPriority(true);
    setIsDirty(false);
    setDraftStoryId("");
    setPreviewDefault(false);
    setForm(createNewAttributeForm(nextCategory));
    loadDirectory(guessed);
  }, [storyId, storyTitle, loadDirectory]);
  useEffect3(() => {
    if (!storyId) return void 0;
    const channel = addons2.getChannel();
    const owner = previewOwner.current;
    const handlePrepared = (prepared) => {
      if (prepared.id !== storyId) return;
      if (refreshControlsPreview(storyId, owner, prepared.argTypes)) {
        setPreviewVersion((version) => version + 1);
      }
    };
    const handlePreviewReady = (payload) => {
      if (payload?.storyId === storyId) sendControlsPreview(api, storyId, owner);
    };
    channel.on(STORY_PREPARED, handlePrepared);
    channel.on(CONTROLS_PREVIEW_READY_EVENT, handlePreviewReady);
    return () => {
      channel.off(STORY_PREPARED, handlePrepared);
      channel.off(CONTROLS_PREVIEW_READY_EVENT, handlePreviewReady);
      try {
        Promise.resolve(clearControlsPreview(api, storyId, owner)).catch((error) => {
          console.error("Unable to restore Controls preview:", error);
        });
      } catch (error) {
        console.error("Unable to restore Controls preview:", error);
      }
    };
  }, [api, storyId]);
  useEffect3(() => {
    if (!storyId) return;
    const owner = previewOwner.current;
    try {
      if (!isDirty || draftStoryId !== storyId || selectedKey === ROOT_ATTRS_KEY || componentDir.trim() !== guessDirFromTitle(storyTitle) || loadedDir !== componentDir.trim()) {
        Promise.resolve(clearControlsPreview(api, storyId, owner)).catch((error) => {
          setPreviewError(error.message);
        });
        setPreviewError(isDirty && draftStoryId === storyId && selectedKey !== ROOT_ATTRS_KEY ? "Load the current story directory to preview Controls." : "");
        return;
      }
      const payload = formToPayload(form);
      Promise.resolve(updateControlsPreview({
        api,
        storyId,
        owner,
        attributes: existingAttrs,
        defaults: existingDefaults,
        selectedKey,
        payload,
        previewDefault
      })).catch((error) => setPreviewError(error.message));
      setPreviewError("");
    } catch (error) {
      setPreviewError(error.message);
    }
  }, [
    api,
    storyId,
    storyTitle,
    componentDir,
    loadedDir,
    existingAttrs,
    existingDefaults,
    selectedKey,
    form,
    isDirty,
    draftStoryId,
    previewDefault,
    previewVersion
  ]);
  function resetForm(attrsSource = existingAttrs, categoryOverride = defaultCategory) {
    setSelectedKey("");
    setAutomaticPriority(true);
    setIsDirty(false);
    setPreviewDefault(false);
    setForm(createNewAttributeForm(categoryOverride, attrsSource));
  }
  function handleSelectAttribute(attrKey) {
    setIsDirty(false);
    setPreviewDefault(false);
    if (attrKey === ROOT_ATTRS_KEY) {
      setSelectedKey(ROOT_ATTRS_KEY);
      setForm(rootAttrsToForm(existingAttrs.attrs, defaultCategory));
      setStatus('Editing root "attrs".');
      return;
    }
    if (!attrKey || !existingAttrs[attrKey]) {
      resetForm();
      return;
    }
    setSelectedKey(attrKey);
    setForm(attributeToForm(attrKey, existingAttrs[attrKey], existingDefaults[attrKey]));
    setStatus(`Editing "${attrKey}".`);
  }
  async function handleMoveSelected(offset) {
    if (!selectedKey || selectedKey === ROOT_ATTRS_KEY) return;
    const keys = getOrderedAttributeKeys(existingAttrs, attributeOrder);
    const fromIndex = keys.indexOf(selectedKey);
    const toIndex = fromIndex + offset;
    if (fromIndex === -1 || toIndex < 0 || toIndex >= keys.length) {
      return;
    }
    const nextOrder = [...keys];
    const [moved] = nextOrder.splice(fromIndex, 1);
    nextOrder.splice(toIndex, 0, moved);
    setStatus(`Moving "${selectedKey}"...`);
    try {
      const res = await fetch("/__caweb/attributes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          componentDir: componentDir.trim(),
          order: nextOrder
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      const nextAttrs = data.attributes || {};
      setExistingAttrs(nextAttrs);
      setAttributeOrder(Array.isArray(data.order) ? data.order : nextOrder);
      setExistingDefaults(data.defaults || {});
      emitAttributesUpdated(componentDir, nextAttrs, data.defaults, data.order, instanceId.current);
      setStatus(`Moved "${selectedKey}" to position ${toIndex + 1} of ${nextOrder.length}.`);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }
  async function handleSubmit(e) {
    e.preventDefault();
    setStatus("Saving...");
    try {
      if (selectedKey === ROOT_ATTRS_KEY) {
        const rootAttrs = formToRootAttrs(form);
        const res2 = await fetch("/__caweb/attributes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            componentDir: componentDir.trim(),
            rootAttrs
          })
        });
        const data2 = await res2.json();
        if (!res2.ok) {
          setStatus(`Error: ${data2.error}`);
          return;
        }
        const nextAttrs2 = data2.attributes || {};
        setExistingAttrs(nextAttrs2);
        setAttributeOrder(Array.isArray(data2.order) ? data2.order : []);
        setExistingDefaults(data2.defaults || {});
        emitAttributesUpdated(componentDir, nextAttrs2, data2.defaults, data2.order, instanceId.current);
        setStatus(
          rootAttrs ? `Saved root "attrs" to ${componentDir}` : `Removed empty root "attrs" from ${componentDir}`
        );
        return;
      }
      const requiredErrors = validateAttributeRequirements(form.key.trim(), form);
      if (requiredErrors.length > 0) {
        setStatus(`Error: ${requiredErrors.join(" ")}`);
        return;
      }
      const payload = formToPayload(form);
      const res = await fetch("/__caweb/attributes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          componentDir: componentDir.trim(),
          previousKey: selectedKey || void 0,
          ...payload
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      const nextAttrs = data.attributes || {};
      const savedPriority = nextAttrs[data.key]?.priority;
      Promise.resolve(clearControlsPreview(api, storyId, previewOwner.current, { keepChanges: true })).catch((error) => setPreviewError(error.message));
      setExistingAttrs(nextAttrs);
      setAttributeOrder(Array.isArray(data.order) ? data.order : []);
      setExistingDefaults(data.defaults || {});
      setSelectedKey(data.key);
      setIsDirty(false);
      setPreviewDefault(false);
      if (savedPriority !== void 0) {
        setForm((prev) => ({ ...prev, key: data.key, priority: String(savedPriority) }));
      }
      emitAttributesUpdated(componentDir, nextAttrs, data.defaults, data.order, instanceId.current);
      setStatus(`Saved "${data.key}" to ${componentDir}`);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }
  async function handleDelete() {
    if (!selectedKey) return;
    setStatus(`Removing "${selectedKey}"...`);
    try {
      const dir = componentDir.trim();
      const res = await fetch("/__caweb/attributes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ componentDir: dir, key: selectedKey === ROOT_ATTRS_KEY ? "attrs" : selectedKey })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      const nextAttrs = data.attributes || {};
      if (data.restoreToken) {
        const history = [...deletedAttributesByDir.get(dir) || [], { key: selectedKey === ROOT_ATTRS_KEY ? "attrs" : selectedKey, token: data.restoreToken }];
        deletedAttributesByDir.set(dir, history);
        setDeletions(history);
      }
      setExistingAttrs(nextAttrs);
      setAttributeOrder(Array.isArray(data.order) ? data.order : []);
      setExistingDefaults(data.defaults || {});
      emitAttributesUpdated(dir, nextAttrs, data.defaults, data.order, instanceId.current);
      resetForm(nextAttrs);
      const storyCount = data.updatedStories?.length || 0;
      setStatus(`Removed "${selectedKey}" from ${dir} and updated ${storyCount} stor${storyCount === 1 ? "y" : "ies"}.${data.restoreToken ? "" : " Undo unavailable; restart Storybook."}`);
    } catch (error) {
      setStatus(`Error: ${error.message}`);
    }
  }
  async function handleUndoDelete() {
    const dir = componentDir.trim();
    const deleted = deletions.at(-1);
    if (!deleted || restoring) return;
    setRestoring(true);
    try {
      const res = await fetch("/__caweb/attributes/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ componentDir: dir, restoreToken: deleted.token })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Undo error: ${data.error}`);
        return;
      }
      const history = (deletedAttributesByDir.get(dir) || []).filter((entry) => entry.token !== deleted.token);
      deletedAttributesByDir.set(dir, history);
      setDeletions(history);
      setExistingAttrs(data.attributes);
      setAttributeOrder(data.order);
      setExistingDefaults(data.defaults);
      emitAttributesUpdated(dir, data.attributes, data.defaults, data.order, instanceId.current);
      setStatus(`Restored "${deleted.key}" and its story overrides.`);
    } catch (error) {
      setStatus(`Undo error: ${error.message}`);
    } finally {
      setRestoring(false);
    }
  }
  async function handleGenerateSchema() {
    setStatus("Regenerating attributes schema...");
    const res = await fetch("/__caweb/schema", { method: "POST" });
    const data = await res.json();
    setStatus(
      res.ok ? `Schema updated. ${data.output || ""}`.trim() : `Schema error: ${data.error}`
    );
  }
  const isEditingRootAttrs = selectedKey === ROOT_ATTRS_KEY;
  const attrKeys = getOrderedAttributeKeys(existingAttrs, attributeOrder);
  const selectedIndex = attrKeys.indexOf(selectedKey);
  let previewText = "";
  try {
    if (isEditingRootAttrs) {
      const rootAttrs = formToRootAttrs(form);
      const previewRoot = rootAttrs ? { attrs: rootAttrs } : {};
      previewText = JSON.stringify(
        previewTab === "defaults" ? existingDefaults : previewRoot,
        null,
        2
      );
    } else {
      const { key, definition, defaultValue } = formToPayload(form);
      const previewKey = key || "attributeKey";
      previewText = JSON.stringify(
        previewTab === "defaults" ? { [previewKey]: defaultValue } : { [previewKey]: definition },
        null,
        2
      );
    }
  } catch (err) {
    previewText = `// ${err.message}`;
  }
  return /* @__PURE__ */ jsxs4("form", { onSubmit: handleSubmit, style: formStyle, children: [
    /* @__PURE__ */ jsxs4(
      "div",
      {
        style: {
          gridColumn: "1 / -1",
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
          width: "100%"
        },
        children: [
          /* @__PURE__ */ jsx5("button", { type: "submit", children: isEditingRootAttrs ? 'Save Root "attrs"' : selectedKey ? `Update "${selectedKey}"` : "Add Attribute" }),
          /* @__PURE__ */ jsx5("button", { type: "button", onClick: () => resetForm(), children: "Clear" }),
          /* @__PURE__ */ jsx5("button", { type: "button", onClick: handleUndoDelete, disabled: !deletions.length || restoring, children: "Undo Delete" }),
          /* @__PURE__ */ jsx5("button", { type: "button", onClick: handleGenerateSchema, children: "Regenerate Schema" }),
          docsUrl && /* @__PURE__ */ jsx5(
            "a",
            {
              href: docsUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              style: { fontSize: 12, marginLeft: "auto" },
              children: docsLabel
            }
          ),
          status && /* @__PURE__ */ jsx5("small", { style: { width: "100%" }, children: status }),
          previewError && /* @__PURE__ */ jsxs4("small", { role: "status", style: { width: "100%", color: "#b42318" }, children: [
            "Controls preview: ",
            previewError
          ] })
        ]
      }
    ),
    /* @__PURE__ */ jsxs4("fieldset", { style: { ...fieldsetStyle, gridColumn: "1 / -1" }, children: [
      /* @__PURE__ */ jsx5("legend", { style: legendStyle, children: "Target & Existing Attribute" }),
      /* @__PURE__ */ jsxs4("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", width: "100%" }, children: [
        /* @__PURE__ */ jsx5(
          "input",
          {
            style: { ...inputStyle, width: "auto", flex: "1 1 220px", minWidth: 0 },
            value: componentDir,
            onChange: (e) => setComponentDir(e.target.value),
            placeholder: builder_default.panel?.defaultDir || "src/components/example",
            required: true
          }
        ),
        /* @__PURE__ */ jsx5("button", { type: "button", onClick: () => loadDirectory(componentDir), children: "Load" }),
        /* @__PURE__ */ jsxs4(
          "select",
          {
            style: { ...inputStyle, width: "auto", flex: "1 1 180px", minWidth: 0 },
            value: selectedKey,
            onChange: (e) => handleSelectAttribute(e.target.value),
            children: [
              /* @__PURE__ */ jsxs4("option", { value: "", children: [
                "+ New attribute (",
                attrKeys.length,
                " loaded)"
              ] }),
              /* @__PURE__ */ jsx5("option", { value: ROOT_ATTRS_KEY, children: "Edit: root attrs (component root)" }),
              attrKeys.map((k) => /* @__PURE__ */ jsxs4("option", { value: k, children: [
                "Edit: ",
                k
              ] }, k))
            ]
          }
        ),
        selectedKey && /* @__PURE__ */ jsxs4(Fragment3, { children: [
          /* @__PURE__ */ jsx5(
            "button",
            {
              type: "button",
              title: "Move attribute earlier",
              disabled: isEditingRootAttrs || selectedIndex <= 0,
              onClick: () => handleMoveSelected(-1),
              children: "\u2191"
            }
          ),
          /* @__PURE__ */ jsx5(
            "button",
            {
              type: "button",
              title: "Move attribute later",
              disabled: isEditingRootAttrs || selectedIndex === -1 || selectedIndex >= attrKeys.length - 1,
              onClick: () => handleMoveSelected(1),
              children: "\u2193"
            }
          ),
          /* @__PURE__ */ jsx5("button", { type: "button", onClick: handleDelete, children: "Delete" })
        ] })
      ] })
    ] }),
    isEditingRootAttrs ? /* @__PURE__ */ jsx5(HtmlAttrsSection, { form, update, attrKeys }) : /* @__PURE__ */ jsxs4(Fragment3, { children: [
      /* @__PURE__ */ jsx5(CoreControlSection, { form, update }),
      /* @__PURE__ */ jsx5(OptionsAndConditionSection, { form, update, attrKeys }),
      /* @__PURE__ */ jsx5(ValidationSection, { form, update }),
      /* @__PURE__ */ jsx5(DiviMappingSection, { form, update }),
      /* @__PURE__ */ jsx5(HtmlAttrsSection, { form, update, attrKeys })
    ] }),
    /* @__PURE__ */ jsxs4(
      "fieldset",
      {
        style: {
          ...fieldsetStyle,
          gridColumn: "1 / -1",
          minWidth: 0,
          display: "flex",
          flexDirection: "column"
        },
        children: [
          /* @__PURE__ */ jsx5("legend", { style: legendStyle, children: "Generated Output Preview" }),
          /* @__PURE__ */ jsxs4("div", { style: previewTabsStyle, children: [
            /* @__PURE__ */ jsx5(
              "button",
              {
                type: "button",
                onClick: () => setPreviewTab("attributes"),
                style: previewTabButtonStyle(previewTab === "attributes"),
                children: "attributes.json"
              }
            ),
            /* @__PURE__ */ jsx5(
              "button",
              {
                type: "button",
                onClick: () => setPreviewTab("defaults"),
                style: previewTabButtonStyle(previewTab === "defaults"),
                children: "default-attributes.json"
              }
            )
          ] }),
          /* @__PURE__ */ jsx5("pre", { style: previewPreStyle, children: previewText })
        ]
      }
    )
  ] });
}
addons2.register(ADDON_ID, () => {
  registerControlsPreviewPanel();
  addons2.add(PANEL_ID, {
    type: types2.PANEL,
    title: () => /* @__PURE__ */ jsx5(AttributeBuilderTitle, {}),
    render: ({ active }) => active ? /* @__PURE__ */ jsx5(AttributeBuilderPanel, {}) : null
  });
});
export {
  ATTRIBUTES_LOADED_EVENT,
  ATTRIBUTES_UPDATED_EVENT
};

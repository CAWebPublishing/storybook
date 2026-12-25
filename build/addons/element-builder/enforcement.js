import {
  validateClassnames,
  validateElementClassnames,
  validateVisibilityRule
} from "../../utils/classnameRules.js";
const RESERVED_HTML_ATTRS = /* @__PURE__ */ new Set([
  "class",
  "classname",
  "id",
  "style",
  "data-bind",
  "data-tag-bind"
]);
const VALID_TAG_RE = /^[a-z][a-z0-9-]*$/;
const VALID_ATTR_NAME_RE = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/;
const VOID_TAGS = /* @__PURE__ */ new Set([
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
const CONTENT_CONTROLS = /* @__PURE__ */ new Map([
  ["text", "string"],
  ["color", "string"],
  ["select", "string"],
  ["radio", "string"],
  ["inline-radio", "string"],
  ["number", "number"],
  ["range", "number"]
]);
const NON_CONTENT_CONTROLS = /* @__PURE__ */ new Set([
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
export {
  RESERVED_HTML_ATTRS,
  boundTagExpression,
  getMetadataBindingKey,
  previewableElements,
  resolveTagName,
  sanitizeNodesForSave,
  validateBindings,
  validateClassnames,
  validateElementClassnames,
  validateHtmlAttrName,
  validateNode,
  validateVisibilityRule
};

// src/preview.js
import { addons as addons3, useArgs, useEffect as useEffect3, useState as useState2 } from "storybook/preview-api";

// src/addons/element-builder/livePreviewDecorator.jsx
import React from "react";
import { addons, useEffect, useState } from "storybook/preview-api";

// src/utils/interpolation.js
var INTERPOLATION_RE = /\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}/g;
function interpolateWithArgs(rawVal, args = {}) {
  const str = String(rawVal ?? "");
  return str.replace(
    INTERPOLATION_RE,
    (_, key) => args && args[key] !== void 0 && args[key] !== null ? String(args[key]) : ""
  );
}

// src/utils/classnameRules.js
var has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
function matchesCondition(rule, values = {}, attributeKey = null) {
  const value = values[rule.attr ?? attributeKey];
  return value !== void 0 && value !== null && (!has(rule, "when") || value === rule.when) && (!has(rule, "notWhen") || value !== rule.notWhen);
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
function getMetadataBindingKey(node) {
  const explicit = typeof node?.metadataBind === "string" ? node.metadataBind.trim() : "";
  return explicit || (typeof node?.bind === "string" ? node.bind.trim() : "");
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
function toReactAttrName(name) {
  const lower = name.trim().toLowerCase();
  return REACT_ATTR_MAP[lower] || name.trim();
}
function resolveLiveHtmlAttrs(htmlAttrs = {}, args = {}) {
  const props = {};
  for (const [rawName, rawVal] of Object.entries(htmlAttrs)) {
    const name = rawName.trim();
    if (!name || validateHtmlAttrName(name)) continue;
    const lower = name.toLowerCase();
    const stringValue = String(rawVal ?? "");
    const singleMatch = stringValue.trim().match(SINGLE_INTERPOLATION_RE);
    let value = typeof rawVal === "string" ? interpolateWithArgs(rawVal, args) : rawVal ?? "";
    if (BOOLEAN_HTML_ATTRS.has(lower)) {
      if (singleMatch) value = Boolean(args[singleMatch[1]]);
      else if (typeof value !== "boolean") {
        const normalized = String(value).trim().toLowerCase();
        if (normalized === "" || normalized === "true") value = true;
        else if (normalized === "false") value = false;
      }
    }
    props[toReactAttrName(name)] = value;
  }
  return props;
}

// src/addons/shared/events.js
var CONTROLS_PREVIEW_EVENT = "caweb/attribute-builder/controls-preview";
var CONTROLS_PREVIEW_READY_EVENT = "caweb/attribute-builder/controls-preview-ready";
var LIVE_PREVIEW_EVENT = "caweb/element-builder/preview";
var LIVE_PREVIEW_CLEAR_EVENT = "caweb/element-builder/preview-clear";
var LIVE_PREVIEW_READY_EVENT = "caweb/element-builder/preview-ready";
var SCSS_PREVIEW_EVENT = "caweb/scss-builder/preview";
var SCSS_PREVIEW_CLEAR_EVENT = "caweb/scss-builder/preview-clear";
var SCSS_PREVIEW_READY_EVENT = "caweb/scss-builder/preview-ready";

// src/addons/element-builder/livePreviewDecorator.jsx
import { Fragment, jsx } from "react/jsx-runtime";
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
function renderLiveNode(node, attributes = {}, values = {}, key = "root", isRoot = false) {
  if (node.visibility && !matchesCondition(node.visibility, values)) return null;
  const tagBindKey = typeof node.tagBind === "string" && node.tagBind.trim() ? node.tagBind.trim() : "";
  const tag = resolveTagName(
    node.tag,
    tagBindKey ? values[tagBindKey] : void 0
  );
  const attrs = node.attrs || {};
  const bindKey = typeof node.bind === "string" && node.bind.trim() ? node.bind.trim() : "";
  const metadataKey = getMetadataBindingKey(node);
  const boundDef = metadataKey && attributes[metadataKey] ? attributes[metadataKey] : null;
  const rootAttrs = isRoot && attributes.attrs && typeof attributes.attrs === "object" ? attributes.attrs : null;
  const classes = [
    ...evaluateClassnames(rootAttrs?.classnames, values),
    ...evaluateClassnames(attrs.classnames, values, node.classBind?.trim() || bindKey || null, { interpolateStatic: true }),
    ...evaluateClassnames(boundDef?.attrs?.classnames, values, metadataKey || null)
  ];
  if (isRoot) {
    for (const [attrKey, def] of Object.entries(attributes)) {
      if (attrKey === "attrs" || attrKey === bindKey || attrKey === metadataKey) continue;
      if (def?.attrs?.classnames) {
        classes.push(...evaluateClassnames(def.attrs.classnames, values, attrKey));
      }
    }
    if (values.className) {
      classes.push(values.className);
    }
  }
  const props = { key, ...resolveLiveHtmlAttrs(node.htmlAttrs, values) };
  const className = classes.filter(Boolean).join(" ");
  if (className) {
    props.className = className;
  }
  const resolvedId = boundDef?.attrs?.id || attrs.id || rootAttrs?.id || "";
  if (resolvedId) {
    props.id = resolvedId;
  }
  const mergedStyle = {
    ...rootAttrs?.style || {},
    ...boundDef?.attrs?.style || {},
    ...attrs.style || {}
  };
  if (Object.keys(mergedStyle).length > 0) {
    props.style = mergedStyle;
  }
  if (VOID_TAGS2.has(tag)) {
    return React.createElement(tag, props);
  }
  const children = Array.isArray(node.children) ? node.children : [];
  const text = interpolateWithArgs(typeof node.text === "string" ? node.text : "", values);
  const inner = [];
  if (bindKey) {
    inner.push(values[bindKey] || text);
  } else if (text) {
    inner.push(text);
  }
  children.forEach((child, idx) => {
    inner.push(
      renderLiveNode(child, attributes, values, child.id || `${key}-${idx}`, false)
    );
  });
  return React.createElement(tag, props, ...inner);
}
function elementBuilderPreviewDecorator(Story, context) {
  const [draft, setDraft] = useState(null);
  useEffect(() => {
    const channel = addons.getChannel();
    const handlePreview = (payload) => {
      if (!payload || payload.storyId !== context.id) return;
      setDraft(payload);
    };
    const handleClear = (payload) => {
      if (payload?.storyId && payload.storyId !== context.id) return;
      setDraft((current) => !payload?.ownerId || current?.ownerId === payload.ownerId ? null : current);
    };
    channel.on(LIVE_PREVIEW_EVENT, handlePreview);
    channel.on(LIVE_PREVIEW_CLEAR_EVENT, handleClear);
    channel.emit(LIVE_PREVIEW_READY_EVENT, { storyId: context.id });
    return () => {
      channel.off(LIVE_PREVIEW_EVENT, handlePreview);
      channel.off(LIVE_PREVIEW_CLEAR_EVENT, handleClear);
    };
  }, [context.id]);
  if (!draft || !Array.isArray(draft.elements) || draft.elements.length === 0) {
    return /* @__PURE__ */ jsx(Story, {});
  }
  const mergedValues = {
    ...draft.args || {},
    ...context.args || {}
  };
  return /* @__PURE__ */ jsx(Fragment, { children: draft.elements.map(
    (node, idx) => renderLiveNode(
      node,
      draft.attributes || {},
      mergedValues,
      node.id || `live-${idx}`,
      idx === 0
    )
  ) });
}

// src/addons/scss-builder/livePreviewDecorator.jsx
import React2 from "react";
import { addons as addons2, useEffect as useEffect2 } from "storybook/preview-api";
import { jsx as jsx2 } from "react/jsx-runtime";
function scssBuilderPreviewDecorator(Story, context) {
  useEffect2(() => {
    const channel = addons2.getChannel();
    let style;
    const originals = /* @__PURE__ */ new Map();
    let stylesheet;
    let owner;
    const restoreOriginals = () => {
      for (const [original, media] of originals) {
        if (media === null) original.removeAttribute("media");
        else original.setAttribute("media", media);
      }
      originals.clear();
    };
    const applyStyles = () => {
      if (!style) return;
      for (const original of document.querySelectorAll("style[data-caweb-main-styles], style[data-caweb-stylesheet]")) {
        if (!original.hasAttribute("data-caweb-main-styles") && original.getAttribute("data-caweb-stylesheet") !== stylesheet) continue;
        if (!originals.has(original)) originals.set(original, original.getAttribute("media"));
        original.setAttribute("media", "not all");
      }
      if (document.head.lastElementChild !== style) document.head.append(style);
    };
    const clear = (payload) => {
      if (payload?.storyId && payload.storyId !== context.id) return;
      if (payload?.ownerId && payload.ownerId !== owner) return;
      style?.remove();
      style = null;
      restoreOriginals();
      stylesheet = null;
      owner = null;
    };
    const show = (payload) => {
      if (payload?.storyId !== context.id || typeof payload.css !== "string") return;
      if (typeof payload.stylesheet !== "string" || !payload.stylesheet || !document.querySelector("style[data-caweb-main-styles]")) {
        channel.emit(SCSS_PREVIEW_CLEAR_EVENT, {
          storyId: context.id,
          error: "The SCSS preview target or main stylesheet was not found. Restart Storybook."
        });
        return;
      }
      if (stylesheet !== payload.stylesheet) restoreOriginals();
      stylesheet = payload.stylesheet;
      if (!style) {
        style = document.createElement("style");
        style.setAttribute("data-caweb-scss-preview", "");
      }
      owner = payload.ownerId;
      style.textContent = payload.css;
      applyStyles();
    };
    const observer = new MutationObserver(applyStyles);
    observer.observe(document.head, { childList: true });
    channel.on(SCSS_PREVIEW_EVENT, show);
    channel.on(SCSS_PREVIEW_CLEAR_EVENT, clear);
    channel.emit(SCSS_PREVIEW_READY_EVENT, { storyId: context.id });
    return () => {
      observer.disconnect();
      channel.off(SCSS_PREVIEW_EVENT, show);
      channel.off(SCSS_PREVIEW_CLEAR_EVENT, clear);
      clear();
    };
  }, [context.id]);
  return /* @__PURE__ */ jsx2(Story, {});
}

// src/preview.js
import { jsx as jsx3 } from "react/jsx-runtime";
var argTypesByStoryId = /* @__PURE__ */ new Map();
var matchesItem = (item, expected) => typeof item === "string" ? item === expected : Boolean(item && typeof item === "object" && item.platform === expected);
var countLeadingZwsp = (str = "") => {
  const match = str.match(/^\u200B+/);
  return match ? match[0].length : Number.MAX_SAFE_INTEGER;
};
var getValidationErrors = (args = {}, argTypes = {}, validateHref) => {
  const errors = {};
  Object.entries(argTypes).forEach(([key, meta]) => {
    const rule = meta?.validation;
    if (!meta?.name || meta?.table?.disable || !rule) {
      return;
    }
    const { itemField, ...hrefOptions } = rule;
    const value = args[key];
    if (itemField && Array.isArray(value)) {
      for (const item of value) {
        if (!item || typeof item !== "object") {
          continue;
        }
        const res = validateHref(item[itemField] ?? "", hrefOptions);
        if (!res.valid) {
          errors[meta.name] = `"${item.label || "Item"}": ${res.reason}`;
          break;
        }
      }
      return;
    }
    if (typeof value === "string" || hrefOptions.required) {
      const res = validateHref(value ?? "", hrefOptions);
      if (!res.valid) {
        errors[meta.name] = res.reason;
      }
    }
  });
  return errors;
};
var syncIncludesDecorator = (Story) => {
  const [args, updateArgs] = useArgs();
  useEffect3(() => {
    const updates = {};
    Object.keys(args).forEach((key) => {
      const match = key.match(/^__(.+)_includes_(.+)$/);
      if (!match) {
        return;
      }
      const [, sourceArg, expectedItem] = match;
      const arr = args[sourceArg];
      const hasItem = Array.isArray(arr) && arr.some((item) => matchesItem(item, expectedItem));
      if (Boolean(args[key]) !== hasItem) {
        updates[key] = hasItem;
      }
    });
    if (Object.keys(updates).length > 0) {
      updateArgs(updates);
    }
  }, [args, updateArgs]);
  return /* @__PURE__ */ jsx3(Story, {});
};
function observeControlsPreview(channel, storyId, onUpdate) {
  const handlePreview = (payload) => {
    if (payload?.storyId === storyId) onUpdate(payload.argTypes);
  };
  channel.on(CONTROLS_PREVIEW_EVENT, handlePreview);
  channel.emit(CONTROLS_PREVIEW_READY_EVENT, { storyId });
  return () => channel.off(CONTROLS_PREVIEW_EVENT, handlePreview);
}
function createValidationDecorator(validateHref) {
  if (typeof validateHref !== "function") throw new Error("A validation callback is required.");
  return (Story, context) => {
    const [args] = useArgs();
    const [draft, setDraft] = useState2(null);
    useEffect3(() => observeControlsPreview(addons3.getChannel(), context.id, (argTypes) => {
      setDraft({ storyId: context.id, argTypes });
    }), [context.id]);
    useEffect3(() => {
      const storyArgTypes = draft?.storyId === context.id && draft.argTypes || argTypesByStoryId.get(context.id) || {};
      const errors = getValidationErrors(args, storyArgTypes, validateHref);
      try {
        window.parent.__CAWEB_CONTROL_ERRORS__ = errors;
        window.parent.dispatchEvent(new CustomEvent("caweb:control-errors"));
      } catch (error) {
        if (error?.name !== "SecurityError") throw error;
        console.warn("Control validation cannot access a cross-origin parent frame.", error);
      }
    }, [args, context.id, draft]);
    return /* @__PURE__ */ jsx3(Story, {});
  };
}
var preview_default = {
  parameters: {
    layout: "fullscreen",
    controls: {
      expanded: true,
      sort: "none"
    },
    docs: {
      controls: {
        sort: "none"
      }
    }
  },
  argTypesEnhancers: [
    (context) => {
      const entries = Object.entries(context.argTypes || {}).sort(
        ([, a], [, b]) => {
          const pa = a?.priority ?? countLeadingZwsp(a?.table?.category);
          const pb = b?.priority ?? countLeadingZwsp(b?.table?.category);
          if (pa !== pb) {
            return pa - pb;
          }
          return (a?.table?.category || "").localeCompare(
            b?.table?.category || ""
          );
        }
      );
      const sorted = Object.fromEntries(entries);
      if (context.id) {
        argTypesByStoryId.set(context.id, sorted);
      }
      return sorted;
    }
  ],
  decorators: [
    syncIncludesDecorator,
    elementBuilderPreviewDecorator,
    scssBuilderPreviewDecorator
  ]
};
export {
  createValidationDecorator,
  preview_default as default
};

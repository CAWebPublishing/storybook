import * as e from "react";

import * as t from "storybook/preview-api";

import * as r from "storybook/internal/csf";

import * as n from "react/jsx-dev-runtime";

var i = [ , t => {
    t.exports = e;
}, e => {
    e.exports = n;
}, (e, t, r) => {
    r.r(t), r.d(t, {
        default: () => o
    });
    var n = r(1), i = r(2);
    function o({icons: e, value: t = "", onChange: r, renderIcon: o, disabled: s = !1, label: a = "Icon picker"}) {
        const [c, l] = (0, n.useState)(""), u = c.trim().toLowerCase(), d = e.filter(e => [ e.name, e.label || "", ...e.tags || [] ].some(e => e.toLowerCase().includes(u))), f = e.find(e => e.name === t);
        return (0, i.jsxDEV)("fieldset", {
            disabled: s,
            style: {
                margin: 0,
                padding: 12,
                border: "1px solid #d9dee3",
                borderRadius: 6,
                minWidth: 0
            },
            children: [ (0, i.jsxDEV)("legend", {
                children: a
            }, void 0, !1), (0, i.jsxDEV)("label", {
                style: {
                    display: "grid",
                    gap: 4
                },
                children: [ "Search icons", (0, i.jsxDEV)("input", {
                    type: "search",
                    value: c,
                    onChange: e => l(e.target.value)
                }, void 0, !1) ]
            }, void 0, !0), (0, i.jsxDEV)("div", {
                style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    margin: "8px 0"
                },
                children: [ (0, i.jsxDEV)("span", {
                    children: [ "Selected: ", f?.label || t || "None" ]
                }, void 0, !0), (0, i.jsxDEV)("button", {
                    type: "button",
                    disabled: s || !t,
                    onClick: () => r(""),
                    children: "Clear icon"
                }, void 0, !1) ]
            }, void 0, !0), (0, i.jsxDEV)("div", {
                style: {
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
                    gap: 8,
                    maxHeight: 320,
                    overflowY: "auto"
                },
                children: d.map(e => (0, i.jsxDEV)("button", {
                    type: "button",
                    "aria-label": e.label || e.name,
                    "aria-pressed": t === e.name,
                    disabled: s,
                    onClick: () => r(e.name),
                    style: {
                        display: "grid",
                        justifyItems: "center",
                        gap: 6,
                        padding: 8,
                        border: t === e.name ? "2px solid #1ea7fd" : "2px solid #d9dee3",
                        borderRadius: 4,
                        background: "transparent",
                        color: "inherit",
                        overflowWrap: "anywhere"
                    },
                    children: [ (0, i.jsxDEV)("span", {
                        "aria-hidden": "true",
                        children: o(e)
                    }, void 0, !1), (0, i.jsxDEV)("span", {
                        children: e.label || e.name
                    }, void 0, !1) ]
                }, e.name, !0))
            }, void 0, !1), (0, i.jsxDEV)("p", {
                role: "status",
                children: d.length ? `${d.length} icons` : e.length ? "No matching icons." : "No icons available."
            }, void 0, !1) ]
        }, void 0, !0);
    }
}, , e => {
    e.exports = t;
}, (e, t, r) => {
    r.r(t), r.d(t, {
        attributeTargetKey: () => o,
        normalizeAttributeTarget: () => i,
        validateProjectValues: () => s
    });
    var n = r(7);
    function i(e) {
        if (!e || "object" != typeof e || Array.isArray(e)) throw new Error("attributeTarget must be an object.");
        if ("project" === e.scope) {
            if (Object.keys(e).some(e => ![ "scope", "namespace" ].includes(e)) || void 0 !== e.namespace && ("string" != typeof e.namespace || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(e.namespace) || [ "constructor", "prototype" ].includes(e.namespace))) throw new Error("A project attribute target requires an optional lowercase namespace, not a component directory.");
            return void 0 === e.namespace ? {
                scope: "project"
            } : {
                scope: "project",
                namespace: e.namespace
            };
        }
        if ("component" === e.scope) {
            if (Object.keys(e).some(e => ![ "scope", "componentDir" ].includes(e)) || "string" != typeof e.componentDir || !e.componentDir.trim() || e.componentDir.includes("\\") || e.componentDir.startsWith("/") || e.componentDir.split("/").some(e => !e || "." === e || ".." === e)) throw new Error("A component attribute target requires a project-relative componentDir.");
            return {
                scope: "component",
                componentDir: e.componentDir
            };
        }
        throw new Error("attributeTarget.scope must be component or project.");
    }
    function o(e) {
        const t = i(e);
        return "project" === t.scope ? `project:${t.namespace ?? ""}` : t.componentDir;
    }
    function s(e, t, {validateHref: r} = {}) {
        for (const [e, r] of Object.entries(t)) {
            if ("attrs" === e) continue;
            const t = (0, n.validateAttributeFields)(r);
            if (t) return `${e}: ${t}`;
        }
        const i = [ {
            values: e,
            definitions: t,
            path: ""
        } ];
        for (;i.length; ) {
            const {values: e, definitions: t, path: o} = i.pop();
            if (!e || "object" != typeof e || Array.isArray(e)) return `${o || "Project values"} must be an object.`;
            for (const r of Object.keys(e)) if ("attrs" === r || !Object.hasOwn(t, r)) return `Unknown project field: ${o ? `${o}.` : ""}${r}.`;
            for (const [s, a] of Object.entries(t)) {
                if ("attrs" === s) continue;
                const c = `${o ? `${o}.` : ""}${s}`, l = e[s], u = a.required || a.validation?.required;
                if (u && (null == l || "string" == typeof l && !l.trim())) return `${c} is required.`;
                if (void 0 === l) continue;
                if (!(0, n.matchesAttributeType)(l, a.type)) return `${c} must have type ${a.type}.`;
                if (Array.isArray(a.options) && (u || "" !== l)) {
                    if ((Array.isArray(l) ? l : [ l ]).some(e => !a.options.some(t => JSON.stringify(t) === JSON.stringify(e)))) return `${c} must be a declared option.`;
                }
                if (a.validation && r) {
                    const {itemField: e, ...t} = a.validation, n = e && Array.isArray(l) ? l.map(t => t?.[e]) : [ l ];
                    for (const e of n) {
                        if ("string" != typeof e && !t.required) continue;
                        const n = r(e ?? "", t);
                        if (!n.valid) return `${c}: ${n.reason}`;
                    }
                }
                const d = (0, n.getAttributeFields)(a, o ? t : null);
                d && ("array" === a.type ? l.forEach((e, t) => i.push({
                    values: e,
                    definitions: d,
                    path: `${c}[${t}]`
                })) : i.push({
                    values: l,
                    definitions: d,
                    path: c
                }));
            }
        }
        return null;
    }
}, (e, t, r) => {
    r.r(t), r.d(t, {
        getAttributeFields: () => o,
        matchesAttributeType: () => i,
        validateAttributeFields: () => s
    });
    var n = r(8);
    function i(e, t) {
        return void 0 === t || ("array" === t ? Array.isArray(e) : "object" === t ? null !== e && "object" == typeof e && !Array.isArray(e) : typeof e === t && ("number" !== t || Number.isFinite(e)));
    }
    function o(e, t) {
        return e.fields ?? (e.recursive ? t : void 0);
    }
    function s(e, t) {
        const r = [ {
            definition: e,
            path: "",
            enclosingFields: null
        } ];
        for (;r.length; ) {
            const {definition: e, path: o, enclosingFields: s} = r.pop();
            if (!e || "object" != typeof e || Array.isArray(e)) return `${o || "Attribute"} must be an object.`;
            if ("icon" === ("string" == typeof e.control ? e.control : e.control?.type) && "string" !== e.type) return `${o || "Attribute"} Icon Picker requires the string data type.`;
            if (void 0 !== e.recursive && ("array" !== e.type || "boolean" != typeof e.recursive)) return `${o} recursive requires an array attribute and a boolean value.`;
            if (e.recursive && (!s || void 0 !== e.fields)) return `${o} recursive must reuse enclosing fields without declaring its own fields.`;
            if (void 0 !== e.defaultValue && !i(e.defaultValue, e.type)) return `${o} defaultValue must have type ${e.type}.`;
            if (void 0 === e.fields) continue;
            if (![ "array", "object" ].includes(e.type) || !e.fields || "object" != typeof e.fields || Array.isArray(e.fields)) return `${o} fields requires an array/object attribute and a field-definition object.`;
            const a = Object.keys(e.fields);
            for (const [i, s] of Object.entries(e.fields)) {
                const c = `${o ? `${o}.` : ""}fields.${i}`;
                if ("attrs" === i) return `${c} is reserved for HTML metadata.`;
                if (!s || "object" != typeof s || Array.isArray(s)) return `${c} must be an attribute definition.`;
                const l = (0, n.validateAttributeRequirements)(i, s)[0] || (void 0 === s.type || [ "string", "number", "boolean", "array", "object" ].includes(s.type) ? "" : "Invalid field data type.") || t?.(i, s, a);
                if (l) return `${c}: ${l}`;
                r.push({
                    definition: s,
                    path: c,
                    enclosingFields: e.fields
                });
            }
        }
        return null;
    }
}, (e, t, r) => {
    function n(e, t) {
        const r = [];
        return "string" == typeof e && e.trim() && "attrs" !== e || r.push("A valid non-reserved attribute key is required."), !t || "object" != typeof t || Array.isArray(t) ? (r.push("Attribute definition must be an object."), r) : ("string" == typeof t.label && t.label.trim() || r.push("label must be a non-empty string."), "string" == typeof t.description && t.description.trim() || r.push("description must be a non-empty string."), r);
    }
    r.r(t), r.d(t, {
        validateAttributeRequirements: () => n
    });
}, (e, t, r) => {
    r.r(t), r.d(t, {
        ATTRIBUTES_LOADED_EVENT: () => i,
        ATTRIBUTES_UPDATED_EVENT: () => n,
        CONTROLS_PREVIEW_EVENT: () => o,
        CONTROLS_PREVIEW_READY_EVENT: () => s,
        ELEMENTS_SAVED_EVENT: () => m,
        FRIENDLY_EDITOR_SAVE_EVENT: () => a,
        FRIENDLY_EDITOR_SAVE_RESULT_EVENT: () => c,
        LIVE_PREVIEW_CLEAR_EVENT: () => p,
        LIVE_PREVIEW_EVENT: () => f,
        LIVE_PREVIEW_READY_EVENT: () => b,
        NESTED_CONTROLS_EVENT: () => y,
        NESTED_CONTROLS_READY_EVENT: () => g,
        PROJECT_VALUES_PERSISTED_EVENT: () => l,
        PROJECT_VALUES_PERSISTED_RESULT_EVENT: () => u,
        PROJECT_VALUES_SAVED_EVENT: () => d,
        SCSS_PREVIEW_CLEAR_EVENT: () => h,
        SCSS_PREVIEW_EVENT: () => E,
        SCSS_PREVIEW_READY_EVENT: () => v
    });
    const n = "caweb/attributes/updated", i = "caweb/attributes/loaded", o = "caweb/attribute-builder/controls-preview", s = "caweb/attribute-builder/controls-preview-ready", a = "caweb/friendly-editor/save", c = "caweb/friendly-editor/save-result", l = "caweb/project-values/persisted", u = "caweb/project-values/persisted-result", d = "caweb/project-values/saved", f = "caweb/element-builder/preview", p = "caweb/element-builder/preview-clear", b = "caweb/element-builder/preview-ready", m = "caweb/element-builder/saved", y = "caweb/element-builder/nested-controls", g = "caweb/element-builder/nested-controls-ready", E = "caweb/scss-builder/preview", h = "caweb/scss-builder/preview-clear", v = "caweb/scss-builder/preview-ready";
}, (e, t, r) => {
    r.r(t), r.d(t, {
        default: () => b
    });
    var n = r(1), i = r(11), o = r(12), s = r(7), a = r(3), c = r(2);
    function l(e) {
        return Object.fromEntries(Object.entries(e).filter(([, e]) => void 0 !== e.defaultValue).map(([e, t]) => [ e, structuredClone(t.defaultValue) ]));
    }
    function u({name: e, value: t, onChange: r, onError: i, idPrefix: o}) {
        const s = JSON.stringify(t, null, 2) ?? "", [a, l] = (0, n.useState)(s), [u, d] = (0, n.useState)("");
        return (0, n.useEffect)(() => {
            l(s), d(""), i(e, "");
        }, [ s ]), (0, n.useEffect)(() => () => i(e, ""), [ e ]), (0, c.jsxDEV)(c.Fragment, {
            children: [ (0, c.jsxDEV)("textarea", {
                className: "form-control",
                id: `${o}-${e}`,
                rows: 5,
                value: a,
                "aria-invalid": !!u,
                onChange: t => {
                    let n;
                    l(t.target.value);
                    try {
                        n = JSON.parse(t.target.value);
                    } catch (t) {
                        const r = `Invalid ${e} JSON: ${t.message}`;
                        return d(r), void i(e, r);
                    }
                    d(""), i(e, ""), r({
                        [e]: n
                    });
                }
            }, void 0, !1), u && (0, c.jsxDEV)("p", {
                className: "text-danger mt-2",
                role: "alert",
                children: u
            }, void 0, !1) ]
        }, void 0, !0);
    }
    function d({items: e, onChange: t, name: r, fields: n, project: i, onError: o, indices: s = [], label: a = "Items", description: u, icons: d, idPrefix: f, itemLabel: b, childLabel: m}) {
        if (!Array.isArray(e)) return (0, c.jsxDEV)("div", {
            className: "mb-3",
            children: [ (0, c.jsxDEV)("p", {
                className: "text-danger",
                children: [ a, " must be an array. Correct them in Controls or reset this list." ]
            }, void 0, !0), (0, c.jsxDEV)("button", {
                type: "button",
                className: "btn btn-outline-secondary",
                onClick: () => t([]),
                children: [ "Reset ", a.toLowerCase() ]
            }, void 0, !0) ]
        }, void 0, !0);
        return (0, c.jsxDEV)("fieldset", {
            className: "mb-3",
            children: [ (0, c.jsxDEV)("legend", {
                className: "h5",
                children: a
            }, void 0, !1), u && (0, c.jsxDEV)("p", {
                className: "form-text",
                children: u
            }, void 0, !1), !e.length && (0, c.jsxDEV)("p", {
                className: "text-muted",
                children: [ "No ", a.toLowerCase(), " yet." ]
            }, void 0, !0), e.map((a, l) => {
                const u = `${r}-${l}`, y = [ ...s, l ], g = y.map(e => e + 1).join("."), E = a && "object" == typeof a && !Array.isArray(a), h = s.length ? m : b;
                return (0, c.jsxDEV)("details", {
                    className: "border rounded p-3 mb-3",
                    children: [ (0, c.jsxDEV)("summary", {
                        className: "h6",
                        children: [ h, " ", g, E && "string" == typeof a.label && a.label.trim() ? `: ${a.label}` : "" ]
                    }, void 0, !0), (0, c.jsxDEV)("div", {
                        className: "mt-3",
                        children: [ E ? (0, c.jsxDEV)(p, {
                            values: a,
                            attributes: n,
                            project: i,
                            prefix: `${u}-`,
                            indices: y,
                            onChange: r => ((r, n) => t(e.map((e, t) => t === r ? {
                                ...e,
                                ...n
                            } : e)))(l, r),
                            onError: o,
                            icons: d,
                            idPrefix: f,
                            itemLabel: b,
                            childLabel: m
                        }, void 0, !1) : (0, c.jsxDEV)("p", {
                            className: "text-danger",
                            children: "This entry must be an object. Correct it in Controls or remove it."
                        }, void 0, !1), (0, c.jsxDEV)("button", {
                            type: "button",
                            className: "btn btn-outline-danger btn-sm",
                            "aria-label": `Remove ${h.toLowerCase()} ${g}`,
                            onClick: () => t(e.filter((e, t) => t !== l)),
                            children: "Remove item"
                        }, void 0, !1) ]
                    }, void 0, !0) ]
                }, u, !0);
            }), (0, c.jsxDEV)("button", {
                type: "button",
                className: "btn btn-outline-primary",
                "aria-label": s.length ? `Add ${m.toLowerCase()} to ${s.map(e => e + 1).join(".")}` : `Add ${b.toLowerCase()}`,
                onClick: () => t([ ...e, l(n) ]),
                children: [ "Add ", (s.length ? m : b).toLowerCase() ]
            }, void 0, !0) ]
        }, void 0, !0);
    }
    function f({name: e, definition: t, config: r, value: n, onChange: i, onError: o, enclosingFields: f, indices: b, project: m, icons: y, idPrefix: g, itemLabel: E, childLabel: h}) {
        const v = "object" == typeof r.control ? r.control : {
            type: r.control
        }, j = v.type, A = `${g}-${e}`, x = r.options || [], V = (0, s.getAttributeFields)(t, f);
        if ("object" === j && V) {
            if ("array" === t.type) return (0, c.jsxDEV)(d, {
                items: void 0 === n ? [] : n,
                name: e,
                fields: V,
                label: t.label,
                description: t.description,
                indices: b,
                project: m,
                onError: o,
                onChange: t => i({
                    [e]: t
                }),
                icons: y,
                idPrefix: g,
                itemLabel: E,
                childLabel: h
            }, void 0, !1);
            if ("object" === t.type) return void 0 === n || n && "object" == typeof n && !Array.isArray(n) ? (0, c.jsxDEV)("fieldset", {
                children: [ (0, c.jsxDEV)("legend", {
                    className: "h5",
                    children: t.label
                }, void 0, !1), (0, c.jsxDEV)(p, {
                    attributes: V,
                    values: n ?? {},
                    prefix: `${e}-`,
                    indices: b,
                    project: m,
                    onError: o,
                    icons: y,
                    idPrefix: g,
                    itemLabel: E,
                    childLabel: h,
                    onChange: t => i({
                        [e]: {
                            ...n,
                            ...t
                        }
                    })
                }, void 0, !1) ]
            }, void 0, !0) : (0, c.jsxDEV)("div", {
                children: [ (0, c.jsxDEV)("p", {
                    className: "text-danger",
                    children: "This value must be an object. Correct it in Controls or reset it."
                }, void 0, !1), (0, c.jsxDEV)("button", {
                    type: "button",
                    onClick: () => i({
                        [e]: l(V)
                    }),
                    children: [ "Reset ", t.label ]
                }, void 0, !0) ]
            }, void 0, !0);
        }
        const _ = e => v.labels?.[String(e)] ?? t.labels?.[String(e)] ?? String(e), $ = (e, t) => JSON.stringify(e) === JSON.stringify(t);
        if ([ "select", "multi-select", "radio", "inline-radio", "check", "inline-check" ].includes(j) && !x.length) return (0, c.jsxDEV)("p", {
            className: "text-danger",
            role: "alert",
            children: "Add choices for this control in Attribute Builder."
        }, void 0, !1);
        if ([ "select", "multi-select" ].includes(j)) {
            const r = "multi-select" === j, o = r && Array.isArray(n) ? x.flatMap((e, t) => n.some(t => $(t, e)) ? [ String(t) ] : []) : x.findIndex(e => $(e, n));
            return (0, c.jsxDEV)("select", {
                className: "form-select",
                id: A,
                multiple: r,
                value: o,
                onChange: t => i({
                    [e]: r ? Array.from(t.target.selectedOptions, e => x[Number(e.value)]) : x[Number(t.target.value)]
                }),
                children: [ !r && (0, c.jsxDEV)("option", {
                    value: -1,
                    disabled: !0 === t.required,
                    children: "Choose an option"
                }, void 0, !1), x.map((e, t) => (0, c.jsxDEV)("option", {
                    value: t,
                    children: _(e)
                }, t, !1)) ]
            }, void 0, !0);
        }
        if ([ "radio", "inline-radio", "check", "inline-check" ].includes(j)) {
            const t = j.endsWith("check");
            return (0, c.jsxDEV)("div", {
                id: A,
                role: "group",
                "aria-labelledby": `${A}-label`,
                children: x.map((r, o) => (0, c.jsxDEV)("div", {
                    className: "form-check" + (j.startsWith("inline-") ? " form-check-inline" : ""),
                    children: [ (0, c.jsxDEV)("input", {
                        className: "form-check-input",
                        id: `${A}-${o}`,
                        name: e,
                        type: t ? "checkbox" : "radio",
                        checked: t ? Array.isArray(n) && n.some(e => $(e, r)) : $(n, r),
                        onChange: o => i({
                            [e]: t ? o.target.checked ? [ ...Array.isArray(n) ? n : [], r ] : (Array.isArray(n) ? n : []).filter(e => !$(e, r)) : r
                        })
                    }, void 0, !1), (0, c.jsxDEV)("label", {
                        className: "form-check-label",
                        htmlFor: `${A}-${o}`,
                        children: _(r)
                    }, void 0, !1) ]
                }, o, !0))
            }, void 0, !1);
        }
        if ("boolean" === j) return (0, c.jsxDEV)("input", {
            className: "form-check-input ms-2",
            id: A,
            type: "checkbox",
            checked: !0 === n,
            onChange: t => i({
                [e]: t.target.checked
            })
        }, void 0, !1);
        if ("object" === j) return (0, c.jsxDEV)(u, {
            name: e,
            value: n,
            onChange: i,
            onError: o,
            idPrefix: g
        }, void 0, !1);
        if ("icon" === j && !y.length) return (0, c.jsxDEV)(c.Fragment, {
            children: [ (0, c.jsxDEV)("label", {
                htmlFor: A,
                className: "form-label",
                children: t.label
            }, void 0, !1), (0, c.jsxDEV)("input", {
                className: "form-control",
                id: A,
                value: n ?? "",
                onChange: t => i({
                    [e]: t.target.value
                })
            }, void 0, !1), (0, c.jsxDEV)("p", {
                className: "form-text",
                children: "Enter an icon name, or use the Icon Picker in Controls."
            }, void 0, !1) ]
        }, void 0, !0);
        if ("icon" === j) return (0, c.jsxDEV)(a.default, {
            icons: y,
            value: n ?? "",
            label: t.label,
            onChange: t => i({
                [e]: t
            }),
            renderIcon: e => (0, c.jsxDEV)("svg", {
                width: "24",
                height: "24",
                viewBox: `0 0 ${e.width} 1024`,
                fill: "currentColor",
                children: e.paths.map((e, t) => (0, c.jsxDEV)("path", {
                    d: e
                }, t, !1))
            }, void 0, !1)
        }, void 0, !1);
        if ("date" === j) {
            const t = "number" == typeof n ? new Date(n) : null, r = t && Number.isFinite(t.getTime()), o = r ? [ `${String(t.getFullYear()).padStart(4, "0")}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`, `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}` ].join("T") : "";
            return (0, c.jsxDEV)(c.Fragment, {
                children: [ (0, c.jsxDEV)("input", {
                    className: "form-control",
                    id: A,
                    type: "datetime-local",
                    value: o,
                    onChange: t => i({
                        [e]: t.target.value ? new Date(t.target.value).getTime() : ""
                    })
                }, void 0, !1), null != n && !r && (0, c.jsxDEV)("p", {
                    className: "text-danger",
                    role: "alert",
                    children: "The current value is not a valid date timestamp."
                }, void 0, !1) ]
            }, void 0, !0);
        }
        if ([ "text", "number", "range", "color" ].includes(j)) {
            const r = "number" === j || "range" === j;
            return (0, c.jsxDEV)(c.Fragment, {
                children: [ (0, c.jsxDEV)("input", {
                    className: "range" === j ? "form-range" : "form-control",
                    id: A,
                    type: r ? j : "text",
                    min: v.min,
                    max: v.max,
                    step: r ? v.step ?? "any" : void 0,
                    value: n ?? "",
                    onChange: t => i({
                        [e]: r ? "" === t.target.value ? "" : Number(t.target.value) : t.target.value
                    })
                }, void 0, !1), "range" === j && (0, c.jsxDEV)("p", {
                    className: "form-text",
                    children: n ?? "Not set"
                }, void 0, !1), "color" === j && (/^#[\da-f]{6}$/i.test(n || "") ? (0, c.jsxDEV)("input", {
                    className: "form-control form-control-color mt-2",
                    type: "color",
                    "aria-label": `${t.label || e} color picker`,
                    value: n,
                    onChange: t => i({
                        [e]: t.target.value
                    })
                }, void 0, !1) : (0, c.jsxDEV)("p", {
                    className: "form-text",
                    children: "Enter a six-digit hexadecimal color to use the color picker."
                }, void 0, !1)) ]
            }, void 0, !0);
        }
        return (0, c.jsxDEV)("p", {
            className: "form-text",
            children: [ "Edit the ", j || "unconfigured", " control in the Controls panel." ]
        }, void 0, !0);
    }
    function p({values: e, attributes: t, project: r, onChange: a, onError: l, prefix: u = "", indices: d = [], icons: p = [], idPrefix: b = "friendly", itemLabel: m = "Item", childLabel: y = "Child item"}) {
        const [g, E] = (0, n.useState)({}), h = (0, o.buildArgTypes)(t, e, r), v = (0, o.buildArgs)(t, e), j = Object.entries(h).filter(([e, r]) => "attrs" !== e && Object.hasOwn(t, e) && !1 !== r.control && (0, i.includeConditionalArg)(r, v, {
            [o.PROJECT_CONDITION_GLOBAL]: !0
        })).map(([n, i]) => {
            const o = t[n], g = e[n], E = o.label || n, h = `${u}${n}`, v = "string" == typeof i.control ? i.control : i.control?.type, j = "object" === v && (0, s.getAttributeFields)(o, u ? t : null), A = j || "icon" === v ? null : [ "radio", "inline-radio", "check", "inline-check", "file" ].includes(v) ? "div" : "label", x = A || "div", V = (0, c.jsxDEV)("div", {
                className: "mb-3",
                children: [ A && (0, c.jsxDEV)(x, {
                    className: "form-label",
                    id: `${b}-${h}-label`,
                    htmlFor: "label" === A ? `${b}-${h}` : void 0,
                    children: [ E, o.required ? " (required)" : "" ]
                }, void 0, !0), (0, c.jsxDEV)(f, {
                    name: h,
                    definition: o,
                    config: i,
                    value: g,
                    enclosingFields: u ? t : null,
                    indices: d,
                    project: r,
                    onChange: e => a({
                        [n]: e[h]
                    }),
                    onError: l,
                    icons: p,
                    idPrefix: b,
                    itemLabel: m,
                    childLabel: y
                }, void 0, !1), o.description && !(j && "array" === o.type) && (0, c.jsxDEV)("p", {
                    className: "form-text",
                    children: o.description
                }, void 0, !1) ]
            }, n, !0);
            return {
                category: u && o.category || "",
                element: V
            };
        }), A = new Map;
        return j.forEach(({category: e, element: t}) => {
            A.has(e) || A.set(e, []), A.get(e).push(t);
        }), (0, c.jsxDEV)(c.Fragment, {
            children: Array.from(A, ([e, t]) => e ? (0, c.jsxDEV)("details", {
                className: "mb-3",
                onToggle: t => {
                    const r = t.currentTarget.open;
                    E(t => ({
                        ...t,
                        [e]: r
                    }));
                },
                children: [ (0, c.jsxDEV)("summary", {
                    children: e
                }, void 0, !1), !0 === g[e] && (0, c.jsxDEV)("div", {
                    className: "mt-3",
                    children: t
                }, void 0, !1) ]
            }, e, !0) : (0, c.jsxDEV)(n.default.Fragment, {
                children: t
            }, e, !1))
        }, void 0, !1);
    }
    function b(e) {
        return (0, c.jsxDEV)(p, {
            ...e
        }, void 0, !1);
    }
}, e => {
    e.exports = r;
}, (e, t, r) => {
    r.r(t), r.d(t, {
        PROJECT_CONDITION_GLOBAL: () => s,
        applyPriorityOrder: () => l,
        buildArgTypes: () => u,
        buildArgs: () => d,
        default: () => f
    });
    var n = r(11), i = r(13), o = r(15);
    const s = "__caweb_project_condition", a = (e = {}) => Object.entries(e).filter(([e]) => "attrs" !== e), c = e => e?.priority ?? e?.table?.category?.match(/^\u200B+/)?.[0].length ?? Number.MAX_SAFE_INTEGER;
    function l(e, t = {}) {
        const r = Object.entries(e), n = new Map;
        for (const [, e] of r) {
            const t = e?.table?.category || "", r = c(e);
            n.set(t, Math.min(n.get(t) ?? Number.MAX_SAFE_INTEGER, r));
        }
        const i = [ ...r ].sort(([, e], [, t]) => {
            const r = e?.table?.category || "", i = t?.table?.category || "";
            return r !== i ? n.get(r) - n.get(i) || r.localeCompare(i) : c(e) - c(t);
        }), o = Object.fromEntries(i), s = {};
        for (const [e] of i) Object.prototype.hasOwnProperty.call(t, e) && (s[e] = t[e]);
        for (const [e, r] of Object.entries(t)) Object.prototype.hasOwnProperty.call(s, e) || (s[e] = r);
        return {
            argTypes: o,
            args: s
        };
    }
    const u = (e = {}, t = {}, r = globalThis.__CAWEB_STORYBOOK_OPTIONS__?.projectAttributes || {}) => {
        const c = {}, u = ((e = {}) => {
            const t = new Map;
            a(e).forEach(([, e]) => {
                if (!e?.category || "number" != typeof e.priority || e.priority <= 0) return;
                const r = t.get(e.category);
                (void 0 === r || e.priority < r) && t.set(e.category, e.priority);
            });
            const r = new Map;
            return t.forEach((e, t) => {
                r.set(t, "​".repeat(e));
            }), r;
        })(e);
        var d;
        return (d = a(e), [ ...d ].sort(([, e], [, t]) => (e?.priority ?? Number.MAX_SAFE_INTEGER) - (t?.priority ?? Number.MAX_SAFE_INTEGER))).forEach(([e, a]) => {
            let l = a.if;
            const d = a.if && (0, i.arrayConditionMirrorKey)(a.if);
            if ("project" === a.if?.source) {
                const {arg: e, source: t, ...c} = a.if, u = (0, o.getProjectValue)(r, e), f = d ? (0, i.matchesArrayControlCondition)(a.if, u) : (0, n.includeConditionalArg)({
                    if: {
                        arg: "value",
                        ...c
                    }
                }, {
                    value: u
                }, {});
                l = {
                    global: s,
                    eq: Boolean(f)
                };
            } else d && (c[d] = {
                priority: a.priority,
                control: !1,
                table: {
                    disable: !0
                }
            }, l = {
                arg: d,
                truthy: !0
            });
            const f = a.category && u.get(a.category) || "", p = {
                name: a.label ?? a.name,
                description: a.description,
                ...void 0 !== a.priority && {
                    priority: a.priority
                },
                ...a.validation && {
                    validation: a.validation
                },
                ...l && {
                    if: l
                },
                table: {
                    category: a.category ? `${f}${a.category}` : a.category,
                    defaultValue: {
                        summary: "string" == typeof t[e] ? t[e] : JSON.stringify(t[e])
                    }
                }
            };
            !1 === a.control ? (p.control = !1, a.options && (p.options = a.options)) : a.options ? (p.options = a.options, a.control && "object" == typeof a.control ? p.control = {
                type: a.control.type || "select",
                ...a.control,
                ...a.labels && !a.control.labels && {
                    labels: a.labels
                }
            } : p.control = {
                type: a.control || "select",
                ...a.labels && {
                    labels: a.labels
                }
            }) : (void 0 !== a.type && (p.type = {
                name: a.type,
                required: a.required ?? !1
            }), a.control ? p.control = a.control : "array" === a.type || "object" === a.type ? p.control = "object" : "boolean" === a.type ? p.control = "boolean" : "number" === a.type ? p.control = "number" : "string" === a.type && (p.control = "text")), c[e] = p;
        }), l(c).argTypes;
    }, d = (e = {}, t = {}) => {
        const r = {
            ...t
        }, n = Object.fromEntries(a(e));
        return Object.values(n).forEach(e => {
            const t = e?.if && "project" !== e.if.source && (0, i.arrayConditionMirrorKey)(e.if);
            t && (r[t] = (0, i.matchesArrayControlCondition)(e.if, r[e.if.arg]));
        }), l(n, r).args;
    }, f = u;
}, (e, t, r) => {
    r.r(t), r.d(t, {
        arrayConditionMirrorKey: () => o,
        includesMirrorKey: () => c,
        matchesArrayControlCondition: () => a,
        parseArrayConditionMirror: () => s,
        parseIncludesMirror: () => l
    });
    var n = r(14), i = r(16);
    function o(e) {
        const t = [ "isEmpty", "isNotEmpty", "includes" ].find(t => Object.hasOwn(e, t));
        if (!t) return null;
        if ("includes" === t && "string" == typeof e.includes) return c(e.arg, e.includes);
        return `__cawebArray_${"includes" === t ? "includes" + typeof e.includes : t}_${c(e.arg, e[t])}`;
    }
    function s(e) {
        const t = /^__cawebArray_(isEmpty|isNotEmpty|includesnumber|includesboolean)_/.exec(e), r = l(t ? e.slice(t[0].length) : e);
        if (!r) return null;
        const [n, i] = r;
        if (!t) return {
            arg: n,
            includes: i
        };
        const o = t[1];
        if ("isEmpty" === o || "isNotEmpty" === o) return "true" === i ? {
            arg: n,
            [o]: !0
        } : null;
        if ("includesboolean" === o) return [ "true", "false" ].includes(i) ? {
            arg: n,
            includes: "true" === i
        } : null;
        const s = Number(i);
        return Number.isFinite(s) && String(s) === i ? {
            arg: n,
            includes: s
        } : null;
    }
    function a(e, t) {
        return (0, i.matchesCondition)({
            ...e,
            attr: "value"
        }, {
            value: t
        }) || "string" == typeof e.includes && Array.isArray(t) && t.some(t => t && "object" == typeof t && t.platform === e.includes);
    }
    function c(e, t) {
        const r = `__${e}_includes_${String(t)}`;
        if (String(t) && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(r) && !String(t).includes("_includes_")) return r;
        const i = (0, n.encodeNestedKey)(e);
        return `__cawebIncludes_${i.length}_${i}_${(0, n.encodeNestedKey)(String(t))}`;
    }
    function l(e) {
        const t = /^__cawebIncludes_(\d+)_/.exec(e);
        if (t) {
            const r = t[0].length, i = r + Number(t[1]);
            if ("_" === e[i]) {
                const t = [ e.slice(r, i), e.slice(i + 1) ];
                if (t.every(e => /^[a-zA-Z0-9_]*$/.test(e) && [ ...e.matchAll(/_x([0-9a-f]+)_/g) ].every(e => parseInt(e[1], 16) <= 1114111))) {
                    const [r, i] = t.map(n.decodeNestedKey);
                    if (t[0] === (0, n.encodeNestedKey)(r) && t[1] === (0, n.encodeNestedKey)(i) && c(r, i) === e) return [ r, i ];
                }
            }
        }
        const r = /^__(.+)_includes_(.+)$/.exec(e);
        return r ? [ r[1], r[2] ] : null;
    }
}, (e, t, r) => {
    r.r(t), r.d(t, {
        decodeNestedKey: () => o,
        encodeNestedKey: () => i,
        legacyNestedPrefix: () => s,
        nestedControls: () => f,
        nestedHtmlBindings: () => u,
        nestedPrefix: () => a,
        nestedProjectValues: () => l,
        nestedProps: () => d,
        normalizeNestedPrefix: () => c
    });
    var n = r(15);
    function i(e) {
        const t = Array.from(e);
        return t.map((e, r) => /^[a-zA-Z0-9]$/.test(e) || "_" === e && "x" !== t[r + 1] ? e : `_x${e.codePointAt(0).toString(16)}_`).join("");
    }
    function o(e) {
        return e.replace(/_x([0-9a-f]+)_/g, (e, t) => String.fromCodePoint(parseInt(t, 16)));
    }
    function s(e) {
        if ("string" != typeof e || !/^[a-zA-Z0-9_-]+$/.test(e)) throw new Error("Nested component instances require a valid persistent id.");
        return `nested_${e.length}_${e}_`;
    }
    function a(e) {
        return s(e), `nestedv2_${e.length}_${i(e)}_`;
    }
    function c(e) {
        const t = /^nested_(\d+)_([a-zA-Z0-9_-]+)_$/.exec(e);
        if (t && t[2].length === Number(t[1])) return a(t[2]);
        const r = /^nestedv2_(\d+)_([a-zA-Z0-9_]+)_$/.exec(e);
        if (r) {
            const t = o(r[2]);
            if (t.length === Number(r[1]) && /^[a-zA-Z0-9_-]+$/.test(t) && a(t) === e) return e;
        }
        throw new Error("Invalid nested include prefix.");
    }
    function l(e = {}, t = {}) {
        const r = {};
        for (const [i, o] of Object.entries(e)) "object" == typeof o && null !== o && "project" === o.source && Object.defineProperty(r, i, {
            value: (0, n.getProjectValue)(t, o.attr),
            enumerable: !0,
            configurable: !0,
            writable: !0
        });
        return r;
    }
    function u(e = {}, t = {}) {
        const r = l(e, t);
        return Object.fromEntries(Object.entries(e).map(([e, t]) => [ e, "string" == typeof t ? t : {
            projectValue: r[e]
        } ]));
    }
    function d(e = {}, t, r = {}, n = {}) {
        const i = a(t), c = s(t), l = {};
        for (const [t, r] of Object.entries(e)) t.startsWith(c) && void 0 !== r && Object.defineProperty(l, t.slice(c.length), {
            value: r,
            enumerable: !0,
            configurable: !0,
            writable: !0
        });
        for (const [t, r] of Object.entries(e)) t.startsWith(i) && void 0 !== r && Object.defineProperty(l, o(t.slice(i.length)), {
            value: r,
            enumerable: !0,
            configurable: !0,
            writable: !0
        });
        for (const [t, i] of Object.entries(r)) {
            delete l[t];
            const r = "string" == typeof i ? e : n, o = "string" == typeof i ? i : t;
            Object.hasOwn(r, o) && void 0 !== r[o] && Object.defineProperty(l, t, {
                value: r[o],
                enumerable: !0,
                configurable: !0,
                writable: !0
            });
        }
        return l;
    }
    function f(e, t, r = {}, n = {}) {
        const o = a(e.id), c = s(e.id), l = e.bindings || {}, u = {}, d = {}, f = {};
        for (const [s, a] of Object.entries(t)) {
            if ("attrs" === s || Object.hasOwn(l, s)) continue;
            const t = `${o}${i(s)}`, p = `${c}${n[s] ?? s}`;
            Object.defineProperty(f, t, {
                value: p,
                enumerable: !0
            });
            const b = a.if?.arg, m = b && l[b], y = a.category ? `${e.component}: ${a.category}` : e.component;
            Object.defineProperty(u, t, {
                value: {
                    ...a,
                    category: y,
                    ...b ? {
                        if: {
                            ...a.if,
                            ..."project" !== a.if.source && "project" === m?.source ? {
                                source: "project",
                                arg: m.attr
                            } : {
                                arg: "project" === a.if.source ? b : Object.hasOwn(l, b) ? m : `${o}${i(b)}`
                            }
                        }
                    } : {}
                },
                enumerable: !0,
                configurable: !0,
                writable: !0
            }), Object.hasOwn(r, s) && Object.defineProperty(d, t, {
                value: r[s],
                enumerable: !0,
                configurable: !0,
                writable: !0
            });
        }
        return {
            attributes: u,
            defaults: d,
            legacyKeys: f
        };
    }
}, (e, t, r) => {
    function n(e = {}, t) {
        if ("string" != typeof t || !t.startsWith("project.")) return {
            found: !1
        };
        const r = t.slice(8);
        if (!r || !e || "object" != typeof e || Array.isArray(e)) return {
            found: !1
        };
        if (Object.hasOwn(e, r)) return {
            found: !0,
            value: e[r]
        };
        let n = e;
        for (const e of r.split(".")) {
            if (!e || !n || "object" != typeof n || Array.isArray(n) || !Object.hasOwn(n, e)) return {
                found: !1
            };
            n = n[e];
        }
        return {
            found: !0,
            value: n
        };
    }
    function i(e, t) {
        const r = n(e, t);
        if (!r.found) throw new Error(`Unknown project attribute "${"string" == typeof t && t.startsWith("project.") ? t.slice(8) : t}".`);
        return r.value;
    }
    function o(e = {}) {
        const t = new Map, r = new Set, i = (o, s) => {
            if (o && "object" == typeof o && !Array.isArray(o) && !r.has(o)) {
                r.add(o);
                for (const r of Object.keys(o)) {
                    const i = `${s}.${r}`, o = n(e, i);
                    !t.has(i) && o.found && t.set(i, o.value);
                }
                for (const [e, t] of Object.entries(o)) i(t, `${s}.${e}`);
                r.delete(o);
            }
        };
        return i(e, "project"), [ ...t ];
    }
    r.r(t), r.d(t, {
        findProjectValue: () => n,
        getProjectValue: () => i,
        projectValueEntries: () => o
    });
}, (e, t, r) => {
    r.r(t), r.d(t, {
        CONDITION_OPERATORS: () => s,
        conditionExpression: () => m,
        conditionGroup: () => a,
        conditionRules: () => c,
        isProjectCondition: () => l,
        matchesCondition: () => p,
        matchesVisibility: () => b,
        renameConditionAttribute: () => d,
        validateConditionReference: () => u,
        validateConditions: () => f,
        visibilityExpression: () => y
    });
    var n = r(17), i = r(15);
    const o = (e, t) => Object.prototype.hasOwnProperty.call(e, t), s = [ "when", "notWhen", "isEmpty", "isNotEmpty", "includes" ];
    function a(e) {
        return o(e, "all") ? "all" : o(e, "any") ? "any" : null;
    }
    function c(e) {
        if (!e || "object" != typeof e || Array.isArray(e)) return [];
        const t = a(e);
        return t ? Array.isArray(e[t]) ? e[t] : [] : [ e ];
    }
    function l(e) {
        const t = c(e);
        return t.length > 0 && t.every(e => "project" === e.source);
    }
    function u(e, t, r, n) {
        return "string" == typeof e.attr && e.attr.trim() ? void 0 === e.source || "project" === e.source && e.attr.startsWith("project.") ? ("project" === e.source && void 0 !== r ? (0, i.findProjectValue)(r, e.attr).found : !t || t.includes(e.attr)) ? null : `Unknown ${n} attribute "${e.attr}".` : `${n}.source must identify a project attribute.` : `${n}.attr must identify the controlling attribute.`;
    }
    function d(e, t, r) {
        if (!e || "object" != typeof e || Array.isArray(e)) return e;
        const n = a(e);
        return {
            ...e,
            ..."project" !== e.source && e.attr === t ? {
                attr: r
            } : {},
            ...n && Array.isArray(e[n]) ? {
                [n]: e[n].map(e => d(e, t, r))
            } : {}
        };
    }
    function f(e, t) {
        const r = a(e);
        if (r) {
            if (o(e, "all") && o(e, "any") || s.some(t => o(e, t))) return `${t} must use either all, any, or a single condition.`;
            if (!Array.isArray(e[r]) || 0 === e[r].length) return `${t}.${r} must be a non-empty array of conditions.`;
            for (const [n, i] of e[r].entries()) {
                const e = `${t}.${r}[${n}]`;
                if (!i || "object" != typeof i || Array.isArray(i) || Object.keys(i).some(e => ![ "attr", "source", ...s ].includes(e))) return `${e} must be a single condition rule.`;
                if ("string" != typeof i.attr || !i.attr.trim()) return `${e}.attr must identify the controlling attribute.`;
                if (void 0 !== i.source && ("project" !== i.source || !i.attr.startsWith("project."))) return `${e}.source must identify a project attribute.`;
                const o = f(i, e);
                if (o) return o;
            }
            return null;
        }
        if (o(e, "isEmpty") || o(e, "isNotEmpty") || o(e, "includes")) {
            if (1 !== [ "when", "notWhen", "isEmpty", "isNotEmpty", "includes" ].filter(t => o(e, t)).length) return `${t} array operators cannot be combined with other conditions.`;
            for (const r of [ "isEmpty", "isNotEmpty" ]) if (o(e, r)) return !0 === e[r] ? null : `${t}.${r} must be true.`;
            return [ "string", "number", "boolean" ].includes(typeof e.includes) && ("number" != typeof e.includes || Number.isFinite(e.includes)) ? null : `${t}.includes must be a string, finite number, or boolean.`;
        }
        if (!o(e, "when") && !o(e, "notWhen")) return `${t} requires when or notWhen.`;
        for (const r of [ "when", "notWhen" ]) {
            if (o(e, r) && ![ "string", "number", "boolean" ].includes(typeof e[r])) return `${t}.${r} must be a string, number, or boolean.`;
            if ("number" == typeof e[r] && !Number.isFinite(e[r])) return `${t}.${r} must be a finite number.`;
        }
        return null;
    }
    function p(e, t = {}, r = null) {
        const i = a(e);
        if (i) {
            const r = c(e);
            return r.length > 0 && ("all" === i ? r.every(e => p(e, t)) : r.some(e => p(e, t)));
        }
        const s = (0, n.scopedValue)(t, e.attr ?? r);
        return o(e, "isEmpty") ? !0 === e.isEmpty && Array.isArray(s) && 0 === s.length : o(e, "isNotEmpty") ? !0 === e.isNotEmpty && Array.isArray(s) && s.length > 0 : o(e, "includes") ? Array.isArray(s) && s.includes(e.includes) : !(null == s || o(e, "when") && s !== e.when || o(e, "notWhen") && s === e.notWhen);
    }
    function b(e, t = {}, r = {}) {
        const n = a(e);
        if (n) {
            const i = c(e);
            return i.length > 0 && ("all" === n ? i.every(e => b(e, t, r)) : i.some(e => b(e, t, r)));
        }
        return "project" !== e.source ? p(e, t) : p(e, {
            [e.attr]: (0, i.getProjectValue)(r, e.attr)
        });
    }
    function m(e, t = null) {
        const r = a(e);
        if (r) {
            const t = c(e);
            return t.length ? `(${t.map(e => `(${m(e)})`).join("all" === r ? " && " : " || ")})` : "false";
        }
        const i = (0, n.scopedExpression)(e.attr ?? t);
        if (o(e, "isEmpty")) return `Array.isArray(${i}) && ${i}.length === 0`;
        if (o(e, "isNotEmpty")) return `Array.isArray(${i}) && ${i}.length > 0`;
        if (o(e, "includes")) return `Array.isArray(${i}) && ${i}.includes(${JSON.stringify(e.includes)})`;
        const s = [ `${i} != null` ];
        return o(e, "when") && s.push(`${i} === ${JSON.stringify(e.when)}`), o(e, "notWhen") && s.push(`${i} !== ${JSON.stringify(e.notWhen)}`), s.join(" && ");
    }
    function y(e, t = {}) {
        const r = a(e);
        if (r) {
            const n = c(e);
            return n.length ? `(${n.map(e => `(${y(e, t)})`).join("all" === r ? " && " : " || ")})` : "false";
        }
        return "project" === e.source ? String(b(e, {}, t)) : m(e);
    }
}, (e, t, r) => {
    r.r(t), r.d(t, {
        itemContent: () => f,
        itemField: () => s,
        itemValue: () => d,
        repeatItems: () => l,
        repeatProjectItems: () => u,
        scopedExpression: () => c,
        scopedValue: () => a
    });
    var n = r(15);
    const i = /^item\.([a-zA-Z_$][a-zA-Z0-9_$]*)$/, o = new Set([ "__proto__", "prototype", "constructor" ]);
    function s(e) {
        const t = "string" == typeof e ? e.match(i)?.[1] : void 0;
        return t && !o.has(t) ? t : void 0;
    }
    function a(e = {}, t) {
        const r = s(t);
        return r ? e?.item && Object.hasOwn(e.item, r) ? e.item[r] : void 0 : e?.[t];
    }
    function c(e) {
        const t = s(e);
        return t ? `(values.item != null && Object.hasOwn(values.item, ${JSON.stringify(t)}) ? values.item[${JSON.stringify(t)}] : undefined)` : `values[${JSON.stringify(e)}]`;
    }
    function l(e, t) {
        const r = e?.[t];
        if (null == r) return [];
        if (!Array.isArray(r)) throw new Error(`Repeat attribute "${t}" must be an array.`);
        if (r.some(e => !e || "object" != typeof e || Array.isArray(e))) throw new Error(`Repeat attribute "${t}" must contain objects.`);
        return r;
    }
    function u(e, t) {
        return l({
            [t]: (0, n.getProjectValue)(e, t)
        }, t);
    }
    function d(e, t) {
        const r = a(e, t);
        if (null == r) return "";
        if (![ "string", "number", "boolean" ].includes(typeof r) || "number" == typeof r && !Number.isFinite(r)) throw new Error(`Repeat item field "${t}" must be a scalar value.`);
        return r;
    }
    function f(e, t, r = "") {
        const n = d(e, t);
        if ("" === n) return r;
        if (![ "string", "number" ].includes(typeof n)) throw new Error(`Repeat item field "${t}" must be text or a number.`);
        return n;
    }
} ], o = {};

function s(e) {
    var t = o[e];
    if (void 0 !== t) return t.exports;
    var r = o[e] = {
        exports: {}
    };
    return i[e](r, r.exports, s), r.exports;
}

s.d = (e, t) => {
    for (var r in t) s.o(t, r) && !s.o(e, r) && Object.defineProperty(e, r, {
        enumerable: !0,
        get: t[r]
    });
}, s.o = (e, t) => Object.hasOwn(e, t), s.r = e => Object.defineProperties(e, {
    [Symbol.toStringTag]: {
        value: "Module"
    },
    __esModule: {
        value: !0
    }
});

let a = {};

(() => {
    s.r(a), s.d(a, {
        FriendlyEditor: () => c,
        createFriendlyEditor: () => l
    });
    var e = s(1), t = s(5), r = s(6), n = s(9), i = s(10), o = s(2);
    function c({args: s, onChange: a, context: c, attributes: l, defaults: u, project: d, icons: f}) {
        const p = (0, r.normalizeAttributeTarget)(c.parameters?.caweb?.attributeTarget), b = (0, r.attributeTargetKey)(p), [m, y] = (0, e.useState)(l), [g, E] = (0, e.useState)(null), [h, v] = (0, e.useState)(c.initialArgs || u), [j, A] = (0, e.useState)({}), [x, V] = (0, e.useState)(!1), [_, $] = (0, e.useState)(""), [N, D] = (0, e.useState)(""), O = (0, e.useRef)(null), w = g || m, S = Object.fromEntries(Object.keys(w).filter(e => "attrs" !== e).map(e => [ e, s[e] ])), T = JSON.stringify(S), C = Object.fromEntries(Object.keys(S).map(e => [ e, h?.[e] ])), R = (0, r.validateProjectValues)(S, w), I = T !== JSON.stringify(C), P = Object.values(j).find(Boolean);
        (0, e.useEffect)(() => {
            y(l);
        }, [ l ]), (0, e.useEffect)(() => {
            v(c.initialArgs || u);
        }, [ c.initialArgs, u ]), (0, e.useEffect)(() => {
            D(""), $("");
        }, [ T, w ]), (0, e.useEffect)(() => {
            const e = t.addons.getChannel();
            E(null), V(!1);
            const r = e => {
                e?.storyId === c.id && (null === e.argTypes ? E(null) : e.attributes && "object" == typeof e.attributes && !Array.isArray(e.attributes) && E(e.attributes));
            }, i = e => {
                e?.target?.scope === p.scope && ("project" === p.scope ? e.target.namespace === p.namespace : e.target.componentDir === p.componentDir) && e.attributes && "object" == typeof e.attributes && !Array.isArray(e.attributes) && y(e.attributes);
            }, o = e => {
                e?.storyId === c.id && e.requestId === O.current?.id && (clearTimeout(O.current.timer), O.current = null, V(!1), !0 === e.ok && e.args && "object" == typeof e.args && !Array.isArray(e.args) ? (v(e.args), $("Settings saved.")) : D(e.error || "Controls did not confirm the saved values."));
            };
            return e.on(n.CONTROLS_PREVIEW_EVENT, r), e.on(n.ATTRIBUTES_UPDATED_EVENT, i), e.on(n.FRIENDLY_EDITOR_SAVE_RESULT_EVENT, o), e.emit(n.CONTROLS_PREVIEW_READY_EVENT, {
                storyId: c.id
            }), () => {
                e.off(n.CONTROLS_PREVIEW_EVENT, r), e.off(n.ATTRIBUTES_UPDATED_EVENT, i), e.off(n.FRIENDLY_EDITOR_SAVE_RESULT_EVENT, o), O.current && clearTimeout(O.current.timer), O.current = null;
            };
        }, [ c.id, b ]);
        const L = (0, e.useCallback)((e, t) => A(r => {
            if (r[e] === t || !t && !Object.hasOwn(r, e)) return r;
            const n = {
                ...r
            };
            return t ? n[e] = t : delete n[e], n;
        }), []);
        return (0, o.jsxDEV)("div", {
            className: "py-4",
            children: [ (0, o.jsxDEV)("h1", {
                children: c.title?.split("/").at(-1) || "Settings"
            }, void 0, !1), (0, o.jsxDEV)("p", {
                children: "Edit values here or in Controls; both stay synchronized. Attribute Builder manages the fields."
            }, void 0, !1), (0, o.jsxDEV)("form", {
                onSubmit: e => {
                    if (e.preventDefault(), x || g || R || P || !I) return;
                    const r = crypto.randomUUID();
                    V(!0), D(""), $("");
                    const i = setTimeout(() => {
                        O.current = null, V(!1), D("Controls did not respond. Use the development server with the updated CAWeb Storybook package.");
                    }, 3e4);
                    O.current = {
                        id: r,
                        timer: i
                    }, t.addons.getChannel().emit(n.FRIENDLY_EDITOR_SAVE_EVENT, {
                        storyId: c.id,
                        requestId: r,
                        args: s,
                        values: S
                    });
                },
                noValidate: !0,
                "aria-busy": x,
                children: [ (0, o.jsxDEV)("fieldset", {
                    disabled: x,
                    children: [ (0, o.jsxDEV)("legend", {
                        className: "visually-hidden",
                        children: "Settings"
                    }, void 0, !1), (0, o.jsxDEV)(i.default, {
                        values: s,
                        attributes: w,
                        project: d,
                        icons: f,
                        onChange: a,
                        onError: L
                    }, void 0, !1) ]
                }, void 0, !0), g && (0, o.jsxDEV)("p", {
                    role: "status",
                    children: "Save or cancel the field definitions in Attribute Builder before saving values."
                }, void 0, !1), (0, o.jsxDEV)("button", {
                    className: "btn btn-primary mt-3",
                    type: "submit",
                    disabled: x || !!g || !!R || !!P || !I,
                    children: "Save"
                }, void 0, !1) ]
            }, void 0, !0), (N || R || P) && (0, o.jsxDEV)("p", {
                className: "text-danger mt-2",
                role: "alert",
                children: N || R || P
            }, void 0, !1), _ && (0, o.jsxDEV)("p", {
                role: "status",
                children: _
            }, void 0, !1) ]
        }, void 0, !0);
    }
    function l(e) {
        return function() {
            const [r, n] = (0, t.useArgs)(), i = (0, t.useStoryContext)();
            return (0, o.jsxDEV)(c, {
                ...e,
                args: r,
                onChange: n,
                context: i
            }, void 0, !1);
        };
    }
})();

const c = a.FriendlyEditor, l = a.createFriendlyEditor;

export { c as FriendlyEditor, l as createFriendlyEditor };
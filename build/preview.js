import * as t from "storybook/preview-api";

import * as e from "react";

import * as r from "react/jsx-dev-runtime";

import * as n from "storybook/internal/csf";

var i = [ , t => {
    t.exports = e;
}, t => {
    t.exports = r;
}, , , e => {
    e.exports = t;
}, , , , (t, e, r) => {
    r.r(e), r.d(e, {
        ATTRIBUTES_LOADED_EVENT: () => i,
        ATTRIBUTES_UPDATED_EVENT: () => n,
        CONTROLS_PREVIEW_EVENT: () => o,
        CONTROLS_PREVIEW_READY_EVENT: () => s,
        ELEMENTS_SAVED_EVENT: () => y,
        FRIENDLY_EDITOR_SAVE_EVENT: () => a,
        FRIENDLY_EDITOR_SAVE_RESULT_EVENT: () => c,
        LIVE_PREVIEW_CLEAR_EVENT: () => p,
        LIVE_PREVIEW_EVENT: () => f,
        LIVE_PREVIEW_READY_EVENT: () => m,
        NESTED_CONTROLS_EVENT: () => b,
        NESTED_CONTROLS_READY_EVENT: () => g,
        PROJECT_VALUES_PERSISTED_EVENT: () => l,
        PROJECT_VALUES_PERSISTED_RESULT_EVENT: () => u,
        PROJECT_VALUES_SAVED_EVENT: () => d,
        SCSS_PREVIEW_CLEAR_EVENT: () => h,
        SCSS_PREVIEW_EVENT: () => E,
        SCSS_PREVIEW_READY_EVENT: () => $
    });
    const n = "caweb/attributes/updated", i = "caweb/attributes/loaded", o = "caweb/attribute-builder/controls-preview", s = "caweb/attribute-builder/controls-preview-ready", a = "caweb/friendly-editor/save", c = "caweb/friendly-editor/save-result", l = "caweb/project-values/persisted", u = "caweb/project-values/persisted-result", d = "caweb/project-values/saved", f = "caweb/element-builder/preview", p = "caweb/element-builder/preview-clear", m = "caweb/element-builder/preview-ready", y = "caweb/element-builder/saved", b = "caweb/element-builder/nested-controls", g = "caweb/element-builder/nested-controls-ready", E = "caweb/scss-builder/preview", h = "caweb/scss-builder/preview-clear", $ = "caweb/scss-builder/preview-ready";
}, , t => {
    t.exports = n;
}, (t, e, r) => {
    r.r(e), r.d(e, {
        PROJECT_CONDITION_GLOBAL: () => s,
        applyPriorityOrder: () => l,
        buildArgTypes: () => u,
        buildArgs: () => d,
        default: () => f
    });
    var n = r(11), i = r(13), o = r(15);
    const s = "__caweb_project_condition", a = (t = {}) => Object.entries(t).filter(([t]) => "attrs" !== t), c = t => t?.priority ?? t?.table?.category?.match(/^\u200B+/)?.[0].length ?? Number.MAX_SAFE_INTEGER;
    function l(t, e = {}) {
        const r = Object.entries(t), n = new Map;
        for (const [, t] of r) {
            const e = t?.table?.category || "", r = c(t);
            n.set(e, Math.min(n.get(e) ?? Number.MAX_SAFE_INTEGER, r));
        }
        const i = [ ...r ].sort(([, t], [, e]) => {
            const r = t?.table?.category || "", i = e?.table?.category || "";
            return r !== i ? n.get(r) - n.get(i) || r.localeCompare(i) : c(t) - c(e);
        }), o = Object.fromEntries(i), s = {};
        for (const [t] of i) Object.prototype.hasOwnProperty.call(e, t) && (s[t] = e[t]);
        for (const [t, r] of Object.entries(e)) Object.prototype.hasOwnProperty.call(s, t) || (s[t] = r);
        return {
            argTypes: o,
            args: s
        };
    }
    const u = (t = {}, e = {}, r = globalThis.__CAWEB_STORYBOOK_OPTIONS__?.projectAttributes || {}) => {
        const c = {}, u = ((t = {}) => {
            const e = new Map;
            a(t).forEach(([, t]) => {
                if (!t?.category || "number" != typeof t.priority || t.priority <= 0) return;
                const r = e.get(t.category);
                (void 0 === r || t.priority < r) && e.set(t.category, t.priority);
            });
            const r = new Map;
            return e.forEach((t, e) => {
                r.set(e, "​".repeat(t));
            }), r;
        })(t);
        var d;
        return (d = a(t), [ ...d ].sort(([, t], [, e]) => (t?.priority ?? Number.MAX_SAFE_INTEGER) - (e?.priority ?? Number.MAX_SAFE_INTEGER))).forEach(([t, a]) => {
            let l = a.if;
            const d = a.if && (0, i.arrayConditionMirrorKey)(a.if);
            if ("project" === a.if?.source) {
                const {arg: t, source: e, ...c} = a.if, u = (0, o.getProjectValue)(r, t), f = d ? (0, i.matchesArrayControlCondition)(a.if, u) : (0, n.includeConditionalArg)({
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
                        summary: "string" == typeof e[t] ? e[t] : JSON.stringify(e[t])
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
            }), a.control ? p.control = a.control : "array" === a.type || "object" === a.type ? p.control = "object" : "boolean" === a.type ? p.control = "boolean" : "number" === a.type ? p.control = "number" : "string" === a.type && (p.control = "text")), c[t] = p;
        }), l(c).argTypes;
    }, d = (t = {}, e = {}) => {
        const r = {
            ...e
        }, n = Object.fromEntries(a(t));
        return Object.values(n).forEach(t => {
            const e = t?.if && "project" !== t.if.source && (0, i.arrayConditionMirrorKey)(t.if);
            e && (r[e] = (0, i.matchesArrayControlCondition)(t.if, r[t.if.arg]));
        }), l(n, r).args;
    }, f = u;
}, (t, e, r) => {
    r.r(e), r.d(e, {
        arrayConditionMirrorKey: () => o,
        includesMirrorKey: () => c,
        matchesArrayControlCondition: () => a,
        parseArrayConditionMirror: () => s,
        parseIncludesMirror: () => l
    });
    var n = r(14), i = r(16);
    function o(t) {
        const e = [ "isEmpty", "isNotEmpty", "includes" ].find(e => Object.hasOwn(t, e));
        if (!e) return null;
        if ("includes" === e && "string" == typeof t.includes) return c(t.arg, t.includes);
        return `__cawebArray_${"includes" === e ? "includes" + typeof t.includes : e}_${c(t.arg, t[e])}`;
    }
    function s(t) {
        const e = /^__cawebArray_(isEmpty|isNotEmpty|includesnumber|includesboolean)_/.exec(t), r = l(e ? t.slice(e[0].length) : t);
        if (!r) return null;
        const [n, i] = r;
        if (!e) return {
            arg: n,
            includes: i
        };
        const o = e[1];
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
    function a(t, e) {
        return (0, i.matchesCondition)({
            ...t,
            attr: "value"
        }, {
            value: e
        }) || "string" == typeof t.includes && Array.isArray(e) && e.some(e => e && "object" == typeof e && e.platform === t.includes);
    }
    function c(t, e) {
        const r = `__${t}_includes_${String(e)}`;
        if (String(e) && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(r) && !String(e).includes("_includes_")) return r;
        const i = (0, n.encodeNestedKey)(t);
        return `__cawebIncludes_${i.length}_${i}_${(0, n.encodeNestedKey)(String(e))}`;
    }
    function l(t) {
        const e = /^__cawebIncludes_(\d+)_/.exec(t);
        if (e) {
            const r = e[0].length, i = r + Number(e[1]);
            if ("_" === t[i]) {
                const e = [ t.slice(r, i), t.slice(i + 1) ];
                if (e.every(t => /^[a-zA-Z0-9_]*$/.test(t) && [ ...t.matchAll(/_x([0-9a-f]+)_/g) ].every(t => parseInt(t[1], 16) <= 1114111))) {
                    const [r, i] = e.map(n.decodeNestedKey);
                    if (e[0] === (0, n.encodeNestedKey)(r) && e[1] === (0, n.encodeNestedKey)(i) && c(r, i) === t) return [ r, i ];
                }
            }
        }
        const r = /^__(.+)_includes_(.+)$/.exec(t);
        return r ? [ r[1], r[2] ] : null;
    }
}, (t, e, r) => {
    r.r(e), r.d(e, {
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
    function i(t) {
        const e = Array.from(t);
        return e.map((t, r) => /^[a-zA-Z0-9]$/.test(t) || "_" === t && "x" !== e[r + 1] ? t : `_x${t.codePointAt(0).toString(16)}_`).join("");
    }
    function o(t) {
        return t.replace(/_x([0-9a-f]+)_/g, (t, e) => String.fromCodePoint(parseInt(e, 16)));
    }
    function s(t) {
        if ("string" != typeof t || !/^[a-zA-Z0-9_-]+$/.test(t)) throw new Error("Nested component instances require a valid persistent id.");
        return `nested_${t.length}_${t}_`;
    }
    function a(t) {
        return s(t), `nestedv2_${t.length}_${i(t)}_`;
    }
    function c(t) {
        const e = /^nested_(\d+)_([a-zA-Z0-9_-]+)_$/.exec(t);
        if (e && e[2].length === Number(e[1])) return a(e[2]);
        const r = /^nestedv2_(\d+)_([a-zA-Z0-9_]+)_$/.exec(t);
        if (r) {
            const e = o(r[2]);
            if (e.length === Number(r[1]) && /^[a-zA-Z0-9_-]+$/.test(e) && a(e) === t) return t;
        }
        throw new Error("Invalid nested include prefix.");
    }
    function l(t = {}, e = {}) {
        const r = {};
        for (const [i, o] of Object.entries(t)) "object" == typeof o && null !== o && "project" === o.source && Object.defineProperty(r, i, {
            value: (0, n.getProjectValue)(e, o.attr),
            enumerable: !0,
            configurable: !0,
            writable: !0
        });
        return r;
    }
    function u(t = {}, e = {}) {
        const r = l(t, e);
        return Object.fromEntries(Object.entries(t).map(([t, e]) => [ t, "string" == typeof e ? e : {
            projectValue: r[t]
        } ]));
    }
    function d(t = {}, e, r = {}, n = {}) {
        const i = a(e), c = s(e), l = {};
        for (const [e, r] of Object.entries(t)) e.startsWith(c) && void 0 !== r && Object.defineProperty(l, e.slice(c.length), {
            value: r,
            enumerable: !0,
            configurable: !0,
            writable: !0
        });
        for (const [e, r] of Object.entries(t)) e.startsWith(i) && void 0 !== r && Object.defineProperty(l, o(e.slice(i.length)), {
            value: r,
            enumerable: !0,
            configurable: !0,
            writable: !0
        });
        for (const [e, i] of Object.entries(r)) {
            delete l[e];
            const r = "string" == typeof i ? t : n, o = "string" == typeof i ? i : e;
            Object.hasOwn(r, o) && void 0 !== r[o] && Object.defineProperty(l, e, {
                value: r[o],
                enumerable: !0,
                configurable: !0,
                writable: !0
            });
        }
        return l;
    }
    function f(t, e, r = {}, n = {}) {
        const o = a(t.id), c = s(t.id), l = t.bindings || {}, u = {}, d = {}, f = {};
        for (const [s, a] of Object.entries(e)) {
            if ("attrs" === s || Object.hasOwn(l, s)) continue;
            const e = `${o}${i(s)}`, p = `${c}${n[s] ?? s}`;
            Object.defineProperty(f, e, {
                value: p,
                enumerable: !0
            });
            const m = a.if?.arg, y = m && l[m], b = a.category ? `${t.component}: ${a.category}` : t.component;
            Object.defineProperty(u, e, {
                value: {
                    ...a,
                    category: b,
                    ...m ? {
                        if: {
                            ...a.if,
                            ..."project" !== a.if.source && "project" === y?.source ? {
                                source: "project",
                                arg: y.attr
                            } : {
                                arg: "project" === a.if.source ? m : Object.hasOwn(l, m) ? y : `${o}${i(m)}`
                            }
                        }
                    } : {}
                },
                enumerable: !0,
                configurable: !0,
                writable: !0
            }), Object.hasOwn(r, s) && Object.defineProperty(d, e, {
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
}, (t, e, r) => {
    function n(t = {}, e) {
        if ("string" != typeof e || !e.startsWith("project.")) return {
            found: !1
        };
        const r = e.slice(8);
        if (!r || !t || "object" != typeof t || Array.isArray(t)) return {
            found: !1
        };
        if (Object.hasOwn(t, r)) return {
            found: !0,
            value: t[r]
        };
        let n = t;
        for (const t of r.split(".")) {
            if (!t || !n || "object" != typeof n || Array.isArray(n) || !Object.hasOwn(n, t)) return {
                found: !1
            };
            n = n[t];
        }
        return {
            found: !0,
            value: n
        };
    }
    function i(t, e) {
        const r = n(t, e);
        if (!r.found) throw new Error(`Unknown project attribute "${"string" == typeof e && e.startsWith("project.") ? e.slice(8) : e}".`);
        return r.value;
    }
    function o(t = {}) {
        const e = new Map, r = new Set, i = (o, s) => {
            if (o && "object" == typeof o && !Array.isArray(o) && !r.has(o)) {
                r.add(o);
                for (const r of Object.keys(o)) {
                    const i = `${s}.${r}`, o = n(t, i);
                    !e.has(i) && o.found && e.set(i, o.value);
                }
                for (const [t, e] of Object.entries(o)) i(e, `${s}.${t}`);
                r.delete(o);
            }
        };
        return i(t, "project"), [ ...e ];
    }
    r.r(e), r.d(e, {
        findProjectValue: () => n,
        getProjectValue: () => i,
        projectValueEntries: () => o
    });
}, (t, e, r) => {
    r.r(e), r.d(e, {
        CONDITION_OPERATORS: () => s,
        conditionExpression: () => y,
        conditionGroup: () => a,
        conditionRules: () => c,
        isProjectCondition: () => l,
        matchesCondition: () => p,
        matchesVisibility: () => m,
        renameConditionAttribute: () => d,
        validateConditionReference: () => u,
        validateConditions: () => f,
        visibilityExpression: () => b
    });
    var n = r(17), i = r(15);
    const o = (t, e) => Object.prototype.hasOwnProperty.call(t, e), s = [ "when", "notWhen", "isEmpty", "isNotEmpty", "includes" ];
    function a(t) {
        return o(t, "all") ? "all" : o(t, "any") ? "any" : null;
    }
    function c(t) {
        if (!t || "object" != typeof t || Array.isArray(t)) return [];
        const e = a(t);
        return e ? Array.isArray(t[e]) ? t[e] : [] : [ t ];
    }
    function l(t) {
        const e = c(t);
        return e.length > 0 && e.every(t => "project" === t.source);
    }
    function u(t, e, r, n) {
        return "string" == typeof t.attr && t.attr.trim() ? void 0 === t.source || "project" === t.source && t.attr.startsWith("project.") ? ("project" === t.source && void 0 !== r ? (0, i.findProjectValue)(r, t.attr).found : !e || e.includes(t.attr)) ? null : `Unknown ${n} attribute "${t.attr}".` : `${n}.source must identify a project attribute.` : `${n}.attr must identify the controlling attribute.`;
    }
    function d(t, e, r) {
        if (!t || "object" != typeof t || Array.isArray(t)) return t;
        const n = a(t);
        return {
            ...t,
            ..."project" !== t.source && t.attr === e ? {
                attr: r
            } : {},
            ...n && Array.isArray(t[n]) ? {
                [n]: t[n].map(t => d(t, e, r))
            } : {}
        };
    }
    function f(t, e) {
        const r = a(t);
        if (r) {
            if (o(t, "all") && o(t, "any") || s.some(e => o(t, e))) return `${e} must use either all, any, or a single condition.`;
            if (!Array.isArray(t[r]) || 0 === t[r].length) return `${e}.${r} must be a non-empty array of conditions.`;
            for (const [n, i] of t[r].entries()) {
                const t = `${e}.${r}[${n}]`;
                if (!i || "object" != typeof i || Array.isArray(i) || Object.keys(i).some(t => ![ "attr", "source", ...s ].includes(t))) return `${t} must be a single condition rule.`;
                if ("string" != typeof i.attr || !i.attr.trim()) return `${t}.attr must identify the controlling attribute.`;
                if (void 0 !== i.source && ("project" !== i.source || !i.attr.startsWith("project."))) return `${t}.source must identify a project attribute.`;
                const o = f(i, t);
                if (o) return o;
            }
            return null;
        }
        if (o(t, "isEmpty") || o(t, "isNotEmpty") || o(t, "includes")) {
            if (1 !== [ "when", "notWhen", "isEmpty", "isNotEmpty", "includes" ].filter(e => o(t, e)).length) return `${e} array operators cannot be combined with other conditions.`;
            for (const r of [ "isEmpty", "isNotEmpty" ]) if (o(t, r)) return !0 === t[r] ? null : `${e}.${r} must be true.`;
            return [ "string", "number", "boolean" ].includes(typeof t.includes) && ("number" != typeof t.includes || Number.isFinite(t.includes)) ? null : `${e}.includes must be a string, finite number, or boolean.`;
        }
        if (!o(t, "when") && !o(t, "notWhen")) return `${e} requires when or notWhen.`;
        for (const r of [ "when", "notWhen" ]) {
            if (o(t, r) && ![ "string", "number", "boolean" ].includes(typeof t[r])) return `${e}.${r} must be a string, number, or boolean.`;
            if ("number" == typeof t[r] && !Number.isFinite(t[r])) return `${e}.${r} must be a finite number.`;
        }
        return null;
    }
    function p(t, e = {}, r = null) {
        const i = a(t);
        if (i) {
            const r = c(t);
            return r.length > 0 && ("all" === i ? r.every(t => p(t, e)) : r.some(t => p(t, e)));
        }
        const s = (0, n.scopedValue)(e, t.attr ?? r);
        return o(t, "isEmpty") ? !0 === t.isEmpty && Array.isArray(s) && 0 === s.length : o(t, "isNotEmpty") ? !0 === t.isNotEmpty && Array.isArray(s) && s.length > 0 : o(t, "includes") ? Array.isArray(s) && s.includes(t.includes) : !(null == s || o(t, "when") && s !== t.when || o(t, "notWhen") && s === t.notWhen);
    }
    function m(t, e = {}, r = {}) {
        const n = a(t);
        if (n) {
            const i = c(t);
            return i.length > 0 && ("all" === n ? i.every(t => m(t, e, r)) : i.some(t => m(t, e, r)));
        }
        return "project" !== t.source ? p(t, e) : p(t, {
            [t.attr]: (0, i.getProjectValue)(r, t.attr)
        });
    }
    function y(t, e = null) {
        const r = a(t);
        if (r) {
            const e = c(t);
            return e.length ? `(${e.map(t => `(${y(t)})`).join("all" === r ? " && " : " || ")})` : "false";
        }
        const i = (0, n.scopedExpression)(t.attr ?? e);
        if (o(t, "isEmpty")) return `Array.isArray(${i}) && ${i}.length === 0`;
        if (o(t, "isNotEmpty")) return `Array.isArray(${i}) && ${i}.length > 0`;
        if (o(t, "includes")) return `Array.isArray(${i}) && ${i}.includes(${JSON.stringify(t.includes)})`;
        const s = [ `${i} != null` ];
        return o(t, "when") && s.push(`${i} === ${JSON.stringify(t.when)}`), o(t, "notWhen") && s.push(`${i} !== ${JSON.stringify(t.notWhen)}`), s.join(" && ");
    }
    function b(t, e = {}) {
        const r = a(t);
        if (r) {
            const n = c(t);
            return n.length ? `(${n.map(t => `(${b(t, e)})`).join("all" === r ? " && " : " || ")})` : "false";
        }
        return "project" === t.source ? String(m(t, {}, e)) : y(t);
    }
}, (t, e, r) => {
    r.r(e), r.d(e, {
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
    function s(t) {
        const e = "string" == typeof t ? t.match(i)?.[1] : void 0;
        return e && !o.has(e) ? e : void 0;
    }
    function a(t = {}, e) {
        const r = s(e);
        return r ? t?.item && Object.hasOwn(t.item, r) ? t.item[r] : void 0 : t?.[e];
    }
    function c(t) {
        const e = s(t);
        return e ? `(values.item != null && Object.hasOwn(values.item, ${JSON.stringify(e)}) ? values.item[${JSON.stringify(e)}] : undefined)` : `values[${JSON.stringify(t)}]`;
    }
    function l(t, e) {
        const r = t?.[e];
        if (null == r) return [];
        if (!Array.isArray(r)) throw new Error(`Repeat attribute "${e}" must be an array.`);
        if (r.some(t => !t || "object" != typeof t || Array.isArray(t))) throw new Error(`Repeat attribute "${e}" must contain objects.`);
        return r;
    }
    function u(t, e) {
        return l({
            [e]: (0, n.getProjectValue)(t, e)
        }, e);
    }
    function d(t, e) {
        const r = a(t, e);
        if (null == r) return "";
        if (![ "string", "number", "boolean" ].includes(typeof r) || "number" == typeof r && !Number.isFinite(r)) throw new Error(`Repeat item field "${e}" must be a scalar value.`);
        return r;
    }
    function f(t, e, r = "") {
        const n = d(t, e);
        if ("" === n) return r;
        if (![ "string", "number" ].includes(typeof n)) throw new Error(`Repeat item field "${e}" must be text or a number.`);
        return n;
    }
}, , , , , , , , , , , , , , , , , , , , (t, e, r) => {
    r.r(e), r.d(e, {
        EMPTY_STYLE_REF_EXPRESSION: () => d,
        INTERPOLATION_RE: () => s,
        SINGLE_INTERPOLATION_RE: () => a,
        bindingExpression: () => l,
        bindingValue: () => u,
        interpolateWithArgs: () => $,
        interpolatedTextExpression: () => v,
        projectAttribute: () => c,
        reactStyleObject: () => y,
        resolveStyleObject: () => p,
        styleObjectExpression: () => E,
        validateStyle: () => f
    });
    var n = r(16), i = r(17), o = r(15);
    const s = /\{\{\s*((?:project\.[a-zA-Z_$][a-zA-Z0-9_$]*(?:\.[a-zA-Z_$][a-zA-Z0-9_$]*)*|item\.[a-zA-Z_$][a-zA-Z0-9_$]*|[a-zA-Z_$][a-zA-Z0-9_$]*))\s*\}\}/g, a = /^\{\{\s*((?:project\.[a-zA-Z_$][a-zA-Z0-9_$]*(?:\.[a-zA-Z_$][a-zA-Z0-9_$]*)*|item\.[a-zA-Z_$][a-zA-Z0-9_$]*|[a-zA-Z_$][a-zA-Z0-9_$]*))\s*\}\}$/;
    function c(t, e = {}) {
        const r = t.slice(8), n = (0, o.getProjectValue)(e, t);
        if (null !== n && ![ "string", "number", "boolean" ].includes(typeof n)) throw new Error(`Project attribute "${r}" must be a string, number, boolean, or null.`);
        return n ?? "";
    }
    function l(t, e = {}) {
        return t.startsWith("project.") ? JSON.stringify(c(t, e)) : (0, i.itemField)(t) ? `__cawebItemValue(values, ${JSON.stringify(t)})` : `values.${t} ?? ''`;
    }
    function u(t, e = {}, r = {}) {
        return t.startsWith("project.") ? c(t, r) : (0, i.itemField)(t) ? (0, i.itemValue)(e, t) : (0, i.scopedValue)(e, t) ?? "";
    }
    const d = "(element) => { if (element?.getAttribute('style') === '') element.removeAttribute('style'); }";
    function f(t, e, r) {
        if (!t || "object" != typeof t || Array.isArray(t)) return "attrs.style must be an object.";
        for (const [i, s] of Object.entries(t)) {
            if (null === s || "object" != typeof s) continue;
            const t = `attrs.style[${JSON.stringify(i)}]`;
            if (Array.isArray(s) || Object.keys(s).some(t => ![ "attr", "source", "when", "notWhen", "isEmpty", "isNotEmpty", "includes", "all", "any", "value" ].includes(t))) return `${t} must be a conditional rule with attr, a comparison or array operator, and value.`;
            const a = (0, n.conditionGroup)(s);
            if (a && (Object.hasOwn(s, "attr") || Object.hasOwn(s, "source"))) return `${t} groups select attributes on their individual conditions.`;
            if (!(a || "string" == typeof s.attr && s.attr.trim())) return `${t}.attr must identify the controlling attribute.`;
            if (void 0 !== s.source && ("project" !== s.source || !s.attr.startsWith("project."))) return `${t}.source must identify a project attribute.`;
            if (!a && ("project" === s.source ? void 0 !== r && !(0, o.findProjectValue)(r, s.attr).found : e && !e.includes(s.attr))) return `${t}: Unknown controlling attribute "${s.attr}".`;
            const c = (0, n.validateConditions)(s, t);
            if (c) return c;
            if (a) for (const i of (0, n.conditionRules)(s)) {
                const o = (0, n.validateConditionReference)(i, e, r, "controlling");
                if (o) return `${t}: ${o}`;
            }
            if (![ "string", "number" ].includes(typeof s.value) || "number" == typeof s.value && !Number.isFinite(s.value)) return `${t}.value must be a string or finite number.`;
        }
        return null;
    }
    function p(t = {}, e, r = {}) {
        const i = f(t);
        if (i) throw new Error(i);
        return Object.fromEntries(Object.entries(t).flatMap(([t, i]) => {
            if (null !== i && "object" == typeof i) {
                if (void 0 === e && !(0, n.isProjectCondition)(i) || !(0, n.matchesVisibility)(i, e, r)) return [];
                i = i.value;
            }
            return [ [ t, void 0 === e ? i : g(i, e, r) ] ];
        }));
    }
    function m(t) {
        return t.startsWith("--") ? t : t.replace(/^-ms-/, "ms-").replace(/-([a-z])/g, (t, e) => e.toUpperCase());
    }
    function y(t = {}, e, r = {}) {
        return Object.fromEntries(Object.entries(p(t, e, r)).filter(([, t]) => b(t)).map(([t, e]) => [ m(t), e ]));
    }
    function b(t) {
        return null != t && ("string" != typeof t || "" !== t.trim());
    }
    function g(t, e, r) {
        if ("string" != typeof t) return t;
        const n = t.match(a);
        return n ? u(n[1], e, r) : $(t, e, r);
    }
    function E(t = {}, e = {}) {
        const r = f(t);
        if (r) throw new Error(r);
        const i = Object.entries(t).filter(([, t]) => b(null !== t && "object" == typeof t ? t.value : t)), o = `{${i.map(([t, r]) => {
            const i = JSON.stringify(m(t));
            return null !== r && "object" == typeof r ? `...(${(0, n.visibilityExpression)(r, e)} ? {${i}: ${h(r.value, e)}} : {})` : `${i}: ${h(r, e)}`;
        }).join(", ")}}`;
        return i.some(([, t]) => "object" == typeof t || "string" == typeof t && t.match(s)) ? `Object.fromEntries(Object.entries(${o}).filter(([, value]) => value != null && (typeof value !== 'string' || value.trim() !== '')))` : o;
    }
    function h(t, e) {
        const r = "string" == typeof t ? t.match(a) : null, n = r ? l(r[1], e) : "string" == typeof t ? v(t, e) : null;
        return n ? `(${n})` : JSON.stringify(t);
    }
    function $(t, e = {}, r = {}) {
        return String(t ?? "").replace(s, (t, n) => String(u(n, e, r)));
    }
    function v(t, e = {}) {
        if (!t.match(s)) return null;
        return `\`${t.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(s, (t, r) => `\${${l(r, e)}}`)}\``;
    }
}, , (t, e, r) => {
    r.r(e), r.d(e, {
        collectClassnameExpressions: () => m,
        conditionExpression: () => i.conditionExpression,
        evaluateClassnames: () => p,
        matchesCondition: () => i.matchesCondition,
        validateClassnames: () => d,
        validateElementClassnames: () => f,
        validateVisibilityRule: () => u
    });
    var n = r(37), i = r(16), o = r(17), s = r(15);
    const a = new Set([ "attr", "source", "when", "notWhen", "isEmpty", "isNotEmpty", "includes", "all", "any", "class", "template" ]), c = new Set([ "attr", "source", "when", "notWhen", "isEmpty", "isNotEmpty", "includes", "all", "any" ]), l = (t, e) => Object.prototype.hasOwnProperty.call(t, e);
    function u(t, e, r) {
        if (void 0 === t) return null;
        if (!t || "object" != typeof t || Array.isArray(t)) return "visibility must be a rule object.";
        if (Object.keys(t).some(t => !c.has(t))) return "visibility contains an unsupported rule property.";
        if ((0, i.conditionGroup)(t)) {
            if (l(t, "attr") || l(t, "source")) return "visibility groups select attributes on their individual conditions.";
            const n = (0, i.validateConditions)(t, "visibility");
            if (n) return n;
            for (const n of (0, i.conditionRules)(t)) {
                const t = u(n, e, r);
                if (t) return t;
            }
            return null;
        }
        return "string" == typeof t.attr && t.attr.trim() ? void 0 === t.source || "project" === t.source && t.attr.startsWith("project.") ? ("project" === t.source && void 0 !== r ? (0, s.findProjectValue)(r, t.attr).found : !e || e.includes(t.attr)) ? (0, i.validateConditions)(t, "visibility") : `Unknown visibility attribute "${t.attr}".` : "visibility.source must identify a project attribute." : "visibility.attr must identify the controlling attribute.";
    }
    function d(t, {root: e = !1, allowAttr: r = !1} = {}) {
        if ("string" == typeof t) return t.trim() ? null : "classnames must not be empty.";
        if (!Array.isArray(t)) return "classnames must be a string or an array.";
        for (const [n, o] of t.entries()) {
            if ("string" == typeof o && o.trim()) continue;
            if (!o || "object" != typeof o || Array.isArray(o)) return `classnames[${n}] must be a non-empty string or a rule object.`;
            if (Object.keys(o).some(t => !a.has(t))) return `classnames[${n}] contains an unsupported rule property.`;
            if (void 0 !== o.source && ("project" !== o.source || "string" != typeof o.attr || !o.attr.startsWith("project."))) return `classnames[${n}].source must identify a project attribute.`;
            if (e && ("string" != typeof o.attr || !o.attr.trim())) return `classnames[${n}].attr must identify the controlling attribute.`;
            if (!e && !r && l(o, "attr") && "project" !== o.source) return `classnames[${n}].attr is only supported on root rules.`;
            if (r && l(o, "attr") && ("string" != typeof o.attr || !o.attr.trim())) return `classnames[${n}].attr must identify the controlling attribute.`;
            const t = (0, i.validateConditions)(o, `classnames[${n}]`);
            if (t) return t;
            if (l(o, "class") === l(o, "template")) return `classnames[${n}] requires either class or template.`;
            const s = o.class ?? o.template;
            if ("string" != typeof s || !s.trim()) return `classnames[${n}] must have a non-empty class or template.`;
        }
        return null;
    }
    function f(t, e, r, n, o = {}, a, c) {
        const l = d(t, {
            allowAttr: !0
        });
        if (l) return l;
        const f = "string" == typeof e ? e.trim() : "", p = "string" == typeof r ? r.trim() : "";
        if (Array.isArray(t) && t.some(t => "object" == typeof t)) for (const e of t) {
            if ("string" == typeof e) continue;
            const t = e.attr?.trim() || f || p;
            if ((0, i.conditionGroup)(e)) {
                for (const t of (0, i.conditionRules)(e)) {
                    const e = u(t, n, o);
                    if (e) return `Class condition: ${e}`;
                }
                if (!t && !(e.class ?? e.template).includes("{{value}}")) continue;
            }
            if (!t) return "Conditional classnames require a class rule attribute or a content binding.";
            if ("project" === (e.attr ? e.source : f ? c : a) ? !(0, s.findProjectValue)(o, t).found : n && !n.includes(t)) return `Unknown class rule attribute "${t}".`;
        }
        return null;
    }
    function p(t, e = {}, r = null, {interpolateStatic: a = !0, project: c = {}, defaultSource: l} = {}) {
        return (Array.isArray(t) ? t : t ? [ t ] : []).flatMap(t => {
            if ("string" == typeof t) {
                const r = a ? (0, n.interpolateWithArgs)(t.trim(), e, c) : t.trim();
                return r ? [ r ] : [];
            }
            const u = t.attr || "project" !== l ? t : {
                ...t,
                attr: r,
                source: "project"
            }, d = "project" === u.source, f = d ? (0, s.getProjectValue)(c, u.attr) : (0, o.scopedValue)(e, u.attr ?? r);
            if (d || (0, i.conditionGroup)(u) ? !(0, i.matchesVisibility)(u, e, c) : !(0, i.matchesCondition)(u, e, r)) return [];
            return [ (t.class ?? t.template).replaceAll("{{value}}", String(f)) ];
        });
    }
    function m(t, e = null, {interpolateStatic: r = !0, project: a = {}, defaultSource: c} = {}) {
        return (Array.isArray(t) ? t : t ? [ t ] : []).map(t => {
            if ("string" == typeof t) {
                const e = t.trim();
                return r && (0, n.interpolatedTextExpression)(e, a) || JSON.stringify(e);
            }
            const l = "project" === t.source || !t.attr && "project" === c;
            if (l && !(0, i.conditionGroup)(t)) return JSON.stringify(p([ t ], {}, e, {
                project: a,
                defaultSource: c
            }).join(" "));
            const u = l ? JSON.stringify((0, s.getProjectValue)(a, t.attr ?? e)) : (0, o.scopedExpression)(t.attr ?? e), d = `${JSON.stringify(t.class ?? t.template)}.replaceAll('{{value}}', String(${u}))`;
            return `(${(0, i.conditionGroup)(t) ? (0, i.visibilityExpression)(t, a) : (0, i.conditionExpression)(t, e)} ? ${d} : '')`;
        });
    }
}, , , (t, e, r) => {
    r.r(e), r.d(e, {
        RESERVED_HTML_ATTRS: () => s.RESERVED_HTML_ATTRS,
        appendChildNode: () => j,
        createNode: () => g,
        findNode: () => $,
        flattenDisplayTree: () => h,
        flattenTree: () => E,
        getClassRuleOperator: () => f,
        getVisibilityOperator: () => m,
        interpolateWithArgs: () => o.interpolateWithArgs,
        interpolatedTextExpression: () => o.interpolatedTextExpression,
        makeNodeId: () => b,
        moveSibling: () => w,
        previewHtml: () => x,
        previewJsx: () => B,
        previewableElements: () => s.previewableElements,
        removeNode: () => S,
        resolveLiveHtmlAttrs: () => I,
        resolvePreviewText: () => C,
        resolveTagName: () => s.resolveTagName,
        restoreNode: () => O,
        setClassRuleOperator: () => p,
        setVisibilityOperator: () => y,
        updateNode: () => v,
        validateHtmlAttrName: () => s.validateHtmlAttrName
    });
    var n = r(39), i = r(16), o = r(37), s = r(43), a = r(44), c = r(14), l = r(17);
    const u = new Set([ "checked", "disabled", "hidden", "multiple", "muted", "open", "readonly", "required", "selected" ]), d = {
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
    function f(t) {
        if (Object.hasOwn(t, "isEmpty")) return "isEmpty";
        if (Object.hasOwn(t, "isNotEmpty")) return "isNotEmpty";
        if (Object.hasOwn(t, "includes")) return "includes";
        const e = Object.hasOwn(t, "when"), r = Object.hasOwn(t, "notWhen");
        return e && r ? "both" : e ? "when" : r ? "notWhen" : "";
    }
    function p(t, e) {
        const {when: r, notWhen: n, isEmpty: i, isNotEmpty: o, includes: s, ...a} = t;
        return "isEmpty" === e || "isNotEmpty" === e ? {
            ...a,
            [e]: !0
        } : {
            ...a,
            [e]: ("when" === e ? r : "notWhen" === e ? n : s) ?? r ?? n ?? s ?? ""
        };
    }
    function m(t) {
        return f(t);
    }
    function y(t, e) {
        return p(t, e);
    }
    function b() {
        return `el-${Math.random().toString(36).slice(2, 9)}`;
    }
    function g(t = "div") {
        return {
            id: b(),
            tag: t,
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
    function E(t, e = 0, r = null, n = []) {
        return t.forEach((i, o) => {
            n.push({
                node: i,
                depth: e,
                parentId: r,
                index: o,
                siblingCount: t.length
            }), Array.isArray(i.children) && i.children.length > 0 && E(i.children, e + 1, i.id, n);
        }), n;
    }
    function h(t, e = 0) {
        return t.flatMap(t => [ {
            node: t,
            depth: e
        }, ...(0, a.withInnerText)(t, (t.children || []).map(t => h([ t ], e + 1)), (0, a.hasInnerText)(t) ? [ {
            node: t,
            depth: e + 1,
            isText: !0
        } ] : void 0).flat() ]);
    }
    function $(t, e) {
        for (const r of t) {
            if (r.id === e) return r;
            if (Array.isArray(r.children)) {
                const t = $(r.children, e);
                if (t) return t;
            }
        }
        return null;
    }
    function v(t, e, r) {
        return t.map(t => t.id === e ? r(t) : Array.isArray(t.children) && t.children.length > 0 ? {
            ...t,
            children: v(t.children, e, r)
        } : t);
    }
    function j(t, e, r) {
        return e ? v(t, e, t => ({
            ...t,
            children: [ ...t.children || [], r ]
        })) : [ ...t, r ];
    }
    function A(t, e, r) {
        if (!(0, a.hasInnerText)(t) && void 0 === t.textPosition) return {
            ...t,
            children: e
        };
        const n = t.children || [], i = (0, a.innerTextPosition)(t), o = new Set(e.map(t => t.id)), s = new Set(n.map(t => t.id));
        let c = n.slice(0, i).filter(t => o.has(t.id)).length;
        return e.forEach((t, e) => {
            !s.has(t.id) && (e < c || e === c && r > 0) && (c += 1);
        }), _({
            ...t,
            children: e
        }, c);
    }
    function _(t, e) {
        const {textPosition: r, ...n} = t;
        return e ? {
            ...n,
            textPosition: e
        } : n;
    }
    function S(t, e) {
        return t.filter(t => t.id !== e).map(t => A(t, Array.isArray(t.children) ? S(t.children, e) : [], 0));
    }
    function O(t, e) {
        const {node: r, parentId: n, index: i, beforeId: o, afterId: s} = e;
        if (E([ r ]).map(t => t.node.id).some(e => $(t, e))) throw new Error("An element from the deleted subtree already exists.");
        if (n && !$(t, n)) throw new Error("The deleted element’s parent no longer exists.");
        const a = t => {
            const e = [ ...t ], n = e.findIndex(t => t.id === s), a = e.findIndex(t => t.id === o), c = -1 !== n ? n : -1 !== a ? a + 1 : Math.min(i, e.length);
            return e.splice(c, 0, r), e;
        };
        return n ? v(t, n, t => A(t, a(t.children || []), e.beforeText ? 1 : -1)) : a(t);
    }
    function w(t, e, r) {
        const n = t.findIndex(t => t.id === e);
        if (-1 !== n) {
            const e = n + r;
            if (e < 0 || e >= t.length) return t;
            const i = [ ...t ], [o] = i.splice(n, 1), s = t[e];
            if (!s.component && !N.has(s.tag)) {
                const t = [ ...s.children || [] ];
                return t.splice(r < 0 ? t.length : 0, 0, o), i[i.findIndex(t => t.id === s.id)] = A(s, t, r), i;
            }
            return i.splice(e, 0, o), i;
        }
        for (const [n, i] of t.entries()) {
            const o = i.children || [], s = o.findIndex(t => t.id === e);
            if (-1 !== s && (0, a.hasInnerText)(i)) {
                const e = (0, a.innerTextPosition)(i);
                if (r < 0 && s === e || r > 0 && s === e - 1) {
                    const o = [ ...t ];
                    return o[n] = _(i, e - r), o;
                }
            }
            if (-1 !== s && (s + r < 0 || s + r >= o.length)) {
                const e = [ ...o ], [a] = e.splice(s, 1), c = [ ...t ];
                return c[n] = A(i, e, r), c.splice(n + (r < 0 ? 0 : 1), 0, a), c;
            }
            const c = w(o, e, r);
            if (c !== o) {
                const e = [ ...t ];
                return e[n] = A(i, c, r), e;
            }
        }
        return t;
    }
    const N = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]);
    function T(t) {
        const e = t.trim().toLowerCase();
        return d[e] || t.trim();
    }
    function I(t = {}, e = {}, r = {}) {
        const n = {};
        for (const [a, c] of Object.entries(t)) {
            let t = c;
            const l = a.trim();
            if (!l || (0, s.validateHtmlAttrName)(l)) continue;
            if (t && "object" == typeof t) {
                if (!(0, i.matchesVisibility)(t, e, r)) continue;
                t = t.value;
            }
            const d = l.toLowerCase(), f = String(t ?? "").trim().match(o.SINGLE_INTERPOLATION_RE);
            let p = "string" == typeof t ? (0, o.interpolateWithArgs)(t, e, r) : t ?? "";
            if (u.has(d)) if (f) p = Boolean((0, o.bindingValue)(f[1], e, r)); else if ("boolean" != typeof p) {
                const t = String(p).trim().toLowerCase();
                "" === t || "true" === t ? p = !0 : "false" === t && (p = !1);
            }
            n[T(l)] = p;
        }
        return n;
    }
    function V(t, e, r = {}, n = {}) {
        const a = t.trim(), c = a.toLowerCase();
        if (!a || (0, s.validateHtmlAttrName)(a)) return null;
        if (e && "object" == typeof e) {
            if (!(0, i.matchesVisibility)(e, r, n)) return null;
            e = e.value;
        }
        let l = "string" == typeof e ? (0, o.interpolateWithArgs)(e, r, n) : e;
        if (u.has(c)) {
            const t = "string" == typeof e && e.trim().match(o.SINGLE_INTERPOLATION_RE);
            t && (l = Boolean((0, o.bindingValue)(t[1], r, n)));
            const i = String(l ?? "").trim().toLowerCase();
            if (!1 === l || "false" === i) return null;
            if (!0 === l || "" === i || "true" === i) return a;
        }
        return `${a}="${String(l ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"`;
    }
    function R(t, e, r) {
        const n = t.trim(), a = n.toLowerCase();
        if (!n || (0, s.validateHtmlAttrName)(n)) return null;
        const c = T(n);
        if (e && "object" == typeof e) {
            const t = R(n, e.value, r);
            if (!t) return null;
            const o = t.slice(t.indexOf("=") + 1), s = o.startsWith("{") ? o.slice(1, -1) : o;
            return `${c}={${(0, i.visibilityExpression)(e, r)} ? ${s} : undefined}`;
        }
        if (u.has(a)) {
            if (!0 === e) return `${c}={true}`;
            if (!1 === e) return `${c}={false}`;
            const t = String(e ?? "").trim(), n = t.match(o.SINGLE_INTERPOLATION_RE);
            if (n) return `${c}={Boolean(${(0, o.bindingExpression)(n[1], r)})}`;
            if ("" === t || "true" === t.toLowerCase()) return `${c}={true}`;
            if ("false" === t.toLowerCase()) return `${c}={false}`;
        }
        const l = String(e ?? ""), d = l.trim().match(o.SINGLE_INTERPOLATION_RE);
        return d ? `${c}={${(0, o.bindingExpression)(d[1], r)}}` : o.INTERPOLATION_RE.test(l) ? (o.INTERPOLATION_RE.lastIndex = 0, `${c}={${(0, o.interpolatedTextExpression)(l, r)}}`) : `${c}=${JSON.stringify(l)}`;
    }
    function C(t, e = {}, r = {}) {
        const n = (0, o.interpolateWithArgs)("string" == typeof t.text ? t.text : "", e, r), i = "string" == typeof t.bind ? t.bind.trim() : "";
        if (!i || !e || "object" != typeof e) return n;
        if ((0, l.itemField)(i)) return String((0, l.itemContent)(e, i, n));
        const s = "project" === t.bindSource ? (0, o.projectAttribute)(i, r) : (0, l.scopedValue)(e, i);
        return ("string" == typeof s || "number" == typeof s ? String(s) : "") || n;
    }
    function x(t, e = {}, r = 0, u = {}, d = !0, f = {}, p = []) {
        const m = "number" == typeof e ? {} : e || {}, y = "number" == typeof e ? e : r;
        return t.map((t, e) => {
            if (t.repeat) {
                const {repeat: r, ...n} = t;
                return ("project" === t.repeatSource ? (0, l.repeatProjectItems)(f, r) : (0, l.repeatItems)(m, r)).map(t => x([ n ], {
                    ...m,
                    item: t
                }, y, u, d && 0 === e, f, p)).filter(Boolean).join("\n");
            }
            if (t.visibility && !(0, i.matchesVisibility)(t.visibility, m, f)) return "";
            const r = "  ".repeat(y);
            if (t.component) {
                const e = p.find(e => e.id === t.id);
                if (!e) throw new Error(`Missing nested component reference: ${t.component}`);
                const n = t => String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
                let i = n(JSON.stringify((0, c.nestedHtmlBindings)(t.bindings, f)));
                return Object.values(t.bindings || {}).some(t => "object" == typeof t) && (i = i.replace(/\{/g, "&#123;").replace(/\}/g, "&#125;")), `${r}<include src="${n(e.htmlPath)}" caweb-prefix="${n((0, c.nestedPrefix)(t.id))}" caweb-bindings="${i}"></include>`;
            }
            const b = "string" == typeof t.tagBind ? t.tagBind.trim() : "", g = (0, s.resolveTagName)(t.tag, b ? "project" === t.tagBindSource ? (0, o.projectAttribute)(b, f) : m[b] : void 0), E = t.attrs || {}, h = [], $ = "string" == typeof t.bind ? t.bind.trim() : "", v = (0, s.getMetadataBindingKey)(t), j = u[v]?.attrs || {}, A = d && 0 === e, _ = [ ...(0, n.evaluateClassnames)(A ? u.attrs?.classnames : null, m, null, {
                project: f
            }), ...(0, n.evaluateClassnames)(E.classnames, m, t.classBind?.trim() || $ || null, {
                project: f,
                defaultSource: t.classBind?.trim() ? t.classBindSource : t.bindSource
            }), ...(0, n.evaluateClassnames)(j.classnames, m, v || null, {
                project: f
            }) ];
            if (A && m.className && _.push(m.className), _.length > 0) {
                const t = _.join(" ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
                h.push(`class="${t}"`);
            }
            const S = j.id || E.id || (A ? u.attrs?.id : "") || "", O = (0, o.interpolateWithArgs)(S, m, f);
            if (O) {
                const t = O.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
                h.push(`id="${t}"`);
            }
            const w = (0, o.reactStyleObject)({
                ...A ? u.attrs?.style : {},
                ...j.style || {},
                ...E.style || {}
            }, m, f);
            if (Object.keys(w).length > 0) {
                const t = Object.entries(w).map(([t, e]) => `${t.replace(/[A-Z]/g, t => `-${t.toLowerCase()}`)}: ${e}`).join("; ");
                t && h.push(`style="${t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"`);
            }
            if (t.htmlAttrs && "object" == typeof t.htmlAttrs) for (const [e, r] of Object.entries(t.htmlAttrs)) {
                const t = V(e, r, m, f);
                t && h.push(t);
            }
            const T = h.length > 0 ? `<${g} ${h.join(" ")}>` : `<${g}>`;
            if (N.has(g)) return `${r}${T}`;
            const I = C(t, m, f).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), R = Array.isArray(t.children) ? t.children : [];
            if (0 === R.length) return `${r}${T}${I}</${g}>`;
            const P = [ `${r}${T}` ];
            return P.push(...(0, a.withInnerText)(t, R.map(t => x([ t ], m, y + 1, u, !1, f, p)), I.trim() ? `${r}  ${I}` : void 0).filter(Boolean)), P.push(`${r}</${g}>`), P.join("\n");
        }).filter(Boolean).join("\n");
    }
    function P(t, e = {}, r = 2, u = !1, d = [], f = {}, p = []) {
        const m = "  ".repeat(r);
        if (t.repeat) {
            const {repeat: n, ...i} = t;
            return `${m}{__cawebRepeatItems(${"project" === t.repeatSource ? `{ [${JSON.stringify(n)}]: JSON.parse(${JSON.stringify(JSON.stringify((0, l.repeatProjectItems)(f, n)))}) }` : "values"}, ${JSON.stringify(n)}).map((item, index) => (\n${m}  <__CawebRepeatFragment key={index}>\n${m}    {((values) => <>\n${P(i, e, r + 3, u, d, f, p)}\n${m}    </>)({ ...values, item })}\n${m}  </__CawebRepeatFragment>\n${m}))}`;
        }
        if (t.visibility) {
            const {visibility: n, ...o} = t;
            return `${m}{${(0, i.visibilityExpression)(n, f)} && (\n${P(o, e, r + 1, u, d, f, p)}\n${m})}`;
        }
        if (t.component) {
            const e = p.findIndex(e => e.id === t.id);
            if (e < 0) throw new Error(`Missing nested component reference: ${t.component}`);
            const r = (0, c.nestedProjectValues)(t.bindings, f), n = Object.keys(r).length ? `, JSON.parse(${JSON.stringify(JSON.stringify(r))})` : "", i = JSON.stringify(t.bindings || {}), o = n ? `JSON.parse(${JSON.stringify(i)})` : i;
            return `${m}<__CawebNested${e} {...__cawebNestedProps(values, ${JSON.stringify(t.id)}, ${o}${n})} />`;
        }
        const y = (t.tag || "div").trim().toLowerCase(), b = "string" == typeof t.tagBind && t.tagBind.trim() ? t.tagBind.trim() : "";
        let g = y;
        b && !N.has(y) && (g = `Tag${d.length}`, d.push(`const ${g} = ${(0, s.boundTagExpression)(y, b, t.tagBindSource, f)};`));
        const E = t.attrs || {}, h = "string" == typeof t.bind && t.bind.trim() ? t.bind.trim() : "", $ = "project" === t.bindSource ? JSON.stringify(String((0, o.projectAttribute)(h, f))) : `values.${h}`, v = (0, s.getMetadataBindingKey)(t), j = v && e[v] ? e[v] : null, A = u && e.attrs && "object" == typeof e.attrs ? e.attrs : null, _ = [ ...(0, n.collectClassnameExpressions)(A?.classnames, null, {
            project: f
        }), ...(0, n.collectClassnameExpressions)(E.classnames, t.classBind?.trim() || h || null, {
            project: f,
            defaultSource: t.classBind?.trim() ? t.classBindSource : t.bindSource
        }), ...(0, n.collectClassnameExpressions)(j?.attrs?.classnames, v || null, {
            project: f
        }) ];
        u && _.push("values.className");
        const S = [];
        _.length > 0 && S.push(`className={[${_.join(", ")}].filter(Boolean).join(' ')}`);
        const O = j?.attrs?.id || E.id || A?.id || "";
        if (O) {
            const t = "string" == typeof O ? (0, o.interpolatedTextExpression)(O, f) : null;
            S.push(`id={${t ?? JSON.stringify(O)}}`);
        }
        const w = {
            ...A?.style || {},
            ...j?.attrs?.style || {},
            ...E.style || {}
        };
        if (Object.keys(w).length > 0) {
            const t = (0, o.styleObjectExpression)(w, f);
            "{}" !== t && S.push(`style={${t}}`, `ref={${o.EMPTY_STYLE_REF_EXPRESSION}}`);
        }
        if (t.htmlAttrs && "object" == typeof t.htmlAttrs) for (const [e, r] of Object.entries(t.htmlAttrs)) {
            const t = R(e, r, f);
            t && S.push(t);
        }
        const T = S.length > 0 ? `<${g} ${S.join(" ")}>` : `<${g}>`;
        if (N.has(y)) return `${m}${T.slice(0, -1)} />`;
        const I = Array.isArray(t.children) ? t.children : [], V = "string" == typeof t.text ? t.text : "", C = (0, o.interpolatedTextExpression)(V, f), x = (0, l.itemField)(h) ? `__cawebItemContent(values, ${JSON.stringify(h)}, ${C ?? JSON.stringify(V)})` : V ? `${$} || ${C ?? JSON.stringify(V)}` : `${$} ?? ''`;
        if (0 === I.length) return h ? `${m}${T}{${x}}</${g}>` : `${m}${T}${C ? `{${C}}` : V}</${g}>`;
        const B = [ `${m}${T}` ];
        let L;
        return h ? L = `${m}  {${x}}` : V.trim() && (L = `${m}  ${C ? `{${C}}` : V}`), B.push(...(0, a.withInnerText)(t, I.map(t => P(t, e, r + 1, !1, d, f, p)), L)), B.push(`${m}</${g}>`), B.join("\n");
    }
    function B(t, e, r = {}, n = {}, s = {}, a = []) {
        const c = function(t = "") {
            return t.split("-").filter(Boolean).map(t => t.charAt(0).toUpperCase() + t.slice(1)).join("");
        }(t) || "Component", l = [], u = 1 !== e.length || e[0].visibility || e[0].repeat ? [ "    <>", ...e.map((t, e) => P(t, r, 3, 0 === e, l, s, a)), "    </>" ].join("\n") : P(e[0], r, 2, !0, l, s, a), d = l.length > 0 ? `${l.map(t => `  ${t}`).join("\n")}\n` : "", f = new Set(E(e).flatMap(t => {
            const e = Object.values(t.node.htmlAttrs || {}).flatMap(t => {
                const e = t && "object" == typeof t ? t : null, r = e ? e.value : t;
                return [ ...(0, i.conditionRules)(e).filter(t => "project" !== t.source).map(t => t.attr), ..."string" == typeof r ? [ ...r.matchAll(o.INTERPOLATION_RE) ].map(t => t[1]) : [] ];
            }), r = "string" == typeof t.node.text ? [ ...t.node.text.matchAll(o.INTERPOLATION_RE) ].map(t => t[1]) : [], n = t.node.attrs?.classnames, s = (Array.isArray(n) ? n : [ n ]).flatMap(t => "string" == typeof t ? [ ...t.matchAll(o.INTERPOLATION_RE) ].map(t => t[1]) : []), a = [ t.node.visibility, ...Array.isArray(n) ? n : [], ...Object.values(t.node.attrs?.style || {}) ].flatMap(t => [ t, ...(0, i.conditionRules)(t) ]).filter(t => "project" !== t?.source).map(t => t?.attr);
            return [ "project" === t.node.repeatSource ? void 0 : t.node.repeat, "project" === t.node.bindSource ? void 0 : t.node.bind?.trim(), "project" === t.node.tagBindSource ? void 0 : t.node.tagBind?.trim(), ...a, ...e, ...r, ...s ];
        }).filter(Boolean)), p = Object.entries(n || {}).filter(([t, e]) => f.has(t) && void 0 !== e), m = p.length > 0 ? `  // Live Controls args: ${JSON.stringify(Object.fromEntries(p))}\n` : "", y = a.map((t, e) => `import __CawebNested${e} from ${JSON.stringify(t.jsxImport)};`).join("\n");
        return `import defaultAttributes from './default-attributes.json';\nimport './styles.scss';\n${E(e).some(({node: t}) => t.repeat) ? "import { Fragment as __CawebRepeatFragment } from 'react';\nimport { repeatItems as __cawebRepeatItems, itemValue as __cawebItemValue, itemContent as __cawebItemContent } from '@caweb/storybook/utils/itemBindings.js';\n" : ""}${a.length ? `import { nestedProps as __cawebNestedProps } from '@caweb/storybook/utils/nestedComponents.js';\n${y}\n` : ""}\nexport default function ${c}(props) {\n  const values = { ...defaultAttributes, ...props };\n${d}${m}\n  return (\n${u}\n  );\n}\n`;
    }
}, (t, e, r) => {
    r.r(e), r.d(e, {
        RESERVED_HTML_ATTRS: () => l,
        boundTagExpression: () => h,
        getMetadataBindingKey: () => v,
        previewableElements: () => O,
        resolveTagName: () => E,
        sanitizeNodesForSave: () => _,
        validateBindings: () => j,
        validateClassnames: () => n.validateClassnames,
        validateElementClassnames: () => n.validateElementClassnames,
        validateHtmlAttrName: () => y,
        validateHtmlAttrValue: () => b,
        validateNode: () => A,
        validateVisibilityRule: () => n.validateVisibilityRule
    });
    var n = r(39), i = r(37), o = r(14), s = r(17), a = r(16), c = r(15);
    const l = new Set([ "class", "classname", "id", "style", "data-bind", "data-tag-bind" ]), u = /^[a-z][a-z0-9-]*$/, d = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/, f = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]), p = new Map([ [ "text", "string" ], [ "color", "string" ], [ "select", "string" ], [ "radio", "string" ], [ "inline-radio", "string" ], [ "number", "number" ], [ "range", "number" ] ]), m = new Set([ "file", "object", "boolean", "check", "inline-check", "multi-select" ]);
    function y(t) {
        const e = String(t || "").trim();
        return e ? d.test(e) ? l.has(e.toLowerCase()) ? `"${e}" is reserved; use its dedicated field above.` : null : `"${e}" is not a valid HTML attribute name.` : null;
    }
    function b(t, e, r = {}) {
        if (null == t || [ "string", "number", "boolean" ].includes(typeof t)) return null;
        if ("object" != typeof t || Array.isArray(t) || Object.keys(t).some(t => ![ "attr", "source", "when", "notWhen", "isEmpty", "isNotEmpty", "includes", "all", "any", "value" ].includes(t))) return "must be a literal or conditional attribute rule.";
        const {value: i, ...o} = t, s = (0, n.validateVisibilityRule)(o, e, r);
        return s ? s.replace(/^Unknown visibility attribute /, "references unknown attribute ").replace(/^visibility/, "attribute condition") : ![ "string", "number", "boolean" ].includes(typeof i) || "number" == typeof i && !Number.isFinite(i) ? "requires a string, finite number, or boolean value." : null;
    }
    function g(t) {
        if ("string" != typeof t) return !1;
        const e = t.trim().toLowerCase();
        return u.test(e) && !f.has(e);
    }
    function E(t, e) {
        const r = String(t || "div").trim().toLowerCase();
        return g(e) ? e.trim().toLowerCase() : r;
    }
    function h(t, e, r, n = {}) {
        if ("project" === r) return JSON.stringify(E(t, (0, i.projectAttribute)(e, n)));
        const o = `values[${JSON.stringify(e)}]`, s = `${o}.trim().toLowerCase()`;
        return `typeof ${o} === 'string' && /${u.source}/.test(${s}) && !${JSON.stringify([ ...f ])}.includes(${s}) ? ${s} : ${JSON.stringify(t)}`;
    }
    function $(t) {
        if (void 0 !== t) return Array.isArray(t) ? t : Object.keys(t).filter(t => "attrs" !== t);
    }
    function v(t) {
        return ("string" == typeof t?.metadataBind ? t.metadataBind.trim() : "") || ("project" !== t?.bindSource && "string" == typeof t?.bind ? t.bind.trim() : "");
    }
    function j(t, e, r, n = !1, i = {}) {
        const o = $(e);
        for (const a of [ "bind", "tagBind", "classBind", "metadataBind" ]) {
            const l = t[a], u = t[`${a}Source`];
            if (void 0 !== u && ("project" !== u || ![ "bind", "tagBind", "classBind" ].includes(a))) return `Invalid ${a} source.`;
            if ("project" === u) {
                const t = (0, c.findProjectValue)(i, l);
                if (!t.found) return `Unknown ${a} project attribute "${l || ""}".`;
                const e = t.value;
                if ("classBind" === a) continue;
                if (null != e && "" !== e && ("tagBind" === a ? !g(e) : ![ "string", "number" ].includes(typeof e) || "number" == typeof e && !Number.isFinite(e))) return `${a} project attribute "${l}" has an incompatible value.`;
                continue;
            }
            if (void 0 === l || "" === l) continue;
            if ("string" != typeof l) return `${a} must be a string.`;
            const d = l.trim();
            if (!d) continue;
            if (d.startsWith("item.")) {
                if (!n || !(0, s.itemField)(d)) return `${a} references an invalid repeat item field "${d}".`;
                if ("tagBind" === a || "metadataBind" === a) return `${a} does not support repeat item fields.`;
                continue;
            }
            if (o && !o.includes(d)) return `Unknown ${a} attribute "${d}".`;
            if ("classBind" === a || "metadataBind" === a) continue;
            if (e && !Array.isArray(e)) {
                const t = e[d] || {}, r = "string" == typeof t.control ? t.control : t.control?.type, n = ("string" == typeof t.type ? t.type : t.type?.name) || p.get(r);
                if (m.has(r) || !("tagBind" === a ? "string" === n : [ "string", "number" ].includes(n))) return "tagBind" === a ? `tagBind attribute "${d}" must produce strings containing valid non-void HTML tags.` : `bind attribute "${d}" must produce string or number content, not files, objects, arrays, or booleans.`;
                const i = t.options ?? t.control?.options;
                if (Array.isArray(i)) for (const t of i) {
                    const e = t && "object" == typeof t ? t.value : t;
                    if ("tagBind" === a ? !g(e) : ![ "string", "number" ].includes(typeof e) || "number" == typeof e && !Number.isFinite(e)) return `${a} attribute "${d}" has an incompatible option value.`;
                }
            }
            const f = r?.[d];
            if (null != f && "" !== f && ("tagBind" === a ? !g(f) : ![ "string", "number" ].includes(typeof f) || "number" == typeof f && !Number.isFinite(f))) return `${a} attribute "${d}" has an incompatible current value.`;
        }
        return null;
    }
    function A(t, e = "root", r, l, d = !1, f = {}) {
        if (!t || "object" != typeof t || Array.isArray(t)) return `${e} must be an object.`;
        if ("string" != typeof t.tag || !u.test(t.tag.trim())) return `${e}.tag must be a lowercase HTML tag name.`;
        const p = $(r);
        if (void 0 !== t.repeatSource && "project" !== t.repeatSource) return `${e}.repeatSource is invalid.`;
        if ("project" === t.repeatSource && !t.repeat) return `${e}.repeat must identify a project array.`;
        if (void 0 !== t.repeat && "" !== t.repeat) {
            if (d) return `${e}.repeat does not support nested repeats.`;
            if ("string" != typeof t.repeat || !t.repeat.trim()) return `${e}.repeat must identify an array attribute.`;
            if ("project" !== t.repeatSource) {
                if (p && !p.includes(t.repeat)) return `${e}.repeat references unknown attribute "${t.repeat}".`;
                const n = r?.[t.repeat]?.type;
                if (r && !Array.isArray(r) && "array" !== n && "array" !== n?.name) return `${e}.repeat attribute "${t.repeat}" must have type array.`;
            }
            try {
                "project" === t.repeatSource ? (0, s.repeatProjectItems)(f, t.repeat) : (0, s.repeatItems)(l, t.repeat);
            } catch (t) {
                return `${e}.${t.message}`;
            }
            d = !0;
        }
        const m = [ t.bind, t.tagBind, t.classBind, t.metadataBind, ...[ t.visibility, ...Array.isArray(t.attrs?.classnames) ? t.attrs.classnames : [], ...Object.values(t.attrs?.style || {}), ...Object.values(t.htmlAttrs || {}) ].flatMap(t => [ t?.attr, ...(0, a.conditionRules)(t).map(t => t.attr) ]) ].filter(t => "string" == typeof t && t.startsWith("item.")), g = [ ...JSON.stringify({
            ...t,
            children: []
        }).matchAll(/\{\{\s*(item\.[^{}\s]+)\s*\}\}/g) ].map(t => t[1]);
        for (const t of [ ...m, ...g ]) if (!d || !(0, s.itemField)(t)) return `${e} references an invalid repeat item field "${t}".`;
        const E = p && [ ...p, ...m ], h = (0, n.validateVisibilityRule)(t.visibility, E, f);
        if (h) return `${e}.${h}`;
        if (void 0 !== t.component) {
            if (d) return `${e}: referenced components inside repeats are not supported.`;
            if ("string" != typeof t.component || !t.component.trim()) return `${e}.component must be a non-empty component directory.`;
            try {
                (0, o.nestedPrefix)(t.id);
            } catch (t) {
                return `${e}.id: ${t.message}`;
            }
            if (void 0 !== t.children && (!Array.isArray(t.children) || t.children.length)) return `${e}.children must be empty for a referenced component.`;
            if (void 0 !== t.bindings) {
                if (!t.bindings || "object" != typeof t.bindings || Array.isArray(t.bindings)) return `${e}.bindings must be an object.`;
                for (const [r, n] of Object.entries(t.bindings)) if (!n || "object" != typeof n || Array.isArray(n)) {
                    if (!r || "string" != typeof n || !n.trim()) return `${e}.bindings must map child attributes to parent or project attributes.`;
                    if (p && !p.includes(n)) return `${e}.bindings references unknown parent attribute "${n}".`;
                } else {
                    if (!r || "project" !== n.source || "string" != typeof n.attr || !n.attr.startsWith("project.") || Object.keys(n).some(t => ![ "source", "attr" ].includes(t))) return `${e}.bindings contains an invalid project binding.`;
                    if (!(0, c.findProjectValue)(f, n.attr).found) return `${e}.bindings references unknown project attribute "${n.attr}".`;
                }
            }
            return null;
        }
        if (void 0 !== t.attrs) {
            if (!t.attrs || "object" != typeof t.attrs || Array.isArray(t.attrs)) return `${e}.attrs must be an object.`;
            if (void 0 !== t.attrs.classnames) {
                const r = (0, n.validateElementClassnames)(t.attrs.classnames, t.classBind, t.bind, E, f, t.bindSource, t.classBindSource);
                if (r) return `${e}.attrs.classnames ${r}`;
            }
            if (void 0 !== t.attrs.id && "string" != typeof t.attrs.id) return `${e}.attrs.id must be a string.`;
            if (void 0 !== t.attrs.style) {
                const r = (0, i.validateStyle)(t.attrs.style, E, f);
                if (r) return `${e}.${r}`;
            }
        }
        const v = j(t, r, l, d, f);
        if (v) return `${e}.${v}`;
        if (void 0 !== t.htmlAttrs) {
            if (!t.htmlAttrs || "object" != typeof t.htmlAttrs || Array.isArray(t.htmlAttrs)) return `${e}.htmlAttrs must be an object.`;
            for (const [r, n] of Object.entries(t.htmlAttrs)) {
                if (!r.trim()) continue;
                const t = y(r);
                if (t) return `${e}.htmlAttrs ${t}`;
                const i = b(n, E, f);
                if (i) return `${e}.htmlAttrs["${r}"] ${i}`;
            }
        }
        if (void 0 !== t.children) {
            if (!Array.isArray(t.children)) return `${e}.children must be an array.`;
            for (const [n, i] of t.children.entries()) {
                const t = A(i, `${e}.children[${n}]`, r, l, d, f);
                if (t) return t;
            }
        }
        return void 0 !== t.textPosition && (!Number.isInteger(t.textPosition) || t.textPosition < 0 || t.textPosition > (t.children?.length ?? 0)) ? `${e}.textPosition must be an integer between 0 and the number of children.` : null;
    }
    function _(t = [], e, r, n = {}) {
        const i = [];
        return {
            nodes: t.map((t, o) => {
                const s = A(t, `elements[${o}]`, e, r, !1, n);
                return s && i.push(s), s ? t : S(t);
            }),
            errors: i
        };
    }
    function S(t) {
        return {
            ...t,
            htmlAttrs: Object.fromEntries(Object.entries(t.htmlAttrs || {}).filter(([t]) => t.trim()).map(([t, e]) => [ t.trim(), e ])),
            children: (t.children || []).map(S)
        };
    }
    function O(t, e, r, o = !1, c = {}) {
        return t.map(t => {
            const l = o || Boolean(t.repeat), u = $(e), d = [ t.bind, t.classBind, ...[ t.visibility, ...Array.isArray(t.attrs?.classnames) ? t.attrs.classnames : [], ...Object.values(t.attrs?.style || {}), ...Object.values(t.htmlAttrs || {}) ].flatMap(t => [ t?.attr, ...(0, a.conditionRules)(t).map(t => t.attr) ]) ].filter(t => l && (0, s.itemField)(t)), f = u && [ ...u, ...d ], p = t.attrs?.classnames, {visibility: m, ...y} = t;
            return {
                ...y,
                ...j({
                    bind: t.bind,
                    bindSource: t.bindSource
                }, e, r, l, c) ? {
                    bind: "",
                    bindSource: void 0
                } : {},
                ...j({
                    tagBind: t.tagBind,
                    tagBindSource: t.tagBindSource
                }, e, r, l, c) ? {
                    tagBind: "",
                    tagBindSource: void 0
                } : {},
                ...j({
                    metadataBind: t.metadataBind
                }, e, void 0, l) ? {
                    metadataBind: ""
                } : {},
                ...(0, n.validateVisibilityRule)(m, f, c) || void 0 === m ? {} : {
                    visibility: m
                },
                attrs: {
                    ...t.attrs,
                    ...void 0 !== t.attrs?.style ? {
                        style: Object.fromEntries(Object.entries(t.attrs.style || {}).filter(([t, e]) => !(0, i.validateStyle)({
                            [t]: e
                        }, f, c)))
                    } : {},
                    classnames: Array.isArray(p) ? p.filter(e => !(0, n.validateElementClassnames)([ e ], t.classBind, t.bind, f, c, t.bindSource, t.classBindSource)) : p
                },
                ...void 0 !== t.htmlAttrs ? {
                    htmlAttrs: Object.fromEntries(Object.entries(t.htmlAttrs || {}).filter(([, t]) => !b(t, f, c)))
                } : {},
                children: O(t.children || [], e, r, l, c)
            };
        });
    }
}, (t, e, r) => {
    function n(t) {
        return Math.min(t.textPosition ?? 0, t.children?.length ?? 0);
    }
    function i(t) {
        return Boolean(t.text || t.bind?.trim());
    }
    function o(t, e, r) {
        if (void 0 === r) return e;
        const i = n(t);
        return [ ...e.slice(0, i), r, ...e.slice(i) ];
    }
    r.r(e), r.d(e, {
        hasInnerText: () => i,
        innerTextPosition: () => n,
        withInnerText: () => o
    });
}, , , , , , , , , , , , , , , , , , , (t, e, r) => {
    r.r(e), r.d(e, {
        LIVE_PREVIEW_CLEAR_EVENT: () => p.LIVE_PREVIEW_CLEAR_EVENT,
        LIVE_PREVIEW_EVENT: () => p.LIVE_PREVIEW_EVENT,
        LIVE_PREVIEW_READY_EVENT: () => p.LIVE_PREVIEW_READY_EVENT,
        elementBuilderPreviewDecorator: () => h
    });
    var n = r(1), i = r(5), o = r(39), s = r(16), a = r(42), c = r(43), l = r(37), u = r(44), d = r(14), f = r(17), p = r(9), m = r(2);
    const y = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]), b = new Map;
    class g extends n.default.Component {
        constructor(t) {
            super(t), this.state = {
                error: null
            };
        }
        static getDerivedStateFromError(t) {
            return {
                error: t
            };
        }
        componentDidUpdate(t) {
            !this.state.error || t.values === this.props.values && t.project === this.props.project || this.setState({
                error: null
            });
        }
        render() {
            return this.state.error ? (0, m.jsxDEV)("div", {
                role: "alert",
                children: [ "Nested component preview error: ", this.state.error.message ]
            }, void 0, !0) : this.props.children;
        }
    }
    function E(t, e = {}, r = {}, i = "root", p = !1, h = {}, $ = []) {
        if (t.repeat) {
            const {repeat: n, ...o} = t;
            return ("project" === t.repeatSource ? (0, f.repeatProjectItems)(h, n) : (0, f.repeatItems)(r, n)).map((t, n) => E(o, e, {
                ...r,
                item: t
            }, `${i}-${n}`, p, h, $));
        }
        if (t.visibility && !(0, s.matchesVisibility)(t.visibility, r, h)) return null;
        if (t.component) {
            const e = $.find(e => e.id === t.id);
            if (!e?.moduleUrl) throw new Error(`Missing nested component reference: ${t.component}`);
            const o = (v = e.moduleUrl, b.has(v) || b.set(v, n.default.lazy(() => import(/* @vite-ignore */ v))), b.get(v));
            return (0, m.jsxDEV)(g, {
                values: r,
                project: h,
                children: (0, m.jsxDEV)(n.default.Suspense, {
                    fallback: (0, m.jsxDEV)("span", {
                        children: "Loading component..."
                    }, void 0, !1),
                    children: (0, m.jsxDEV)(o, {
                        ...(0, d.nestedProps)(r, t.id, t.bindings, (0, d.nestedProjectValues)(t.bindings, h))
                    }, void 0, !1)
                }, void 0, !1)
            }, `${i}-${e.moduleUrl}`, !1);
        }
        var v;
        const j = "string" == typeof t.tagBind && t.tagBind.trim() ? t.tagBind.trim() : "", A = (0, c.resolveTagName)(t.tag, j ? "project" === t.tagBindSource ? (0, l.projectAttribute)(j, h) : r[j] : void 0), _ = t.attrs || {}, S = "string" == typeof t.bind && t.bind.trim() ? t.bind.trim() : "", O = (0, c.getMetadataBindingKey)(t), w = O && e[O] ? e[O] : null, N = p && e.attrs && "object" == typeof e.attrs ? e.attrs : null, T = [ ...(0, o.evaluateClassnames)(N?.classnames, r, null, {
            project: h
        }), ...(0, o.evaluateClassnames)(_.classnames, r, t.classBind?.trim() || S || null, {
            project: h,
            defaultSource: t.classBind?.trim() ? t.classBindSource : t.bindSource
        }), ...(0, o.evaluateClassnames)(w?.attrs?.classnames, r, O || null, {
            project: h
        }) ];
        p && r.className && T.push(r.className);
        const I = {
            key: i,
            ...(0, a.resolveLiveHtmlAttrs)(t.htmlAttrs, r, h)
        }, V = T.filter(Boolean).join(" ");
        V && (I.className = V);
        const R = w?.attrs?.id || _.id || N?.id || "", C = (0, a.interpolateWithArgs)(R, r, h);
        C && (I.id = C);
        const x = {
            ...N?.style || {},
            ...w?.attrs?.style || {},
            ..._.style || {}
        }, P = (0, l.reactStyleObject)(x, r, h);
        if (Object.keys(P).length > 0 && (I.style = P), I.ref = t => {
            "" === t?.getAttribute("style") && t.removeAttribute("style");
        }, y.has(A)) return n.default.createElement(A, I);
        const B = Array.isArray(t.children) ? t.children : [], L = (0, a.interpolateWithArgs)("string" == typeof t.text ? t.text : "", r, h), W = S ? "project" === t.bindSource ? String((0, l.projectAttribute)(S, h)) : (0, f.scopedValue)(r, S) : void 0, D = (0, u.withInnerText)(t, B.map((t, n) => E(t, e, r, t.id || `${i}-${n}`, !1, h, $)), S ? (0, f.itemField)(S) ? (0, f.itemContent)(r, S, L) : W || L : L || void 0);
        return n.default.createElement(A, I, ...D);
    }
    function h(t, e) {
        const [r, n] = (0, i.useState)(null);
        if ((0, i.useEffect)(() => {
            const t = i.addons.getChannel(), r = t => {
                t && t.storyId === e.id && n(t);
            }, o = t => {
                t?.storyId && t.storyId !== e.id || n(e => t?.ownerId && e?.ownerId !== t.ownerId ? e : null);
            };
            return t.on(p.LIVE_PREVIEW_EVENT, r), t.on(p.LIVE_PREVIEW_CLEAR_EVENT, o), t.emit(p.LIVE_PREVIEW_READY_EVENT, {
                storyId: e.id
            }), () => {
                t.off(p.LIVE_PREVIEW_EVENT, r), t.off(p.LIVE_PREVIEW_CLEAR_EVENT, o);
            };
        }, [ e.id ]), !r || !Array.isArray(r.elements)) return (0, m.jsxDEV)(t, {}, void 0, !1);
        const o = {
            ...r.args || {},
            ...e.args || {}
        }, s = t => {
            try {
                return (0, m.jsxDEV)(m.Fragment, {
                    children: r.elements.map((e, n) => E(e, r.attributes || {}, {
                        ...o,
                        ...t
                    }, e.id || `live-${n}`, 0 === n, r.projectAttributes || {}, r.references || []))
                }, void 0, !1);
            } catch (t) {
                return (0, m.jsxDEV)("div", {
                    role: "alert",
                    children: [ "Element preview error: ", t.message ]
                }, void 0, !0);
            }
        };
        return (0, m.jsxDEV)(t, {
            originalStoryFn: t => (0, m.jsxDEV)(s, {
                ...t
            }, void 0, !1)
        }, void 0, !1);
    }
}, (t, e, r) => {
    r.r(e), r.d(e, {
        scssBuilderPreviewDecorator: () => s
    });
    r(1);
    var n = r(5), i = r(9), o = r(2);
    function s(t, e) {
        return (0, n.useEffect)(() => {
            const t = n.addons.getChannel(), r = globalThis.__CAWEB_STORYBOOK_OPTIONS__ ?? {};
            let o;
            const s = new Map;
            let a, c, l;
            const u = (t, e) => {
                const r = t.getAttribute("data-caweb-stylesheet");
                if (r) return r === e;
                const n = (t => {
                    const e = t.getAttribute("data-vite-dev-id");
                    if (!e) return null;
                    let r = e.split(/[?#]/, 1)[0];
                    try {
                        r = new URL(r, window.location.href).pathname;
                    } catch {}
                    try {
                        return decodeURIComponent(r).replace(/\\/g, "/");
                    } catch {
                        return r.replace(/\\/g, "/");
                    }
                })(t), i = e.replace(/\\/g, "/").replace(/^\/+/, "");
                return n === `/${i}` || n?.endsWith(`/${i}`);
            }, d = t => t.hasAttribute("data-caweb-main-styles") || r.entry && u(t, r.entry), f = () => document.querySelectorAll("style[data-caweb-main-styles], style[data-caweb-stylesheet], style[data-vite-dev-id]"), p = () => {
                const t = document.querySelectorAll("style[data-caweb-scss-entry]");
                return t.length ? t[t.length - 1].getAttribute("data-caweb-scss-entry") : "";
            }, m = () => {
                for (const [t, e] of s) null === e ? t.removeAttribute("media") : t.setAttribute("media", e);
                s.clear();
            }, y = () => {
                if (o) {
                    for (const t of f()) (d(t) || u(t, a)) && (s.has(t) || s.set(t, t.getAttribute("media")), t.setAttribute("media", "not all"));
                    document.head.lastElementChild !== o && document.head.append(o);
                }
            }, b = t => {
                t?.storyId && t.storyId !== e.id || t?.ownerId && t.ownerId !== c || (o?.remove(), o = null, m(), a = null, c = null);
            }, g = r => {
                r?.storyId === e.id && "string" == typeof r.css && (void 0 !== r.entry && r.entry !== p() || ("string" == typeof r.stylesheet && r.stylesheet && [ ...f() ].some(d) ? (a !== r.stylesheet && m(), a = r.stylesheet, o || (o = document.createElement("style"), o.setAttribute("data-caweb-scss-preview", "")), c = r.ownerId, o.textContent = r.css, y()) : t.emit(i.SCSS_PREVIEW_CLEAR_EVENT, {
                    storyId: e.id,
                    error: "The SCSS preview target or main stylesheet was not found. Restart Storybook."
                })));
            }, E = (r = !1) => {
                const n = p(), o = n !== l;
                l = n, t.emit(i.SCSS_PREVIEW_READY_EVENT, {
                    storyId: e.id,
                    entry: n,
                    changed: r || o
                });
            }, h = new MutationObserver(t => {
                y();
                t.some(t => 1 === t.target.nodeType && t.target.hasAttribute("data-caweb-scss-entry") || [ ...t.addedNodes, ...t.removedNodes ].some(t => 1 === t.nodeType && t.hasAttribute("data-caweb-scss-entry"))) && E(!0);
            });
            h.observe(document.head, {
                childList: !0,
                subtree: !0,
                attributes: !0,
                attributeFilter: [ "data-caweb-scss-entry" ]
            });
            const $ = t => {
                t?.storyId === e.id && t.request && E();
            };
            return t.on(i.SCSS_PREVIEW_EVENT, g), t.on(i.SCSS_PREVIEW_CLEAR_EVENT, b), t.on(i.SCSS_PREVIEW_READY_EVENT, $), E(), () => {
                h.disconnect(), t.off(i.SCSS_PREVIEW_EVENT, g), t.off(i.SCSS_PREVIEW_CLEAR_EVENT, b), t.off(i.SCSS_PREVIEW_READY_EVENT, $), b();
            };
        }, [ e.id ]), (0, o.jsxDEV)(t, {}, void 0, !1);
    }
} ], o = {};

function s(t) {
    var e = o[t];
    if (void 0 !== e) return e.exports;
    var r = o[t] = {
        exports: {}
    };
    return i[t](r, r.exports, s), r.exports;
}

s.d = (t, e) => {
    for (var r in e) s.o(e, r) && !s.o(t, r) && Object.defineProperty(t, r, {
        enumerable: !0,
        get: e[r]
    });
}, s.o = (t, e) => Object.hasOwn(t, e), s.r = t => Object.defineProperties(t, {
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
        createValidationDecorator: () => d,
        default: () => f
    });
    var t = s(5), e = s(63), r = s(64), n = s(9), i = s(12), o = s(13), c = s(2);
    const l = new Map, u = (t = {}, e = {}, r) => {
        const n = {};
        return Object.entries(e).forEach(([e, i]) => {
            const o = i?.validation;
            if (!i?.name || i?.table?.disable || !o) return;
            const {itemField: s, ...a} = o, c = t[e];
            if (s && Array.isArray(c)) for (const t of c) {
                if (!t || "object" != typeof t) continue;
                const e = r(t[s] ?? "", a);
                if (!e.valid) {
                    n[i.name] = `"${t.label || "Item"}": ${e.reason}`;
                    break;
                }
            } else if ("string" == typeof c || a.required) {
                const t = r(c ?? "", a);
                t.valid || (n[i.name] = t.reason);
            }
        }), n;
    };
    function d(e) {
        if ("function" != typeof e) throw new Error("A validation callback is required.");
        return (r, i) => {
            const [o] = (0, t.useArgs)(), [s, a] = (0, t.useState)(null), [d, f] = (0, t.useState)(null);
            return (0, t.useEffect)(() => function(t, e, r) {
                const i = t => {
                    t?.storyId === e && r(t.argTypes);
                };
                return t.on(n.CONTROLS_PREVIEW_EVENT, i), t.emit(n.CONTROLS_PREVIEW_READY_EVENT, {
                    storyId: e
                }), () => t.off(n.CONTROLS_PREVIEW_EVENT, i);
            }(t.addons.getChannel(), i.id, t => {
                a({
                    storyId: i.id,
                    argTypes: t
                });
            }), [ i.id ]), (0, t.useEffect)(() => {
                const e = t.addons.getChannel(), r = t => {
                    t?.storyId === i.id && f(t);
                };
                return e.on(n.NESTED_CONTROLS_EVENT, r), e.emit(n.NESTED_CONTROLS_READY_EVENT, {
                    storyId: i.id
                }), () => e.off(n.NESTED_CONTROLS_EVENT, r);
            }, [ i.id ]), (0, t.useEffect)(() => {
                const t = {
                    ...s?.storyId === i.id && s.argTypes || l.get(i.id) || {},
                    ...d?.storyId === i.id ? d.argTypes : {}
                }, r = u(o, t, e);
                try {
                    window.parent.__CAWEB_CONTROL_ERRORS__ = r, window.parent.dispatchEvent(new CustomEvent("caweb:control-errors"));
                } catch (t) {
                    if ("SecurityError" !== t?.name) throw t;
                    console.warn("Control validation cannot access a cross-origin parent frame.", t);
                }
            }, [ o, i.id, s, d ]), (0, c.jsxDEV)(r, {}, void 0, !1);
        };
    }
    const f = {
        initialGlobals: {
            [i.PROJECT_CONDITION_GLOBAL]: !0
        },
        parameters: {
            layout: "fullscreen",
            controls: {
                expanded: !0,
                sort: "none"
            },
            docs: {
                controls: {
                    sort: "none"
                }
            }
        },
        argTypesEnhancers: [ t => {
            const {argTypes: e} = (0, i.applyPriorityOrder)(t.argTypes || {});
            return t.id && l.set(t.id, e), e;
        } ],
        decorators: [ e => {
            const [r, n] = (0, t.useArgs)();
            return (0, t.useEffect)(() => {
                const t = {};
                Object.keys(r).forEach(e => {
                    const n = (0, o.parseArrayConditionMirror)(e);
                    if (!n) return;
                    const i = (0, o.matchesArrayControlCondition)(n, r[n.arg]);
                    Boolean(r[e]) !== i && (t[e] = i);
                }), Object.keys(t).length > 0 && n(t);
            }, [ r, n ]), (0, c.jsxDEV)(e, {}, void 0, !1);
        }, e.elementBuilderPreviewDecorator, r.scssBuilderPreviewDecorator ]
    };
})();

const c = a.createValidationDecorator, l = a.default;

export { c as createValidationDecorator, l as default };
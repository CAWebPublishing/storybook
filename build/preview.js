import * as t from "storybook/preview-api";

import * as e from "react";

import * as r from "react/jsx-dev-runtime";

var n = {
    50(t, e, r) {
        r.r(e), r.d(e, {
            LIVE_PREVIEW_CLEAR_EVENT: () => u.LIVE_PREVIEW_CLEAR_EVENT,
            LIVE_PREVIEW_EVENT: () => u.LIVE_PREVIEW_EVENT,
            LIVE_PREVIEW_READY_EVENT: () => u.LIVE_PREVIEW_READY_EVENT,
            elementBuilderPreviewDecorator: () => p
        });
        var n = r(3), i = r(49), s = r(22), o = r(28), a = r(29), l = r(23), c = r(30), u = r(8), d = r(1);
        const f = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]);
        function m(t, e = {}, r = {}, i = "root", u = !1) {
            if (t.visibility && !(0, s.matchesCondition)(t.visibility, r)) return null;
            const d = "string" == typeof t.tagBind && t.tagBind.trim() ? t.tagBind.trim() : "", p = (0, a.resolveTagName)(t.tag, d ? r[d] : void 0), y = t.attrs || {}, b = "string" == typeof t.bind && t.bind.trim() ? t.bind.trim() : "", g = (0, a.getMetadataBindingKey)(t), h = g && e[g] ? e[g] : null, E = u && e.attrs && "object" == typeof e.attrs ? e.attrs : null, $ = [ ...(0, s.evaluateClassnames)(E?.classnames, r), ...(0, s.evaluateClassnames)(y.classnames, r, t.classBind?.trim() || b || null), ...(0, s.evaluateClassnames)(h?.attrs?.classnames, r, g || null) ];
            u && r.className && $.push(r.className);
            const v = {
                key: i,
                ...(0, o.resolveLiveHtmlAttrs)(t.htmlAttrs, r)
            }, A = $.filter(Boolean).join(" ");
            A && (v.className = A);
            const _ = h?.attrs?.id || y.id || E?.id || "", w = (0, o.interpolateWithArgs)(_, r);
            w && (v.id = w);
            const T = {
                ...E?.style || {},
                ...h?.attrs?.style || {},
                ...y.style || {}
            }, S = (0, l.reactStyleObject)(T, r);
            if (Object.keys(S).length > 0 && (v.style = S), v.ref = t => {
                "" === t?.getAttribute("style") && t.removeAttribute("style");
            }, f.has(p)) return n.default.createElement(p, v);
            const O = Array.isArray(t.children) ? t.children : [], N = (0, o.interpolateWithArgs)("string" == typeof t.text ? t.text : "", r), I = (0, c.withInnerText)(t, O.map((t, n) => m(t, e, r, t.id || `${i}-${n}`, !1)), b ? r[b] || N : N || void 0);
            return n.default.createElement(p, v, ...I);
        }
        function p(t, e) {
            const [r, n] = (0, i.useState)(null);
            if ((0, i.useEffect)(() => {
                const t = i.addons.getChannel(), r = t => {
                    t && t.storyId === e.id && n(t);
                }, s = t => {
                    t?.storyId && t.storyId !== e.id || n(e => t?.ownerId && e?.ownerId !== t.ownerId ? e : null);
                };
                return t.on(u.LIVE_PREVIEW_EVENT, r), t.on(u.LIVE_PREVIEW_CLEAR_EVENT, s), t.emit(u.LIVE_PREVIEW_READY_EVENT, {
                    storyId: e.id
                }), () => {
                    t.off(u.LIVE_PREVIEW_EVENT, r), t.off(u.LIVE_PREVIEW_CLEAR_EVENT, s);
                };
            }, [ e.id ]), !r || !Array.isArray(r.elements) || 0 === r.elements.length) return (0, d.jsxDEV)(t, {}, void 0, !1);
            const s = {
                ...r.args || {},
                ...e.args || {}
            };
            return (0, d.jsxDEV)(t, {
                component: t => (0, d.jsxDEV)(d.Fragment, {
                    children: r.elements.map((e, n) => m(e, r.attributes || {}, {
                        ...s,
                        ...t
                    }, e.id || `live-${n}`, 0 === n))
                }, void 0, !1)
            }, void 0, !1);
        }
    },
    51(t, e, r) {
        r.r(e), r.d(e, {
            scssBuilderPreviewDecorator: () => o
        });
        r(3);
        var n = r(49), i = r(8), s = r(1);
        function o(t, e) {
            return (0, n.useEffect)(() => {
                const t = n.addons.getChannel(), r = globalThis.__CAWEB_STORYBOOK_OPTIONS__ ?? {};
                let s;
                const o = new Map;
                let a, l;
                const c = (t, e) => {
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
                }, u = t => t.hasAttribute("data-caweb-main-styles") || r.entry && c(t, r.entry), d = () => document.querySelectorAll("style[data-caweb-main-styles], style[data-caweb-stylesheet], style[data-vite-dev-id]"), f = () => {
                    for (const [t, e] of o) null === e ? t.removeAttribute("media") : t.setAttribute("media", e);
                    o.clear();
                }, m = () => {
                    if (s) {
                        for (const t of d()) (u(t) || c(t, a)) && (o.has(t) || o.set(t, t.getAttribute("media")), t.setAttribute("media", "not all"));
                        document.head.lastElementChild !== s && document.head.append(s);
                    }
                }, p = t => {
                    t?.storyId && t.storyId !== e.id || t?.ownerId && t.ownerId !== l || (s?.remove(), s = null, f(), a = null, l = null);
                }, y = r => {
                    r?.storyId === e.id && "string" == typeof r.css && ("string" == typeof r.stylesheet && r.stylesheet && [ ...d() ].some(u) ? (a !== r.stylesheet && f(), a = r.stylesheet, s || (s = document.createElement("style"), s.setAttribute("data-caweb-scss-preview", "")), l = r.ownerId, s.textContent = r.css, m()) : t.emit(i.SCSS_PREVIEW_CLEAR_EVENT, {
                        storyId: e.id,
                        error: "The SCSS preview target or main stylesheet was not found. Restart Storybook."
                    }));
                }, b = new MutationObserver(m);
                return b.observe(document.head, {
                    childList: !0
                }), t.on(i.SCSS_PREVIEW_EVENT, y), t.on(i.SCSS_PREVIEW_CLEAR_EVENT, p), t.emit(i.SCSS_PREVIEW_READY_EVENT, {
                    storyId: e.id
                }), () => {
                    b.disconnect(), t.off(i.SCSS_PREVIEW_EVENT, y), t.off(i.SCSS_PREVIEW_CLEAR_EVENT, p), p();
                };
            }, [ e.id ]), (0, s.jsxDEV)(t, {}, void 0, !1);
        }
    },
    3(t) {
        t.exports = e;
    },
    1(t) {
        t.exports = r;
    },
    49(e) {
        e.exports = t;
    },
    29(t, e, r) {
        r.r(e), r.d(e, {
            RESERVED_HTML_ATTRS: () => s,
            boundTagExpression: () => p,
            getMetadataBindingKey: () => b,
            previewableElements: () => v,
            resolveTagName: () => m,
            sanitizeNodesForSave: () => E,
            validateBindings: () => g,
            validateClassnames: () => n.validateClassnames,
            validateElementClassnames: () => n.validateElementClassnames,
            validateHtmlAttrName: () => d,
            validateNode: () => h,
            validateVisibilityRule: () => n.validateVisibilityRule
        });
        var n = r(22), i = r(23);
        const s = new Set([ "class", "classname", "id", "style", "data-bind", "data-tag-bind" ]), o = /^[a-z][a-z0-9-]*$/, a = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/, l = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]), c = new Map([ [ "text", "string" ], [ "color", "string" ], [ "select", "string" ], [ "radio", "string" ], [ "inline-radio", "string" ], [ "number", "number" ], [ "range", "number" ] ]), u = new Set([ "file", "object", "boolean", "check", "inline-check", "multi-select" ]);
        function d(t) {
            const e = String(t || "").trim();
            return e ? a.test(e) ? s.has(e.toLowerCase()) ? `"${e}" is reserved; use its dedicated field above.` : null : `"${e}" is not a valid HTML attribute name.` : null;
        }
        function f(t) {
            if ("string" != typeof t) return !1;
            const e = t.trim().toLowerCase();
            return o.test(e) && !l.has(e);
        }
        function m(t, e) {
            const r = String(t || "div").trim().toLowerCase();
            return f(e) ? e.trim().toLowerCase() : r;
        }
        function p(t, e) {
            const r = `values[${JSON.stringify(e)}]`, n = `${r}.trim().toLowerCase()`;
            return `typeof ${r} === 'string' && /${o.source}/.test(${n}) && !${JSON.stringify([ ...l ])}.includes(${n}) ? ${n} : ${JSON.stringify(t)}`;
        }
        function y(t) {
            if (void 0 !== t) return Array.isArray(t) ? t : Object.keys(t).filter(t => "attrs" !== t);
        }
        function b(t) {
            return ("string" == typeof t?.metadataBind ? t.metadataBind.trim() : "") || ("string" == typeof t?.bind ? t.bind.trim() : "");
        }
        function g(t, e, r) {
            const n = y(e);
            for (const i of [ "bind", "tagBind", "classBind", "metadataBind" ]) {
                const s = t[i];
                if (void 0 === s || "" === s) continue;
                if ("string" != typeof s) return `${i} must be a string.`;
                const o = s.trim();
                if (!o) continue;
                if (n && !n.includes(o)) return `Unknown ${i} attribute "${o}".`;
                if ("classBind" === i || "metadataBind" === i) continue;
                if (e && !Array.isArray(e)) {
                    const t = e[o] || {}, r = "string" == typeof t.control ? t.control : t.control?.type, n = ("string" == typeof t.type ? t.type : t.type?.name) || c.get(r);
                    if (u.has(r) || !("tagBind" === i ? "string" === n : [ "string", "number" ].includes(n))) return "tagBind" === i ? `tagBind attribute "${o}" must produce strings containing valid non-void HTML tags.` : `bind attribute "${o}" must produce string or number content, not files, objects, arrays, or booleans.`;
                    const s = t.options ?? t.control?.options;
                    if (Array.isArray(s)) for (const t of s) {
                        const e = t && "object" == typeof t ? t.value : t;
                        if ("tagBind" === i ? !f(e) : ![ "string", "number" ].includes(typeof e) || "number" == typeof e && !Number.isFinite(e)) return `${i} attribute "${o}" has an incompatible option value.`;
                    }
                }
                const a = r?.[o];
                if (null != a && "" !== a && ("tagBind" === i ? !f(a) : ![ "string", "number" ].includes(typeof a) || "number" == typeof a && !Number.isFinite(a))) return `${i} attribute "${o}" has an incompatible current value.`;
            }
            return null;
        }
        function h(t, e = "root", r, s) {
            if (!t || "object" != typeof t || Array.isArray(t)) return `${e} must be an object.`;
            if ("string" != typeof t.tag || !o.test(t.tag.trim())) return `${e}.tag must be a lowercase HTML tag name.`;
            const a = y(r), l = (0, n.validateVisibilityRule)(t.visibility, a);
            if (l) return `${e}.${l}`;
            if (void 0 !== t.attrs) {
                if (!t.attrs || "object" != typeof t.attrs || Array.isArray(t.attrs)) return `${e}.attrs must be an object.`;
                if (void 0 !== t.attrs.classnames) {
                    const r = (0, n.validateElementClassnames)(t.attrs.classnames, t.classBind, t.bind, a);
                    if (r) return `${e}.attrs.classnames ${r}`;
                }
                if (void 0 !== t.attrs.id && "string" != typeof t.attrs.id) return `${e}.attrs.id must be a string.`;
                if (void 0 !== t.attrs.style) {
                    const r = (0, i.validateStyle)(t.attrs.style, a);
                    if (r) return `${e}.${r}`;
                }
            }
            const c = g(t, r, s);
            if (c) return `${e}.${c}`;
            if (void 0 !== t.htmlAttrs) {
                if (!t.htmlAttrs || "object" != typeof t.htmlAttrs || Array.isArray(t.htmlAttrs)) return `${e}.htmlAttrs must be an object.`;
                for (const [r, n] of Object.entries(t.htmlAttrs)) {
                    if (!r.trim()) continue;
                    const t = d(r);
                    if (t) return `${e}.htmlAttrs ${t}`;
                    if (null != n && ![ "string", "number", "boolean" ].includes(typeof n)) return `${e}.htmlAttrs["${r}"] must be a string, number, or boolean.`;
                }
            }
            if (void 0 !== t.children) {
                if (!Array.isArray(t.children)) return `${e}.children must be an array.`;
                for (const [n, i] of t.children.entries()) {
                    const t = h(i, `${e}.children[${n}]`, r, s);
                    if (t) return t;
                }
            }
            return void 0 !== t.textPosition && (!Number.isInteger(t.textPosition) || t.textPosition < 0 || t.textPosition > (t.children?.length ?? 0)) ? `${e}.textPosition must be an integer between 0 and the number of children.` : null;
        }
        function E(t = [], e, r) {
            const n = [];
            return {
                nodes: t.map((t, i) => {
                    const s = h(t, `elements[${i}]`, e, r);
                    return s && n.push(s), s ? t : $(t);
                }),
                errors: n
            };
        }
        function $(t) {
            return {
                ...t,
                htmlAttrs: Object.fromEntries(Object.entries(t.htmlAttrs || {}).filter(([t]) => t.trim()).map(([t, e]) => [ t.trim(), e ])),
                children: (t.children || []).map($)
            };
        }
        function v(t, e, r) {
            const s = y(e);
            return t.map(t => {
                const o = t.attrs?.classnames, {visibility: a, ...l} = t;
                return {
                    ...l,
                    ...g({
                        bind: t.bind
                    }, e, r) ? {
                        bind: ""
                    } : {},
                    ...g({
                        tagBind: t.tagBind
                    }, e, r) ? {
                        tagBind: ""
                    } : {},
                    ...g({
                        metadataBind: t.metadataBind
                    }, e) ? {
                        metadataBind: ""
                    } : {},
                    ...(0, n.validateVisibilityRule)(a, s) || void 0 === a ? {} : {
                        visibility: a
                    },
                    attrs: {
                        ...t.attrs,
                        ...void 0 !== t.attrs?.style ? {
                            style: Object.fromEntries(Object.entries(t.attrs.style || {}).filter(([t, e]) => !(0, i.validateStyle)({
                                [t]: e
                            }, s)))
                        } : {},
                        classnames: Array.isArray(o) ? o.filter(e => !(0, n.validateElementClassnames)([ e ], t.classBind, t.bind, s)) : o
                    },
                    children: v(t.children || [], e, r)
                };
            });
        }
    },
    28(t, e, r) {
        r.r(e), r.d(e, {
            RESERVED_HTML_ATTRS: () => s.RESERVED_HTML_ATTRS,
            appendChildNode: () => h,
            createNode: () => m,
            findNode: () => b,
            flattenDisplayTree: () => y,
            flattenTree: () => p,
            getClassRuleOperator: () => u,
            interpolateWithArgs: () => i.interpolateWithArgs,
            interpolatedTextExpression: () => i.interpolatedTextExpression,
            makeNodeId: () => f,
            moveSibling: () => _,
            previewHtml: () => j,
            previewJsx: () => x,
            previewableElements: () => s.previewableElements,
            removeNode: () => v,
            resolveLiveHtmlAttrs: () => S,
            resolvePreviewText: () => I,
            resolveTagName: () => s.resolveTagName,
            restoreNode: () => A,
            setClassRuleOperator: () => d,
            updateNode: () => g,
            validateHtmlAttrName: () => s.validateHtmlAttrName
        });
        var n = r(22), i = r(23), s = r(29), o = r(30);
        const a = new Set([ "checked", "disabled", "hidden", "multiple", "muted", "open", "readonly", "required", "selected" ]), l = {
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
        }, c = /^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/;
        function u(t) {
            const e = Object.hasOwn(t, "when"), r = Object.hasOwn(t, "notWhen");
            return e && r ? "both" : e ? "when" : r ? "notWhen" : "";
        }
        function d(t, e) {
            const {when: r, notWhen: n, ...i} = t;
            return {
                ...i,
                [e]: "when" === e ? r ?? n ?? "" : n ?? r ?? ""
            };
        }
        function f() {
            return `el-${Math.random().toString(36).slice(2, 9)}`;
        }
        function m(t = "div") {
            return {
                id: f(),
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
        function p(t, e = 0, r = null, n = []) {
            return t.forEach((i, s) => {
                n.push({
                    node: i,
                    depth: e,
                    parentId: r,
                    index: s,
                    siblingCount: t.length
                }), Array.isArray(i.children) && i.children.length > 0 && p(i.children, e + 1, i.id, n);
            }), n;
        }
        function y(t, e = 0) {
            return t.flatMap(t => [ {
                node: t,
                depth: e
            }, ...(0, o.withInnerText)(t, (t.children || []).map(t => y([ t ], e + 1)), (0, o.hasInnerText)(t) ? [ {
                node: t,
                depth: e + 1,
                isText: !0
            } ] : void 0).flat() ]);
        }
        function b(t, e) {
            for (const r of t) {
                if (r.id === e) return r;
                if (Array.isArray(r.children)) {
                    const t = b(r.children, e);
                    if (t) return t;
                }
            }
            return null;
        }
        function g(t, e, r) {
            return t.map(t => t.id === e ? r(t) : Array.isArray(t.children) && t.children.length > 0 ? {
                ...t,
                children: g(t.children, e, r)
            } : t);
        }
        function h(t, e, r) {
            return e ? g(t, e, t => ({
                ...t,
                children: [ ...t.children || [], r ]
            })) : [ ...t, r ];
        }
        function E(t, e, r) {
            if (!(0, o.hasInnerText)(t) && void 0 === t.textPosition) return {
                ...t,
                children: e
            };
            const n = t.children || [], i = (0, o.innerTextPosition)(t), s = new Set(e.map(t => t.id)), a = new Set(n.map(t => t.id));
            let l = n.slice(0, i).filter(t => s.has(t.id)).length;
            return e.forEach((t, e) => {
                !a.has(t.id) && (e < l || e === l && r > 0) && (l += 1);
            }), $({
                ...t,
                children: e
            }, l);
        }
        function $(t, e) {
            const {textPosition: r, ...n} = t;
            return e ? {
                ...n,
                textPosition: e
            } : n;
        }
        function v(t, e) {
            return t.filter(t => t.id !== e).map(t => E(t, Array.isArray(t.children) ? v(t.children, e) : [], 0));
        }
        function A(t, e) {
            const {node: r, parentId: n, index: i, beforeId: s, afterId: o} = e;
            if (p([ r ]).map(t => t.node.id).some(e => b(t, e))) throw new Error("An element from the deleted subtree already exists.");
            if (n && !b(t, n)) throw new Error("The deleted element’s parent no longer exists.");
            const a = t => {
                const e = [ ...t ], n = e.findIndex(t => t.id === o), a = e.findIndex(t => t.id === s), l = -1 !== n ? n : -1 !== a ? a + 1 : Math.min(i, e.length);
                return e.splice(l, 0, r), e;
            };
            return n ? g(t, n, t => E(t, a(t.children || []), e.beforeText ? 1 : -1)) : a(t);
        }
        function _(t, e, r) {
            const n = t.findIndex(t => t.id === e);
            if (-1 !== n) {
                const e = n + r;
                if (e < 0 || e >= t.length) return t;
                const i = [ ...t ], [s] = i.splice(n, 1), o = t[e];
                if (!w.has(o.tag)) {
                    const t = [ ...o.children || [] ];
                    return t.splice(r < 0 ? t.length : 0, 0, s), i[i.findIndex(t => t.id === o.id)] = E(o, t, r), i;
                }
                return i.splice(e, 0, s), i;
            }
            for (const [n, i] of t.entries()) {
                const s = i.children || [], a = s.findIndex(t => t.id === e);
                if (-1 !== a && (0, o.hasInnerText)(i)) {
                    const e = (0, o.innerTextPosition)(i);
                    if (r < 0 && a === e || r > 0 && a === e - 1) {
                        const s = [ ...t ];
                        return s[n] = $(i, e - r), s;
                    }
                }
                if (-1 !== a && (a + r < 0 || a + r >= s.length)) {
                    const e = [ ...s ], [o] = e.splice(a, 1), l = [ ...t ];
                    return l[n] = E(i, e, r), l.splice(n + (r < 0 ? 0 : 1), 0, o), l;
                }
                const l = _(s, e, r);
                if (l !== s) {
                    const e = [ ...t ];
                    return e[n] = E(i, l, r), e;
                }
            }
            return t;
        }
        const w = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]);
        function T(t) {
            const e = t.trim().toLowerCase();
            return l[e] || t.trim();
        }
        function S(t = {}, e = {}) {
            const r = {};
            for (const [n, o] of Object.entries(t)) {
                const t = n.trim();
                if (!t || (0, s.validateHtmlAttrName)(t)) continue;
                const l = t.toLowerCase(), u = String(o ?? "").trim().match(c);
                let d = "string" == typeof o ? (0, i.interpolateWithArgs)(o, e) : o ?? "";
                if (a.has(l)) if (u) d = Boolean(e[u[1]]); else if ("boolean" != typeof d) {
                    const t = String(d).trim().toLowerCase();
                    "" === t || "true" === t ? d = !0 : "false" === t && (d = !1);
                }
                r[T(t)] = d;
            }
            return r;
        }
        function O(t, e, r = {}) {
            const n = t.trim(), o = n.toLowerCase();
            if (!n || (0, s.validateHtmlAttrName)(n)) return null;
            const l = "string" == typeof e ? (0, i.interpolateWithArgs)(e, r) : e;
            if (a.has(o)) {
                const t = String(l ?? "").trim().toLowerCase();
                if (!1 === l || "false" === t) return null;
                if (!0 === l || "" === t || "true" === t) return n;
            }
            return `${n}="${String(l ?? "")}"`;
        }
        function N(t, e) {
            const r = t.trim(), n = r.toLowerCase();
            if (!r || (0, s.validateHtmlAttrName)(r)) return null;
            const o = T(r);
            if (a.has(n)) {
                if (!0 === e) return `${o}={true}`;
                if (!1 === e) return `${o}={false}`;
                const t = String(e ?? "").trim(), r = t.match(c);
                if (r) return `${o}={Boolean(values.${r[1]})}`;
                if ("" === t || "true" === t.toLowerCase()) return `${o}={true}`;
                if ("false" === t.toLowerCase()) return `${o}={false}`;
            }
            const l = String(e ?? ""), u = l.trim().match(c);
            if (u) return `${o}={values.${u[1]} ?? ''}`;
            if (i.INTERPOLATION_RE.test(l)) {
                i.INTERPOLATION_RE.lastIndex = 0;
                return `${o}={\`${l.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(i.INTERPOLATION_RE, (t, e) => `\${values.${e} ?? ''}`)}\`}`;
            }
            return `${o}=${JSON.stringify(l)}`;
        }
        function I(t, e = {}) {
            const r = (0, i.interpolateWithArgs)("string" == typeof t.text ? t.text : "", e), n = "string" == typeof t.bind ? t.bind.trim() : "";
            if (!n || !e || "object" != typeof e) return r;
            const s = e[n];
            return ("string" == typeof s || "number" == typeof s ? String(s) : "") || r;
        }
        function j(t, e = {}, r = 0, a = {}, l = !0) {
            const c = "number" == typeof e ? {} : e || {}, u = "number" == typeof e ? e : r;
            return t.map((t, e) => {
                if (t.visibility && !(0, n.matchesCondition)(t.visibility, c)) return "";
                const r = "  ".repeat(u), d = "string" == typeof t.tagBind ? t.tagBind.trim() : "", f = (0, s.resolveTagName)(t.tag, d ? c[d] : void 0), m = t.attrs || {}, p = [], y = "string" == typeof t.bind ? t.bind.trim() : "", b = (0, s.getMetadataBindingKey)(t), g = a[b]?.attrs || {}, h = l && 0 === e, E = [ ...(0, n.evaluateClassnames)(h ? a.attrs?.classnames : null, c), ...(0, n.evaluateClassnames)(m.classnames, c, t.classBind?.trim() || y || null), ...(0, n.evaluateClassnames)(g.classnames, c, b || null) ];
                if (h && c.className && E.push(c.className), E.length > 0) {
                    const t = E.join(" ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
                    p.push(`class="${t}"`);
                }
                const $ = g.id || m.id || (h ? a.attrs?.id : "") || "", v = (0, i.interpolateWithArgs)($, c);
                if (v) {
                    const t = v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
                    p.push(`id="${t}"`);
                }
                const A = (0, i.reactStyleObject)({
                    ...h ? a.attrs?.style : {},
                    ...g.style || {},
                    ...m.style || {}
                }, c);
                if (Object.keys(A).length > 0) {
                    const t = Object.entries(A).map(([t, e]) => `${t.replace(/[A-Z]/g, t => `-${t.toLowerCase()}`)}: ${e}`).join("; ");
                    t && p.push(`style="${t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"`);
                }
                if (t.htmlAttrs && "object" == typeof t.htmlAttrs) for (const [e, r] of Object.entries(t.htmlAttrs)) {
                    const t = O(e, r, c);
                    t && p.push(t);
                }
                const _ = p.length > 0 ? `<${f} ${p.join(" ")}>` : `<${f}>`;
                if (w.has(f)) return `${r}${_}`;
                const T = I(t, c), S = Array.isArray(t.children) ? t.children : [];
                if (0 === S.length) return `${r}${_}${T}</${f}>`;
                const N = [ `${r}${_}` ];
                return N.push(...(0, o.withInnerText)(t, S.map(t => j([ t ], c, u + 1, a, !1)), T.trim() ? `${r}  ${T}` : void 0).filter(Boolean)), N.push(`${r}</${f}>`), N.join("\n");
            }).filter(Boolean).join("\n");
        }
        function R(t, e = {}, r = 2, a = !1, l = []) {
            const c = "  ".repeat(r);
            if (t.visibility) {
                const {visibility: i, ...s} = t;
                return `${c}{${(0, n.conditionExpression)(i)} && (\n${R(s, e, r + 1, a, l)}\n${c})}`;
            }
            const u = (t.tag || "div").trim().toLowerCase(), d = "string" == typeof t.tagBind && t.tagBind.trim() ? t.tagBind.trim() : "";
            let f = u;
            d && !w.has(u) && (f = `Tag${l.length}`, l.push(`const ${f} = ${(0, s.boundTagExpression)(u, d)};`));
            const m = t.attrs || {}, p = "string" == typeof t.bind && t.bind.trim() ? t.bind.trim() : "", y = (0, s.getMetadataBindingKey)(t), b = y && e[y] ? e[y] : null, g = a && e.attrs && "object" == typeof e.attrs ? e.attrs : null, h = [ ...(0, n.collectClassnameExpressions)(g?.classnames, null), ...(0, n.collectClassnameExpressions)(m.classnames, t.classBind?.trim() || p || null), ...(0, n.collectClassnameExpressions)(b?.attrs?.classnames, y || null) ];
            a && h.push("values.className");
            const E = [];
            h.length > 0 && E.push(`className={[${h.join(", ")}].filter(Boolean).join(' ')}`);
            const $ = b?.attrs?.id || m.id || g?.id || "";
            if ($) {
                const t = "string" == typeof $ ? (0, i.interpolatedTextExpression)($) : null;
                E.push(`id={${t ?? JSON.stringify($)}}`);
            }
            const v = {
                ...g?.style || {},
                ...b?.attrs?.style || {},
                ...m.style || {}
            };
            if (Object.keys(v).length > 0) {
                const t = (0, i.styleObjectExpression)(v);
                "{}" !== t && E.push(`style={${t}}`, `ref={${i.EMPTY_STYLE_REF_EXPRESSION}}`);
            }
            if (t.htmlAttrs && "object" == typeof t.htmlAttrs) for (const [e, r] of Object.entries(t.htmlAttrs)) {
                const t = N(e, r);
                t && E.push(t);
            }
            const A = E.length > 0 ? `<${f} ${E.join(" ")}>` : `<${f}>`;
            if (w.has(u)) return `${c}${A.slice(0, -1)} />`;
            const _ = Array.isArray(t.children) ? t.children : [], T = "string" == typeof t.text ? t.text : "", S = (0, i.interpolatedTextExpression)(T);
            if (0 === _.length) {
                if (p) {
                    return `${c}${A}${T ? `{values.${p} || ${S ?? JSON.stringify(T)}}` : `{values.${p} ?? ''}`}</${f}>`;
                }
                return `${c}${A}${S ? `{${S}}` : T}</${f}>`;
            }
            const O = [ `${c}${A}` ];
            let I;
            return p ? I = `${c}  ${T ? `{values.${p} || ${S ?? JSON.stringify(T)}}` : `{values.${p} ?? ''}`}` : T.trim() && (I = `${c}  ${S ? `{${S}}` : T}`), O.push(...(0, o.withInnerText)(t, _.map(t => R(t, e, r + 1, !1, l)), I)), O.push(`${c}</${f}>`), O.join("\n");
        }
        function x(t, e, r = {}, n = {}) {
            const s = function(t = "") {
                return t.split("-").filter(Boolean).map(t => t.charAt(0).toUpperCase() + t.slice(1)).join("");
            }(t) || "Component", o = [], a = 1 !== e.length || e[0].visibility ? [ "    <>", ...e.map((t, e) => R(t, r, 3, 0 === e, o)), "    </>" ].join("\n") : R(e[0], r, 2, !0, o), l = o.length > 0 ? `${o.map(t => `  ${t}`).join("\n")}\n` : "", c = new Set(p(e).flatMap(t => {
                const e = Object.values(t.node.htmlAttrs || {}).flatMap(t => "string" == typeof t ? [ ...t.matchAll(i.INTERPOLATION_RE) ].map(t => t[1]) : []), r = "string" == typeof t.node.text ? [ ...t.node.text.matchAll(i.INTERPOLATION_RE) ].map(t => t[1]) : [], n = t.node.attrs?.classnames, s = (Array.isArray(n) ? n : [ n ]).flatMap(t => "string" == typeof t ? [ ...t.matchAll(i.INTERPOLATION_RE) ].map(t => t[1]) : []);
                return [ t.node.bind?.trim(), t.node.tagBind?.trim(), t.node.visibility?.attr, ...e, ...r, ...s ];
            }).filter(Boolean)), u = Object.entries(n || {}).filter(([t, e]) => c.has(t) && void 0 !== e);
            return `import defaultAttributes from './default-attributes.json';\nimport './styles.scss';\n\nexport default function ${s}(props) {\n  const values = { ...defaultAttributes, ...props };\n${l}${u.length > 0 ? `  // Live Controls args: ${JSON.stringify(Object.fromEntries(u))}\n` : ""}\n  return (\n${a}\n  );\n}\n`;
        }
    },
    8(t, e, r) {
        r.r(e), r.d(e, {
            ATTRIBUTES_LOADED_EVENT: () => i,
            ATTRIBUTES_UPDATED_EVENT: () => n,
            CONTROLS_PREVIEW_EVENT: () => s,
            CONTROLS_PREVIEW_READY_EVENT: () => o,
            ELEMENTS_SAVED_EVENT: () => u,
            LIVE_PREVIEW_CLEAR_EVENT: () => l,
            LIVE_PREVIEW_EVENT: () => a,
            LIVE_PREVIEW_READY_EVENT: () => c,
            SCSS_PREVIEW_CLEAR_EVENT: () => f,
            SCSS_PREVIEW_EVENT: () => d,
            SCSS_PREVIEW_READY_EVENT: () => m
        });
        const n = "caweb/attributes/updated", i = "caweb/attributes/loaded", s = "caweb/attribute-builder/controls-preview", o = "caweb/attribute-builder/controls-preview-ready", a = "caweb/element-builder/preview", l = "caweb/element-builder/preview-clear", c = "caweb/element-builder/preview-ready", u = "caweb/element-builder/saved", d = "caweb/scss-builder/preview", f = "caweb/scss-builder/preview-clear", m = "caweb/scss-builder/preview-ready";
    },
    10(t, e, r) {
        r.r(e), r.d(e, {
            applyPriorityOrder: () => s,
            buildArgTypes: () => o,
            buildArgs: () => a,
            default: () => l
        });
        const n = (t = {}) => Object.entries(t).filter(([t]) => "attrs" !== t), i = t => t?.priority ?? t?.table?.category?.match(/^\u200B+/)?.[0].length ?? Number.MAX_SAFE_INTEGER;
        function s(t, e = {}) {
            const r = Object.entries(t), n = new Map;
            for (const [, t] of r) {
                const e = t?.table?.category || "", r = i(t);
                n.set(e, Math.min(n.get(e) ?? Number.MAX_SAFE_INTEGER, r));
            }
            const s = [ ...r ].sort(([, t], [, e]) => {
                const r = t?.table?.category || "", s = e?.table?.category || "";
                return r !== s ? n.get(r) - n.get(s) || r.localeCompare(s) : i(t) - i(e);
            }), o = Object.fromEntries(s), a = {};
            for (const [t] of s) Object.prototype.hasOwnProperty.call(e, t) && (a[t] = e[t]);
            for (const [t, r] of Object.entries(e)) Object.prototype.hasOwnProperty.call(a, t) || (a[t] = r);
            return {
                argTypes: o,
                args: a
            };
        }
        const o = (t = {}, e = {}) => {
            const r = {}, i = ((t = {}) => {
                const e = new Map;
                n(t).forEach(([, t]) => {
                    if (!t?.category || "number" != typeof t.priority || t.priority <= 0) return;
                    const r = e.get(t.category);
                    (void 0 === r || t.priority < r) && e.set(t.category, t.priority);
                });
                const r = new Map;
                return e.forEach((t, e) => {
                    r.set(e, "​".repeat(t));
                }), r;
            })(t);
            var o;
            return (o = n(t), [ ...o ].sort(([, t], [, e]) => (t?.priority ?? Number.MAX_SAFE_INTEGER) - (e?.priority ?? Number.MAX_SAFE_INTEGER))).forEach(([t, n]) => {
                let s = n.if;
                if (n.if && "includes" in n.if) {
                    const t = n.if.arg, e = n.if.includes, i = `__${t}_includes_${String(e)}`;
                    r[i] = {
                        priority: n.priority,
                        control: !1,
                        table: {
                            disable: !0
                        }
                    }, s = {
                        arg: i,
                        truthy: !0
                    };
                }
                const o = n.category && i.get(n.category) || "", a = {
                    name: n.label ?? n.name,
                    description: n.description,
                    ...void 0 !== n.priority && {
                        priority: n.priority
                    },
                    ...n.validation && {
                        validation: n.validation
                    },
                    ...s && {
                        if: s
                    },
                    table: {
                        category: n.category ? `${o}${n.category}` : n.category,
                        defaultValue: {
                            summary: "string" == typeof e[t] ? e[t] : JSON.stringify(e[t])
                        }
                    }
                };
                !1 === n.control ? (a.control = !1, n.options && (a.options = n.options)) : n.options ? (a.options = n.options, n.control && "object" == typeof n.control ? a.control = {
                    type: n.control.type || "select",
                    ...n.control,
                    ...n.labels && !n.control.labels && {
                        labels: n.labels
                    }
                } : a.control = {
                    type: n.control || "select",
                    ...n.labels && {
                        labels: n.labels
                    }
                }) : (void 0 !== n.type && (a.type = {
                    name: n.type,
                    required: n.required ?? !1
                }), n.control ? a.control = n.control : "array" === n.type || "object" === n.type ? a.control = "object" : "boolean" === n.type ? a.control = "boolean" : "number" === n.type ? a.control = "number" : "string" === n.type && (a.control = "text")), r[t] = a;
            }), s(r).argTypes;
        }, a = (t = {}, e = {}) => {
            const r = {
                ...e
            }, i = Object.fromEntries(n(t));
            return Object.values(i).forEach(t => {
                if (t?.if && "includes" in t.if) {
                    const e = t.if.arg, n = t.if.includes, i = `__${e}_includes_${String(n)}`, s = r[e];
                    r[i] = Array.isArray(s) && s.some(t => "string" == typeof t ? t === n : t && "object" == typeof t && t.platform === n);
                }
            }), s(i, r).args;
        }, l = o;
    },
    22(t, e, r) {
        r.r(e), r.d(e, {
            collectClassnameExpressions: () => f,
            conditionExpression: () => i.conditionExpression,
            evaluateClassnames: () => d,
            matchesCondition: () => i.matchesCondition,
            validateClassnames: () => c,
            validateElementClassnames: () => u,
            validateVisibilityRule: () => l
        });
        var n = r(23), i = r(24);
        const s = new Set([ "attr", "when", "notWhen", "class", "template" ]), o = new Set([ "attr", "when", "notWhen" ]), a = (t, e) => Object.prototype.hasOwnProperty.call(t, e);
        function l(t, e) {
            return void 0 === t ? null : !t || "object" != typeof t || Array.isArray(t) ? "visibility must be a rule object." : Object.keys(t).some(t => !o.has(t)) ? "visibility contains an unsupported rule property." : "string" == typeof t.attr && t.attr.trim() ? e && !e.includes(t.attr) ? `Unknown visibility attribute "${t.attr}".` : (0, i.validateConditions)(t, "visibility") : "visibility.attr must identify the controlling attribute.";
        }
        function c(t, {root: e = !1, allowAttr: r = !1} = {}) {
            if ("string" == typeof t) return t.trim() ? null : "classnames must not be empty.";
            if (!Array.isArray(t)) return "classnames must be a string or an array.";
            for (const [n, o] of t.entries()) {
                if ("string" == typeof o && o.trim()) continue;
                if (!o || "object" != typeof o || Array.isArray(o)) return `classnames[${n}] must be a non-empty string or a rule object.`;
                if (Object.keys(o).some(t => !s.has(t))) return `classnames[${n}] contains an unsupported rule property.`;
                if (e && ("string" != typeof o.attr || !o.attr.trim())) return `classnames[${n}].attr must identify the controlling attribute.`;
                if (!e && !r && a(o, "attr")) return `classnames[${n}].attr is only supported on root rules.`;
                if (r && a(o, "attr") && ("string" != typeof o.attr || !o.attr.trim())) return `classnames[${n}].attr must identify the controlling attribute.`;
                const t = (0, i.validateConditions)(o, `classnames[${n}]`);
                if (t) return t;
                if (a(o, "class") === a(o, "template")) return `classnames[${n}] requires either class or template.`;
                const l = o.class ?? o.template;
                if ("string" != typeof l || !l.trim()) return `classnames[${n}] must have a non-empty class or template.`;
            }
            return null;
        }
        function u(t, e, r, n) {
            const i = c(t, {
                allowAttr: !0
            });
            if (i) return i;
            const s = "string" == typeof e ? e.trim() : "", o = "string" == typeof r ? r.trim() : "";
            if (Array.isArray(t) && t.some(t => "object" == typeof t)) for (const e of t) {
                if ("string" == typeof e) continue;
                const t = e.attr?.trim() || s || o;
                if (!t) return "Conditional classnames require a class rule attribute or a content binding.";
                if (n && !n.includes(t)) return `Unknown class rule attribute "${t}".`;
            }
            return null;
        }
        function d(t, e = {}, r = null, {interpolateStatic: s = !0} = {}) {
            return (Array.isArray(t) ? t : t ? [ t ] : []).flatMap(t => {
                if ("string" == typeof t) {
                    const r = s ? (0, n.interpolateWithArgs)(t.trim(), e) : t.trim();
                    return r ? [ r ] : [];
                }
                const o = e[t.attr ?? r];
                if (!(0, i.matchesCondition)(t, e, r)) return [];
                return [ (t.class ?? t.template).replaceAll("{{value}}", String(o)) ];
            });
        }
        function f(t, e = null, {interpolateStatic: r = !0} = {}) {
            return (Array.isArray(t) ? t : t ? [ t ] : []).map(t => {
                if ("string" == typeof t) {
                    const e = t.trim();
                    return r && (0, n.interpolatedTextExpression)(e) || JSON.stringify(e);
                }
                const s = `values[${JSON.stringify(t.attr ?? e)}]`, o = `${JSON.stringify(t.class ?? t.template)}.replaceAll('{{value}}', String(${s}))`;
                return `(${(0, i.conditionExpression)(t, e)} ? ${o} : '')`;
            });
        }
    },
    24(t, e, r) {
        r.r(e), r.d(e, {
            conditionExpression: () => o,
            matchesCondition: () => s,
            validateConditions: () => i
        });
        const n = (t, e) => Object.prototype.hasOwnProperty.call(t, e);
        function i(t, e) {
            if (!n(t, "when") && !n(t, "notWhen")) return `${e} requires when or notWhen.`;
            for (const r of [ "when", "notWhen" ]) {
                if (n(t, r) && ![ "string", "number", "boolean" ].includes(typeof t[r])) return `${e}.${r} must be a string, number, or boolean.`;
                if ("number" == typeof t[r] && !Number.isFinite(t[r])) return `${e}.${r} must be a finite number.`;
            }
            return null;
        }
        function s(t, e = {}, r = null) {
            const i = e[t.attr ?? r];
            return !(null == i || n(t, "when") && i !== t.when || n(t, "notWhen") && i === t.notWhen);
        }
        function o(t, e = null) {
            const r = `values[${JSON.stringify(t.attr ?? e)}]`, i = [ `${r} != null` ];
            return n(t, "when") && i.push(`${r} === ${JSON.stringify(t.when)}`), n(t, "notWhen") && i.push(`${r} !== ${JSON.stringify(t.notWhen)}`), i.join(" && ");
        }
    },
    30(t, e, r) {
        function n(t) {
            return Math.min(t.textPosition ?? 0, t.children?.length ?? 0);
        }
        function i(t) {
            return Boolean(t.text || t.bind?.trim());
        }
        function s(t, e, r) {
            if (void 0 === r) return e;
            const i = n(t);
            return [ ...e.slice(0, i), r, ...e.slice(i) ];
        }
        r.r(e), r.d(e, {
            hasInnerText: () => i,
            innerTextPosition: () => n,
            withInnerText: () => s
        });
    },
    23(t, e, r) {
        r.r(e), r.d(e, {
            EMPTY_STYLE_REF_EXPRESSION: () => s,
            INTERPOLATION_RE: () => i,
            interpolateWithArgs: () => p,
            interpolatedTextExpression: () => y,
            reactStyleObject: () => c,
            resolveStyleObject: () => a,
            styleObjectExpression: () => f,
            validateStyle: () => o
        });
        var n = r(24);
        const i = /\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}/g, s = "(element) => { if (element?.getAttribute('style') === '') element.removeAttribute('style'); }";
        function o(t, e) {
            if (!t || "object" != typeof t || Array.isArray(t)) return "attrs.style must be an object.";
            for (const [r, i] of Object.entries(t)) {
                if (null === i || "object" != typeof i) continue;
                const t = `attrs.style[${JSON.stringify(r)}]`;
                if (Array.isArray(i) || Object.keys(i).some(t => ![ "attr", "when", "notWhen", "value" ].includes(t))) return `${t} must be a conditional rule with attr, when or notWhen, and value.`;
                if ("string" != typeof i.attr || !i.attr.trim()) return `${t}.attr must identify the controlling attribute.`;
                if (e && !e.includes(i.attr)) return `${t}: Unknown controlling attribute "${i.attr}".`;
                const s = (0, n.validateConditions)(i, t);
                if (s) return s;
                if (![ "string", "number" ].includes(typeof i.value) || "number" == typeof i.value && !Number.isFinite(i.value)) return `${t}.value must be a string or finite number.`;
            }
            return null;
        }
        function a(t = {}, e) {
            const r = o(t);
            if (r) throw new Error(r);
            return Object.fromEntries(Object.entries(t).flatMap(([t, r]) => {
                if (null !== r && "object" == typeof r) {
                    if (void 0 === e || !(0, n.matchesCondition)(r, e)) return [];
                    r = r.value;
                }
                return [ [ t, void 0 === e ? r : d(r, e) ] ];
            }));
        }
        function l(t) {
            return t.startsWith("--") ? t : t.replace(/^-ms-/, "ms-").replace(/-([a-z])/g, (t, e) => e.toUpperCase());
        }
        function c(t = {}, e) {
            return Object.fromEntries(Object.entries(a(t, e)).filter(([, t]) => u(t)).map(([t, e]) => [ l(t), e ]));
        }
        function u(t) {
            return null != t && ("string" != typeof t || "" !== t.trim());
        }
        function d(t, e) {
            if ("string" != typeof t) return t;
            const r = t.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/);
            return r ? e[r[1]] ?? "" : p(t, e);
        }
        function f(t = {}) {
            const e = o(t);
            if (e) throw new Error(e);
            const r = Object.entries(t).filter(([, t]) => u(null !== t && "object" == typeof t ? t.value : t)), s = `{${r.map(([t, e]) => {
                const r = JSON.stringify(l(t));
                return null !== e && "object" == typeof e ? `...(${(0, n.conditionExpression)(e)} ? {${r}: ${m(e.value)}} : {})` : `${r}: ${m(e)}`;
            }).join(", ")}}`;
            return r.some(([, t]) => "object" == typeof t || "string" == typeof t && t.match(i)) ? `Object.fromEntries(Object.entries(${s}).filter(([, value]) => value != null && (typeof value !== 'string' || value.trim() !== '')))` : s;
        }
        function m(t) {
            const e = "string" == typeof t ? t.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/) : null, r = e ? `values.${e[1]} ?? ''` : "string" == typeof t ? y(t) : null;
            return r ? `(${r})` : JSON.stringify(t);
        }
        function p(t, e = {}) {
            return String(t ?? "").replace(i, (t, r) => e && void 0 !== e[r] && null !== e[r] ? String(e[r]) : "");
        }
        function y(t) {
            if (!t.match(i)) return null;
            return `\`${t.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(i, (t, e) => `\${values.${e} ?? ''}`)}\``;
        }
    }
}, i = {};

function s(t) {
    var e = i[t];
    if (void 0 !== e) return e.exports;
    var r = i[t] = {
        exports: {}
    };
    return n[t](r, r.exports, s), r.exports;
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

let o = {};

(() => {
    s.r(o), s.d(o, {
        createValidationDecorator: () => u,
        default: () => d
    });
    var t = s(49), e = s(50), r = s(51), n = s(8), i = s(10), a = s(1);
    const l = new Map, c = (t = {}, e = {}, r) => {
        const n = {};
        return Object.entries(e).forEach(([e, i]) => {
            const s = i?.validation;
            if (!i?.name || i?.table?.disable || !s) return;
            const {itemField: o, ...a} = s, l = t[e];
            if (o && Array.isArray(l)) for (const t of l) {
                if (!t || "object" != typeof t) continue;
                const e = r(t[o] ?? "", a);
                if (!e.valid) {
                    n[i.name] = `"${t.label || "Item"}": ${e.reason}`;
                    break;
                }
            } else if ("string" == typeof l || a.required) {
                const t = r(l ?? "", a);
                t.valid || (n[i.name] = t.reason);
            }
        }), n;
    };
    function u(e) {
        if ("function" != typeof e) throw new Error("A validation callback is required.");
        return (r, i) => {
            const [s] = (0, t.useArgs)(), [o, u] = (0, t.useState)(null);
            return (0, t.useEffect)(() => function(t, e, r) {
                const i = t => {
                    t?.storyId === e && r(t.argTypes);
                };
                return t.on(n.CONTROLS_PREVIEW_EVENT, i), t.emit(n.CONTROLS_PREVIEW_READY_EVENT, {
                    storyId: e
                }), () => t.off(n.CONTROLS_PREVIEW_EVENT, i);
            }(t.addons.getChannel(), i.id, t => {
                u({
                    storyId: i.id,
                    argTypes: t
                });
            }), [ i.id ]), (0, t.useEffect)(() => {
                const t = o?.storyId === i.id && o.argTypes || l.get(i.id) || {}, r = c(s, t, e);
                try {
                    window.parent.__CAWEB_CONTROL_ERRORS__ = r, window.parent.dispatchEvent(new CustomEvent("caweb:control-errors"));
                } catch (t) {
                    if ("SecurityError" !== t?.name) throw t;
                    console.warn("Control validation cannot access a cross-origin parent frame.", t);
                }
            }, [ s, i.id, o ]), (0, a.jsxDEV)(r, {}, void 0, !1);
        };
    }
    const d = {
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
                    const n = e.match(/^__(.+)_includes_(.+)$/);
                    if (!n) return;
                    const [, i, s] = n, o = r[i], a = Array.isArray(o) && o.some(t => ((t, e) => "string" == typeof t ? t === e : Boolean(t && "object" == typeof t && t.platform === e))(t, s));
                    Boolean(r[e]) !== a && (t[e] = a);
                }), Object.keys(t).length > 0 && n(t);
            }, [ r, n ]), (0, a.jsxDEV)(e, {}, void 0, !1);
        }, e.elementBuilderPreviewDecorator, r.scssBuilderPreviewDecorator ]
    };
})();

const a = o.createValidationDecorator, l = o.default;

export { a as createValidationDecorator, l as default };
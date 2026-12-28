import * as t from "storybook/preview-api";

import * as e from "react";

import * as r from "react/jsx-dev-runtime";

var n = {
    41(t, e, r) {
        r.r(e), r.d(e, {
            LIVE_PREVIEW_CLEAR_EVENT: () => c.LIVE_PREVIEW_CLEAR_EVENT,
            LIVE_PREVIEW_EVENT: () => c.LIVE_PREVIEW_EVENT,
            LIVE_PREVIEW_READY_EVENT: () => c.LIVE_PREVIEW_READY_EVENT,
            elementBuilderPreviewDecorator: () => p
        });
        var n = r(4), i = r(40), s = r(10), a = r(18), o = r(19), l = r(11), c = r(8), u = r(1);
        const d = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]);
        function f(t, e = {}, r = {}, i = "root", c = !1) {
            if (t.visibility && !(0, s.matchesCondition)(t.visibility, r)) return null;
            const u = "string" == typeof t.tagBind && t.tagBind.trim() ? t.tagBind.trim() : "", p = (0, o.resolveTagName)(t.tag, u ? r[u] : void 0), m = t.attrs || {}, y = "string" == typeof t.bind && t.bind.trim() ? t.bind.trim() : "", b = (0, o.getMetadataBindingKey)(t), g = b && e[b] ? e[b] : null, E = c && e.attrs && "object" == typeof e.attrs ? e.attrs : null, h = [ ...(0, s.evaluateClassnames)(E?.classnames, r), ...(0, s.evaluateClassnames)(m.classnames, r, t.classBind?.trim() || y || null), ...(0, s.evaluateClassnames)(g?.attrs?.classnames, r, b || null) ];
            c && r.className && h.push(r.className);
            const $ = {
                key: i,
                ...(0, a.resolveLiveHtmlAttrs)(t.htmlAttrs, r)
            }, A = h.filter(Boolean).join(" ");
            A && ($.className = A);
            const v = g?.attrs?.id || m.id || E?.id || "", _ = (0, a.interpolateWithArgs)(v, r);
            _ && ($.id = _);
            const w = {
                ...E?.style || {},
                ...g?.attrs?.style || {},
                ...m.style || {}
            };
            if (Object.keys(w).length > 0 && ($.style = (0, l.reactStyleObject)(w, r)), d.has(p)) return n.default.createElement(p, $);
            const S = Array.isArray(t.children) ? t.children : [], N = (0, a.interpolateWithArgs)("string" == typeof t.text ? t.text : "", r), T = [];
            return y ? T.push(r[y] || N) : N && T.push(N), S.forEach((t, n) => {
                T.push(f(t, e, r, t.id || `${i}-${n}`, !1));
            }), n.default.createElement(p, $, ...T);
        }
        function p(t, e) {
            const [r, n] = (0, i.useState)(null);
            if ((0, i.useEffect)(() => {
                const t = i.addons.getChannel(), r = t => {
                    t && t.storyId === e.id && n(t);
                }, s = t => {
                    t?.storyId && t.storyId !== e.id || n(e => t?.ownerId && e?.ownerId !== t.ownerId ? e : null);
                };
                return t.on(c.LIVE_PREVIEW_EVENT, r), t.on(c.LIVE_PREVIEW_CLEAR_EVENT, s), t.emit(c.LIVE_PREVIEW_READY_EVENT, {
                    storyId: e.id
                }), () => {
                    t.off(c.LIVE_PREVIEW_EVENT, r), t.off(c.LIVE_PREVIEW_CLEAR_EVENT, s);
                };
            }, [ e.id ]), !r || !Array.isArray(r.elements) || 0 === r.elements.length) return (0, u.jsxDEV)(t, {}, void 0, !1);
            const s = {
                ...r.args || {},
                ...e.args || {}
            };
            return (0, u.jsxDEV)(t, {
                component: t => (0, u.jsxDEV)(u.Fragment, {
                    children: r.elements.map((e, n) => f(e, r.attributes || {}, {
                        ...s,
                        ...t
                    }, e.id || `live-${n}`, 0 === n))
                }, void 0, !1)
            }, void 0, !1);
        }
    },
    42(t, e, r) {
        r.r(e), r.d(e, {
            scssBuilderPreviewDecorator: () => a
        });
        r(4);
        var n = r(40), i = r(8), s = r(1);
        function a(t, e) {
            return (0, n.useEffect)(() => {
                const t = n.addons.getChannel(), r = globalThis.__CAWEB_STORYBOOK_OPTIONS__ ?? {};
                let s;
                const a = new Map;
                let o, l;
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
                    for (const [t, e] of a) null === e ? t.removeAttribute("media") : t.setAttribute("media", e);
                    a.clear();
                }, p = () => {
                    if (s) {
                        for (const t of d()) (u(t) || c(t, o)) && (a.has(t) || a.set(t, t.getAttribute("media")), t.setAttribute("media", "not all"));
                        document.head.lastElementChild !== s && document.head.append(s);
                    }
                }, m = t => {
                    t?.storyId && t.storyId !== e.id || t?.ownerId && t.ownerId !== l || (s?.remove(), s = null, f(), o = null, l = null);
                }, y = r => {
                    r?.storyId === e.id && "string" == typeof r.css && ("string" == typeof r.stylesheet && r.stylesheet && [ ...d() ].some(u) ? (o !== r.stylesheet && f(), o = r.stylesheet, s || (s = document.createElement("style"), s.setAttribute("data-caweb-scss-preview", "")), l = r.ownerId, s.textContent = r.css, p()) : t.emit(i.SCSS_PREVIEW_CLEAR_EVENT, {
                        storyId: e.id,
                        error: "The SCSS preview target or main stylesheet was not found. Restart Storybook."
                    }));
                }, b = new MutationObserver(p);
                return b.observe(document.head, {
                    childList: !0
                }), t.on(i.SCSS_PREVIEW_EVENT, y), t.on(i.SCSS_PREVIEW_CLEAR_EVENT, m), t.emit(i.SCSS_PREVIEW_READY_EVENT, {
                    storyId: e.id
                }), () => {
                    b.disconnect(), t.off(i.SCSS_PREVIEW_EVENT, y), t.off(i.SCSS_PREVIEW_CLEAR_EVENT, m), m();
                };
            }, [ e.id ]), (0, s.jsxDEV)(t, {}, void 0, !1);
        }
    },
    4(t) {
        t.exports = e;
    },
    1(t) {
        t.exports = r;
    },
    40(e) {
        e.exports = t;
    },
    19(t, e, r) {
        r.r(e), r.d(e, {
            RESERVED_HTML_ATTRS: () => i,
            boundTagExpression: () => p,
            getMetadataBindingKey: () => y,
            previewableElements: () => $,
            resolveTagName: () => f,
            sanitizeNodesForSave: () => E,
            validateBindings: () => b,
            validateClassnames: () => n.validateClassnames,
            validateElementClassnames: () => n.validateElementClassnames,
            validateHtmlAttrName: () => u,
            validateNode: () => g,
            validateVisibilityRule: () => n.validateVisibilityRule
        });
        var n = r(10);
        const i = new Set([ "class", "classname", "id", "style", "data-bind", "data-tag-bind" ]), s = /^[a-z][a-z0-9-]*$/, a = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/, o = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]), l = new Map([ [ "text", "string" ], [ "color", "string" ], [ "select", "string" ], [ "radio", "string" ], [ "inline-radio", "string" ], [ "number", "number" ], [ "range", "number" ] ]), c = new Set([ "file", "object", "boolean", "check", "inline-check", "multi-select" ]);
        function u(t) {
            const e = String(t || "").trim();
            return e ? a.test(e) ? i.has(e.toLowerCase()) ? `"${e}" is reserved; use its dedicated field above.` : null : `"${e}" is not a valid HTML attribute name.` : null;
        }
        function d(t) {
            if ("string" != typeof t) return !1;
            const e = t.trim().toLowerCase();
            return s.test(e) && !o.has(e);
        }
        function f(t, e) {
            const r = String(t || "div").trim().toLowerCase();
            return d(e) ? e.trim().toLowerCase() : r;
        }
        function p(t, e) {
            const r = `values[${JSON.stringify(e)}]`, n = `${r}.trim().toLowerCase()`;
            return `typeof ${r} === 'string' && /${s.source}/.test(${n}) && !${JSON.stringify([ ...o ])}.includes(${n}) ? ${n} : ${JSON.stringify(t)}`;
        }
        function m(t) {
            if (void 0 !== t) return Array.isArray(t) ? t : Object.keys(t).filter(t => "attrs" !== t);
        }
        function y(t) {
            return ("string" == typeof t?.metadataBind ? t.metadataBind.trim() : "") || ("string" == typeof t?.bind ? t.bind.trim() : "");
        }
        function b(t, e, r) {
            const n = m(e);
            for (const i of [ "bind", "tagBind", "classBind", "metadataBind" ]) {
                const s = t[i];
                if (void 0 === s || "" === s) continue;
                if ("string" != typeof s) return `${i} must be a string.`;
                const a = s.trim();
                if (!a) continue;
                if (n && !n.includes(a)) return `Unknown ${i} attribute "${a}".`;
                if ("classBind" === i || "metadataBind" === i) continue;
                if (e && !Array.isArray(e)) {
                    const t = e[a] || {}, r = "string" == typeof t.control ? t.control : t.control?.type, n = ("string" == typeof t.type ? t.type : t.type?.name) || l.get(r);
                    if (c.has(r) || !("tagBind" === i ? "string" === n : [ "string", "number" ].includes(n))) return "tagBind" === i ? `tagBind attribute "${a}" must produce strings containing valid non-void HTML tags.` : `bind attribute "${a}" must produce string or number content, not files, objects, arrays, or booleans.`;
                    const s = t.options ?? t.control?.options;
                    if (Array.isArray(s)) for (const t of s) {
                        const e = t && "object" == typeof t ? t.value : t;
                        if ("tagBind" === i ? !d(e) : ![ "string", "number" ].includes(typeof e) || "number" == typeof e && !Number.isFinite(e)) return `${i} attribute "${a}" has an incompatible option value.`;
                    }
                }
                const o = r?.[a];
                if (null != o && "" !== o && ("tagBind" === i ? !d(o) : ![ "string", "number" ].includes(typeof o) || "number" == typeof o && !Number.isFinite(o))) return `${i} attribute "${a}" has an incompatible current value.`;
            }
            return null;
        }
        function g(t, e = "root", r, i) {
            if (!t || "object" != typeof t || Array.isArray(t)) return `${e} must be an object.`;
            if ("string" != typeof t.tag || !s.test(t.tag.trim())) return `${e}.tag must be a lowercase HTML tag name.`;
            const a = m(r), o = (0, n.validateVisibilityRule)(t.visibility, a);
            if (o) return `${e}.${o}`;
            if (void 0 !== t.attrs) {
                if (!t.attrs || "object" != typeof t.attrs || Array.isArray(t.attrs)) return `${e}.attrs must be an object.`;
                if (void 0 !== t.attrs.classnames) {
                    const r = (0, n.validateElementClassnames)(t.attrs.classnames, t.classBind, t.bind, a);
                    if (r) return `${e}.attrs.classnames ${r}`;
                }
                if (void 0 !== t.attrs.id && "string" != typeof t.attrs.id) return `${e}.attrs.id must be a string.`;
                if (void 0 !== t.attrs.style && (!t.attrs.style || "object" != typeof t.attrs.style || Array.isArray(t.attrs.style))) return `${e}.attrs.style must be an object.`;
            }
            const l = b(t, r, i);
            if (l) return `${e}.${l}`;
            if (void 0 !== t.htmlAttrs) {
                if (!t.htmlAttrs || "object" != typeof t.htmlAttrs || Array.isArray(t.htmlAttrs)) return `${e}.htmlAttrs must be an object.`;
                for (const [r, n] of Object.entries(t.htmlAttrs)) {
                    if (!r.trim()) continue;
                    const t = u(r);
                    if (t) return `${e}.htmlAttrs ${t}`;
                    if (null != n && ![ "string", "number", "boolean" ].includes(typeof n)) return `${e}.htmlAttrs["${r}"] must be a string, number, or boolean.`;
                }
            }
            if (void 0 !== t.children) {
                if (!Array.isArray(t.children)) return `${e}.children must be an array.`;
                for (const [n, s] of t.children.entries()) {
                    const t = g(s, `${e}.children[${n}]`, r, i);
                    if (t) return t;
                }
            }
            return null;
        }
        function E(t = [], e, r) {
            const n = [];
            return {
                nodes: t.map((t, i) => {
                    const s = g(t, `elements[${i}]`, e, r);
                    return s && n.push(s), s ? t : h(t);
                }),
                errors: n
            };
        }
        function h(t) {
            return {
                ...t,
                htmlAttrs: Object.fromEntries(Object.entries(t.htmlAttrs || {}).filter(([t]) => t.trim()).map(([t, e]) => [ t.trim(), e ])),
                children: (t.children || []).map(h)
            };
        }
        function $(t, e, r) {
            const i = m(e);
            return t.map(t => {
                const s = t.attrs?.classnames, {visibility: a, ...o} = t;
                return {
                    ...o,
                    ...b({
                        bind: t.bind
                    }, e, r) ? {
                        bind: ""
                    } : {},
                    ...b({
                        tagBind: t.tagBind
                    }, e, r) ? {
                        tagBind: ""
                    } : {},
                    ...b({
                        metadataBind: t.metadataBind
                    }, e) ? {
                        metadataBind: ""
                    } : {},
                    ...(0, n.validateVisibilityRule)(a, i) || void 0 === a ? {} : {
                        visibility: a
                    },
                    attrs: {
                        ...t.attrs,
                        classnames: Array.isArray(s) ? s.filter(e => !(0, n.validateElementClassnames)([ e ], t.classBind, t.bind, i)) : s
                    },
                    children: $(t.children || [], e, r)
                };
            });
        }
    },
    18(t, e, r) {
        r.r(e), r.d(e, {
            RESERVED_HTML_ATTRS: () => s.RESERVED_HTML_ATTRS,
            appendChildNode: () => b,
            createNode: () => f,
            findNode: () => m,
            flattenTree: () => p,
            getClassRuleOperator: () => c,
            interpolateWithArgs: () => i.interpolateWithArgs,
            interpolatedTextExpression: () => i.interpolatedTextExpression,
            makeNodeId: () => d,
            moveSibling: () => h,
            previewHtml: () => N,
            previewJsx: () => O,
            previewableElements: () => s.previewableElements,
            removeNode: () => g,
            resolveLiveHtmlAttrs: () => v,
            resolvePreviewText: () => S,
            resolveTagName: () => s.resolveTagName,
            restoreNode: () => E,
            setClassRuleOperator: () => u,
            updateNode: () => y,
            validateHtmlAttrName: () => s.validateHtmlAttrName
        });
        var n = r(10), i = r(11), s = r(19);
        const a = new Set([ "checked", "disabled", "hidden", "multiple", "muted", "open", "readonly", "required", "selected" ]), o = {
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
        }, l = /^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/;
        function c(t) {
            const e = Object.hasOwn(t, "when"), r = Object.hasOwn(t, "notWhen");
            return e && r ? "both" : e ? "when" : r ? "notWhen" : "";
        }
        function u(t, e) {
            const {when: r, notWhen: n, ...i} = t;
            return {
                ...i,
                [e]: "when" === e ? r ?? n ?? "" : n ?? r ?? ""
            };
        }
        function d() {
            return `el-${Math.random().toString(36).slice(2, 9)}`;
        }
        function f(t = "div") {
            return {
                id: d(),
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
        function m(t, e) {
            for (const r of t) {
                if (r.id === e) return r;
                if (Array.isArray(r.children)) {
                    const t = m(r.children, e);
                    if (t) return t;
                }
            }
            return null;
        }
        function y(t, e, r) {
            return t.map(t => t.id === e ? r(t) : Array.isArray(t.children) && t.children.length > 0 ? {
                ...t,
                children: y(t.children, e, r)
            } : t);
        }
        function b(t, e, r) {
            return e ? y(t, e, t => ({
                ...t,
                children: [ ...t.children || [], r ]
            })) : [ ...t, r ];
        }
        function g(t, e) {
            return t.filter(t => t.id !== e).map(t => ({
                ...t,
                children: Array.isArray(t.children) ? g(t.children, e) : []
            }));
        }
        function E(t, e) {
            const {node: r, parentId: n, index: i, beforeId: s, afterId: a} = e;
            if (p([ r ]).map(t => t.node.id).some(e => m(t, e))) throw new Error("An element from the deleted subtree already exists.");
            if (n && !m(t, n)) throw new Error("The deleted element’s parent no longer exists.");
            const o = t => {
                const e = [ ...t ], n = e.findIndex(t => t.id === a), o = e.findIndex(t => t.id === s), l = -1 !== n ? n : -1 !== o ? o + 1 : Math.min(i, e.length);
                return e.splice(l, 0, r), e;
            };
            return n ? y(t, n, t => ({
                ...t,
                children: o(t.children || [])
            })) : o(t);
        }
        function h(t, e, r) {
            const n = t.findIndex(t => t.id === e);
            if (-1 !== n) {
                const e = n + r;
                if (e < 0 || e >= t.length) return t;
                const i = [ ...t ], [s] = i.splice(n, 1), a = t[e];
                if (!$.has(a.tag)) {
                    const t = [ ...a.children || [] ];
                    return t.splice(r < 0 ? t.length : 0, 0, s), i[i.findIndex(t => t.id === a.id)] = {
                        ...a,
                        children: t
                    }, i;
                }
                return i.splice(e, 0, s), i;
            }
            for (const [n, i] of t.entries()) {
                const s = i.children || [], a = s.findIndex(t => t.id === e);
                if (-1 !== a && (a + r < 0 || a + r >= s.length)) {
                    const e = [ ...s ], [o] = e.splice(a, 1), l = [ ...t ];
                    return l[n] = {
                        ...i,
                        children: e
                    }, l.splice(n + (r < 0 ? 0 : 1), 0, o), l;
                }
                const o = h(s, e, r);
                if (o !== s) {
                    const e = [ ...t ];
                    return e[n] = {
                        ...i,
                        children: o
                    }, e;
                }
            }
            return t;
        }
        const $ = new Set([ "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr" ]);
        function A(t) {
            const e = t.trim().toLowerCase();
            return o[e] || t.trim();
        }
        function v(t = {}, e = {}) {
            const r = {};
            for (const [n, o] of Object.entries(t)) {
                const t = n.trim();
                if (!t || (0, s.validateHtmlAttrName)(t)) continue;
                const c = t.toLowerCase(), u = String(o ?? "").trim().match(l);
                let d = "string" == typeof o ? (0, i.interpolateWithArgs)(o, e) : o ?? "";
                if (a.has(c)) if (u) d = Boolean(e[u[1]]); else if ("boolean" != typeof d) {
                    const t = String(d).trim().toLowerCase();
                    "" === t || "true" === t ? d = !0 : "false" === t && (d = !1);
                }
                r[A(t)] = d;
            }
            return r;
        }
        function _(t, e, r = {}) {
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
        function w(t, e) {
            const r = t.trim(), n = r.toLowerCase();
            if (!r || (0, s.validateHtmlAttrName)(r)) return null;
            const o = A(r);
            if (a.has(n)) {
                if (!0 === e) return `${o}={true}`;
                if (!1 === e) return `${o}={false}`;
                const t = String(e ?? "").trim(), r = t.match(l);
                if (r) return `${o}={Boolean(values.${r[1]})}`;
                if ("" === t || "true" === t.toLowerCase()) return `${o}={true}`;
                if ("false" === t.toLowerCase()) return `${o}={false}`;
            }
            const c = String(e ?? ""), u = c.trim().match(l);
            if (u) return `${o}={values.${u[1]} ?? ''}`;
            if (i.INTERPOLATION_RE.test(c)) {
                i.INTERPOLATION_RE.lastIndex = 0;
                return `${o}={\`${c.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(i.INTERPOLATION_RE, (t, e) => `\${values.${e} ?? ''}`)}\`}`;
            }
            return `${o}=${JSON.stringify(c)}`;
        }
        function S(t, e = {}) {
            const r = (0, i.interpolateWithArgs)("string" == typeof t.text ? t.text : "", e), n = "string" == typeof t.bind ? t.bind.trim() : "";
            if (!n || !e || "object" != typeof e) return r;
            const s = e[n];
            return ("string" == typeof s || "number" == typeof s ? String(s) : "") || r;
        }
        function N(t, e = {}, r = 0, a = {}, o = !0) {
            const l = "number" == typeof e ? {} : e || {}, c = "number" == typeof e ? e : r;
            return t.map((t, e) => {
                if (t.visibility && !(0, n.matchesCondition)(t.visibility, l)) return "";
                const r = "  ".repeat(c), u = "string" == typeof t.tagBind ? t.tagBind.trim() : "", d = (0, s.resolveTagName)(t.tag, u ? l[u] : void 0), f = t.attrs || {}, p = [], m = "string" == typeof t.bind ? t.bind.trim() : "", y = (0, s.getMetadataBindingKey)(t), b = a[y]?.attrs || {}, g = o && 0 === e, E = [ ...(0, n.evaluateClassnames)(g ? a.attrs?.classnames : null, l), ...(0, n.evaluateClassnames)(f.classnames, l, t.classBind?.trim() || m || null), ...(0, n.evaluateClassnames)(b.classnames, l, y || null) ];
                if (g && l.className && E.push(l.className), E.length > 0) {
                    const t = E.join(" ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
                    p.push(`class="${t}"`);
                }
                const h = b.id || f.id || (g ? a.attrs?.id : "") || "", A = (0, i.interpolateWithArgs)(h, l);
                if (A) {
                    const t = A.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
                    p.push(`id="${t}"`);
                }
                const v = (0, i.reactStyleObject)({
                    ...b.style || {},
                    ...f.style || {}
                }, l);
                if (Object.keys(v).length > 0) {
                    const t = Object.entries(v).map(([t, e]) => `${t.replace(/[A-Z]/g, t => `-${t.toLowerCase()}`)}: ${e}`).join("; ");
                    t && p.push(`style="${t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"`);
                }
                if (t.htmlAttrs && "object" == typeof t.htmlAttrs) for (const [e, r] of Object.entries(t.htmlAttrs)) {
                    const t = _(e, r, l);
                    t && p.push(t);
                }
                const w = p.length > 0 ? `<${d} ${p.join(" ")}>` : `<${d}>`;
                if ($.has(d)) return `${r}${w}`;
                const T = S(t, l), O = Array.isArray(t.children) ? t.children : [];
                if (0 === O.length) return `${r}${w}${T}</${d}>`;
                const I = [ `${r}${w}` ];
                T.trim() && I.push(`${r}  ${T}`);
                const R = N(O, l, c + 1, a, !1);
                return R && I.push(R), I.push(`${r}</${d}>`), I.join("\n");
            }).filter(Boolean).join("\n");
        }
        function T(t, e = {}, r = 2, a = !1, o = []) {
            const l = "  ".repeat(r);
            if (t.visibility) {
                const {visibility: i, ...s} = t;
                return `${l}{${(0, n.conditionExpression)(i)} && (\n${T(s, e, r + 1, a, o)}\n${l})}`;
            }
            const c = (t.tag || "div").trim().toLowerCase(), u = "string" == typeof t.tagBind && t.tagBind.trim() ? t.tagBind.trim() : "";
            let d = c;
            u && !$.has(c) && (d = `Tag${o.length}`, o.push(`const ${d} = ${(0, s.boundTagExpression)(c, u)};`));
            const f = t.attrs || {}, p = "string" == typeof t.bind && t.bind.trim() ? t.bind.trim() : "", m = (0, s.getMetadataBindingKey)(t), y = m && e[m] ? e[m] : null, b = a && e.attrs && "object" == typeof e.attrs ? e.attrs : null, g = [ ...(0, n.collectClassnameExpressions)(b?.classnames, null), ...(0, n.collectClassnameExpressions)(f.classnames, t.classBind?.trim() || p || null), ...(0, n.collectClassnameExpressions)(y?.attrs?.classnames, m || null) ];
            a && g.push("values.className");
            const E = [];
            g.length > 0 && E.push(`className={[${g.join(", ")}].filter(Boolean).join(' ')}`);
            const h = y?.attrs?.id || f.id || b?.id || "";
            if (h) {
                const t = "string" == typeof h ? (0, i.interpolatedTextExpression)(h) : null;
                E.push(`id={${t ?? JSON.stringify(h)}}`);
            }
            const A = {
                ...b?.style || {},
                ...y?.attrs?.style || {},
                ...f.style || {}
            };
            if (Object.keys(A).length > 0 && E.push(`style={${(0, i.styleObjectExpression)(A)}}`), t.htmlAttrs && "object" == typeof t.htmlAttrs) for (const [e, r] of Object.entries(t.htmlAttrs)) {
                const t = w(e, r);
                t && E.push(t);
            }
            const v = E.length > 0 ? `<${d} ${E.join(" ")}>` : `<${d}>`;
            if ($.has(c)) return `${l}${v.slice(0, -1)} />`;
            const _ = Array.isArray(t.children) ? t.children : [], S = "string" == typeof t.text ? t.text : "", N = (0, i.interpolatedTextExpression)(S);
            if (0 === _.length) {
                if (p) {
                    return `${l}${v}${S ? `{values.${p} || ${N ?? JSON.stringify(S)}}` : `{values.${p} ?? ''}`}</${d}>`;
                }
                return `${l}${v}${N ? `{${N}}` : S}</${d}>`;
            }
            const O = [ `${l}${v}` ];
            p ? O.push(`${l}  ${S ? `{values.${p} || ${N ?? JSON.stringify(S)}}` : `{values.${p} ?? ''}`}`) : S.trim() && O.push(`${l}  ${N ? `{${N}}` : S}`);
            for (const t of _) O.push(T(t, e, r + 1, !1, o));
            return O.push(`${l}</${d}>`), O.join("\n");
        }
        function O(t, e, r = {}, n = {}) {
            const s = function(t = "") {
                return t.split("-").filter(Boolean).map(t => t.charAt(0).toUpperCase() + t.slice(1)).join("");
            }(t) || "Component", a = [], o = 1 !== e.length || e[0].visibility ? [ "    <>", ...e.map((t, e) => T(t, r, 3, 0 === e, a)), "    </>" ].join("\n") : T(e[0], r, 2, !0, a), l = a.length > 0 ? `${a.map(t => `  ${t}`).join("\n")}\n` : "", c = new Set(p(e).flatMap(t => {
                const e = Object.values(t.node.htmlAttrs || {}).flatMap(t => "string" == typeof t ? [ ...t.matchAll(i.INTERPOLATION_RE) ].map(t => t[1]) : []), r = "string" == typeof t.node.text ? [ ...t.node.text.matchAll(i.INTERPOLATION_RE) ].map(t => t[1]) : [], n = t.node.attrs?.classnames, s = (Array.isArray(n) ? n : [ n ]).flatMap(t => "string" == typeof t ? [ ...t.matchAll(i.INTERPOLATION_RE) ].map(t => t[1]) : []);
                return [ t.node.bind?.trim(), t.node.tagBind?.trim(), t.node.visibility?.attr, ...e, ...r, ...s ];
            }).filter(Boolean)), u = Object.entries(n || {}).filter(([t, e]) => c.has(t) && void 0 !== e);
            return `import defaultAttributes from './default-attributes.json';\nimport './styles.scss';\n\nexport default function ${s}(props) {\n  const values = { ...defaultAttributes, ...props };\n${l}${u.length > 0 ? `  // Live Controls args: ${JSON.stringify(Object.fromEntries(u))}\n` : ""}\n  return (\n${o}\n  );\n}\n`;
        }
    },
    8(t, e, r) {
        r.r(e), r.d(e, {
            ATTRIBUTES_LOADED_EVENT: () => i,
            ATTRIBUTES_UPDATED_EVENT: () => n,
            CONTROLS_PREVIEW_EVENT: () => s,
            CONTROLS_PREVIEW_READY_EVENT: () => a,
            ELEMENTS_SAVED_EVENT: () => u,
            LIVE_PREVIEW_CLEAR_EVENT: () => l,
            LIVE_PREVIEW_EVENT: () => o,
            LIVE_PREVIEW_READY_EVENT: () => c,
            SCSS_PREVIEW_CLEAR_EVENT: () => f,
            SCSS_PREVIEW_EVENT: () => d,
            SCSS_PREVIEW_READY_EVENT: () => p
        });
        const n = "caweb/attributes/updated", i = "caweb/attributes/loaded", s = "caweb/attribute-builder/controls-preview", a = "caweb/attribute-builder/controls-preview-ready", o = "caweb/element-builder/preview", l = "caweb/element-builder/preview-clear", c = "caweb/element-builder/preview-ready", u = "caweb/element-builder/saved", d = "caweb/scss-builder/preview", f = "caweb/scss-builder/preview-clear", p = "caweb/scss-builder/preview-ready";
    },
    14(t, e, r) {
        r.r(e), r.d(e, {
            applyPriorityOrder: () => s,
            buildArgTypes: () => a,
            buildArgs: () => o,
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
            }), a = Object.fromEntries(s), o = {};
            for (const [t] of s) Object.prototype.hasOwnProperty.call(e, t) && (o[t] = e[t]);
            for (const [t, r] of Object.entries(e)) Object.prototype.hasOwnProperty.call(o, t) || (o[t] = r);
            return {
                argTypes: a,
                args: o
            };
        }
        const a = (t = {}, e = {}) => {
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
            var a;
            return (a = n(t), [ ...a ].sort(([, t], [, e]) => (t?.priority ?? Number.MAX_SAFE_INTEGER) - (e?.priority ?? Number.MAX_SAFE_INTEGER))).forEach(([t, n]) => {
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
                const a = n.category && i.get(n.category) || "", o = {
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
                        category: n.category ? `${a}${n.category}` : n.category,
                        defaultValue: {
                            summary: "string" == typeof e[t] ? e[t] : JSON.stringify(e[t])
                        }
                    }
                };
                !1 === n.control ? (o.control = !1, n.options && (o.options = n.options)) : n.options ? (o.options = n.options, n.control && "object" == typeof n.control ? o.control = {
                    type: n.control.type || "select",
                    ...n.control,
                    ...n.labels && !n.control.labels && {
                        labels: n.labels
                    }
                } : o.control = {
                    type: n.control || "select",
                    ...n.labels && {
                        labels: n.labels
                    }
                }) : (void 0 !== n.type && (o.type = {
                    name: n.type,
                    required: n.required ?? !1
                }), n.control ? o.control = n.control : "array" === n.type || "object" === n.type ? o.control = "object" : "boolean" === n.type ? o.control = "boolean" : "number" === n.type ? o.control = "number" : "string" === n.type && (o.control = "text")), r[t] = o;
            }), s(r).argTypes;
        }, o = (t = {}, e = {}) => {
            const r = {
                ...e
            }, i = Object.fromEntries(n(t));
            return Object.values(i).forEach(t => {
                if (t?.if && "includes" in t.if) {
                    const e = t.if.arg, n = t.if.includes, i = `__${e}_includes_${String(n)}`, s = r[e];
                    r[i] = Array.isArray(s) && s.some(t => "string" == typeof t ? t === n : t && "object" == typeof t && t.platform === n);
                }
            }), s(i, r).args;
        }, l = a;
    },
    10(t, e, r) {
        r.r(e), r.d(e, {
            collectClassnameExpressions: () => m,
            conditionExpression: () => u,
            evaluateClassnames: () => p,
            matchesCondition: () => c,
            validateClassnames: () => d,
            validateElementClassnames: () => f,
            validateVisibilityRule: () => l
        });
        var n = r(11);
        const i = new Set([ "attr", "when", "notWhen", "class", "template" ]), s = new Set([ "attr", "when", "notWhen" ]), a = (t, e) => Object.prototype.hasOwnProperty.call(t, e);
        function o(t, e) {
            if (!a(t, "when") && !a(t, "notWhen")) return `${e} requires when or notWhen.`;
            for (const r of [ "when", "notWhen" ]) {
                if (a(t, r) && ![ "string", "number", "boolean" ].includes(typeof t[r])) return `${e}.${r} must be a string, number, or boolean.`;
                if ("number" == typeof t[r] && !Number.isFinite(t[r])) return `${e}.${r} must be a finite number.`;
            }
            return null;
        }
        function l(t, e) {
            return void 0 === t ? null : !t || "object" != typeof t || Array.isArray(t) ? "visibility must be a rule object." : Object.keys(t).some(t => !s.has(t)) ? "visibility contains an unsupported rule property." : "string" == typeof t.attr && t.attr.trim() ? e && !e.includes(t.attr) ? `Unknown visibility attribute "${t.attr}".` : o(t, "visibility") : "visibility.attr must identify the controlling attribute.";
        }
        function c(t, e = {}, r = null) {
            const n = e[t.attr ?? r];
            return !(null == n || a(t, "when") && n !== t.when || a(t, "notWhen") && n === t.notWhen);
        }
        function u(t, e = null) {
            const r = `values[${JSON.stringify(t.attr ?? e)}]`, n = [ `${r} != null` ];
            return a(t, "when") && n.push(`${r} === ${JSON.stringify(t.when)}`), a(t, "notWhen") && n.push(`${r} !== ${JSON.stringify(t.notWhen)}`), n.join(" && ");
        }
        function d(t, {root: e = !1, allowAttr: r = !1} = {}) {
            if ("string" == typeof t) return t.trim() ? null : "classnames must not be empty.";
            if (!Array.isArray(t)) return "classnames must be a string or an array.";
            for (const [n, s] of t.entries()) {
                if ("string" == typeof s && s.trim()) continue;
                if (!s || "object" != typeof s || Array.isArray(s)) return `classnames[${n}] must be a non-empty string or a rule object.`;
                if (Object.keys(s).some(t => !i.has(t))) return `classnames[${n}] contains an unsupported rule property.`;
                if (e && ("string" != typeof s.attr || !s.attr.trim())) return `classnames[${n}].attr must identify the controlling attribute.`;
                if (!e && !r && a(s, "attr")) return `classnames[${n}].attr is only supported on root rules.`;
                if (r && a(s, "attr") && ("string" != typeof s.attr || !s.attr.trim())) return `classnames[${n}].attr must identify the controlling attribute.`;
                const t = o(s, `classnames[${n}]`);
                if (t) return t;
                if (a(s, "class") === a(s, "template")) return `classnames[${n}] requires either class or template.`;
                const l = s.class ?? s.template;
                if ("string" != typeof l || !l.trim()) return `classnames[${n}] must have a non-empty class or template.`;
            }
            return null;
        }
        function f(t, e, r, n) {
            const i = d(t, {
                allowAttr: !0
            });
            if (i) return i;
            const s = "string" == typeof e ? e.trim() : "", a = "string" == typeof r ? r.trim() : "";
            if (Array.isArray(t) && t.some(t => "object" == typeof t)) for (const e of t) {
                if ("string" == typeof e) continue;
                const t = e.attr?.trim() || s || a;
                if (!t) return "Conditional classnames require a class rule attribute or a content binding.";
                if (n && !n.includes(t)) return `Unknown class rule attribute "${t}".`;
            }
            return null;
        }
        function p(t, e = {}, r = null, {interpolateStatic: i = !0} = {}) {
            return (Array.isArray(t) ? t : t ? [ t ] : []).flatMap(t => {
                if ("string" == typeof t) {
                    const r = i ? (0, n.interpolateWithArgs)(t.trim(), e) : t.trim();
                    return r ? [ r ] : [];
                }
                const s = e[t.attr ?? r];
                if (!c(t, e, r)) return [];
                return [ (t.class ?? t.template).replaceAll("{{value}}", String(s)) ];
            });
        }
        function m(t, e = null, {interpolateStatic: r = !0} = {}) {
            return (Array.isArray(t) ? t : t ? [ t ] : []).map(t => {
                if ("string" == typeof t) {
                    const e = t.trim();
                    return r && (0, n.interpolatedTextExpression)(e) || JSON.stringify(e);
                }
                const i = `values[${JSON.stringify(t.attr ?? e)}]`, s = `${JSON.stringify(t.class ?? t.template)}.replaceAll('{{value}}', String(${i}))`;
                return `(${u(t, e)} ? ${s} : '')`;
            });
        }
    },
    11(t, e, r) {
        r.r(e), r.d(e, {
            INTERPOLATION_RE: () => n,
            interpolateWithArgs: () => o,
            interpolatedTextExpression: () => l,
            reactStyleObject: () => i,
            styleObjectExpression: () => a
        });
        const n = /\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}/g;
        function i(t = {}, e) {
            return Object.fromEntries(Object.entries(t).map(([t, r]) => [ t.startsWith("--") ? t : t.replace(/^-ms-/, "ms-").replace(/-([a-z])/g, (t, e) => e.toUpperCase()), void 0 === e ? r : s(r, e) ]));
        }
        function s(t, e) {
            if ("string" != typeof t) return t;
            const r = t.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/);
            return r ? e[r[1]] ?? "" : o(t, e);
        }
        function a(t = {}) {
            return `{${Object.entries(i(t)).map(([t, e]) => {
                const r = "string" == typeof e ? e.match(/^\{\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\}\}$/) : null, n = r ? `values.${r[1]} ?? ''` : "string" == typeof e ? l(e) : null;
                return `${JSON.stringify(t)}: ${n ? `(${n})` : JSON.stringify(e)}`;
            }).join(", ")}}`;
        }
        function o(t, e = {}) {
            return String(t ?? "").replace(n, (t, r) => e && void 0 !== e[r] && null !== e[r] ? String(e[r]) : "");
        }
        function l(t) {
            if (!t.match(n)) return null;
            return `\`${t.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(n, (t, e) => `\${values.${e} ?? ''}`)}\``;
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

let a = {};

(() => {
    s.r(a), s.d(a, {
        createValidationDecorator: () => u,
        default: () => d
    });
    var t = s(40), e = s(41), r = s(42), n = s(8), i = s(14), o = s(1);
    const l = new Map, c = (t = {}, e = {}, r) => {
        const n = {};
        return Object.entries(e).forEach(([e, i]) => {
            const s = i?.validation;
            if (!i?.name || i?.table?.disable || !s) return;
            const {itemField: a, ...o} = s, l = t[e];
            if (a && Array.isArray(l)) for (const t of l) {
                if (!t || "object" != typeof t) continue;
                const e = r(t[a] ?? "", o);
                if (!e.valid) {
                    n[i.name] = `"${t.label || "Item"}": ${e.reason}`;
                    break;
                }
            } else if ("string" == typeof l || o.required) {
                const t = r(l ?? "", o);
                t.valid || (n[i.name] = t.reason);
            }
        }), n;
    };
    function u(e) {
        if ("function" != typeof e) throw new Error("A validation callback is required.");
        return (r, i) => {
            const [s] = (0, t.useArgs)(), [a, u] = (0, t.useState)(null);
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
                const t = a?.storyId === i.id && a.argTypes || l.get(i.id) || {}, r = c(s, t, e);
                try {
                    window.parent.__CAWEB_CONTROL_ERRORS__ = r, window.parent.dispatchEvent(new CustomEvent("caweb:control-errors"));
                } catch (t) {
                    if ("SecurityError" !== t?.name) throw t;
                    console.warn("Control validation cannot access a cross-origin parent frame.", t);
                }
            }, [ s, i.id, a ]), (0, o.jsxDEV)(r, {}, void 0, !1);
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
                    const [, i, s] = n, a = r[i], o = Array.isArray(a) && a.some(t => ((t, e) => "string" == typeof t ? t === e : Boolean(t && "object" == typeof t && t.platform === e))(t, s));
                    Boolean(r[e]) !== o && (t[e] = o);
                }), Object.keys(t).length > 0 && n(t);
            }, [ r, n ]), (0, o.jsxDEV)(e, {}, void 0, !1);
        }, e.elementBuilderPreviewDecorator, r.scssBuilderPreviewDecorator ]
    };
})();

const o = a.createValidationDecorator, l = a.default;

export { o as createValidationDecorator, l as default };
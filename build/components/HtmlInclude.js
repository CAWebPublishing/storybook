// src/components/HtmlInclude.jsx
import { jsx } from "react/jsx-runtime";
function HtmlInclude({ html, as: Tag = "div", className }) {
  return /* @__PURE__ */ jsx(Tag, { className, dangerouslySetInnerHTML: { __html: html } });
}
export {
  HtmlInclude as default
};

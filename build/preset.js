import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolveProjectOptions } from "./options.js";
import { webpackFinal } from "./webpack.js";
const require2 = createRequire(import.meta.url);
const directory = path.dirname(fileURLToPath(import.meta.url));
const builders = (options) => ({ attributes: true, elements: true, scss: true, split: true, ...options.builders });
function addons(options = {}) {
  return [
    ...options.docs === false ? [] : [require2.resolve("@storybook/addon-docs/preset")],
    ...options.compiler === false ? [] : [require2.resolve("@storybook/addon-webpack5-compiler-swc/preset")]
  ];
}
function managerEntries(existing = [], options = {}) {
  const enabled = builders(options);
  const editing = options.configType !== "PRODUCTION";
  const entries = [path.join(directory, "client/manager.js")];
  for (const [name, file] of Object.entries({
    attributes: "attribute-builder",
    elements: "element-builder",
    scss: "scss-builder",
    split: "panel-split"
  })) {
    if (enabled[name] && (editing || name === "split")) entries.push(path.join(directory, `client/${file}.js`));
  }
  return [...existing, ...entries];
}
function managerHead(existing = "", options = {}) {
  const paths = resolveProjectOptions(options);
  const settings = {
    roots: paths.roots.map((root) => path.relative(paths.rootDir, root).split(path.sep).join("/")),
    defaultDirs: options.defaultDirs ?? {}
  };
  const json = JSON.stringify(settings).replace(/</g, "\\u003c");
  return `${existing}<script>globalThis.__CAWEB_STORYBOOK_OPTIONS__=${json};</script>`;
}
function previewAnnotations(existing = []) {
  return [...existing, path.join(directory, "preview.js")];
}
export {
  addons,
  managerEntries,
  managerHead,
  previewAnnotations,
  webpackFinal
};

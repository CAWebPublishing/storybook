import path from "node:path";
import { resolveProjectOptions } from "./options.js";
async function webpackFinal(config, options = {}) {
  const paths = resolveProjectOptions(options);
  const { createStorybookWebpackFinal } = await import("@caweb/webpack");
  const result = await createStorybookWebpackFinal({
    rootDir: paths.rootDir,
    srcDir: paths.srcDir,
    html: { rootDir: paths.srcDir }
  })(config);
  if (options.builders?.scss === false) return result;
  const rule = result.module.rules.find((rule2) => Array.isArray(rule2.use) && rule2.use.some((loader) => {
    const loaderPath = typeof loader === "string" ? loader : loader?.loader;
    return typeof loaderPath === "string" && /(?:^|[/\\])sass-loader(?:[/\\]|$)/.test(loaderPath);
  }));
  if (!rule) throw new Error("Storybook SCSS loader configuration was not found.");
  const originalExclude = rule.exclude;
  const originalUse = rule.use;
  const styleLoader = typeof originalUse[0] === "string" ? originalUse[0] : originalUse[0]?.loader;
  if (typeof styleLoader !== "string") throw new Error("Storybook style-loader configuration was not found.");
  const referencedUse = originalUse.slice(1).map((loader, index) => typeof loader === "string" ? loader : { ...loader, ident: loader.ident || `caweb-scss-loader-${index}` });
  rule.exclude = [...Array.isArray(originalExclude) ? originalExclude : originalExclude ? [originalExclude] : [], paths.entry];
  rule.use = ({ resource }) => [
    {
      loader: styleLoader,
      ident: `caweb-scss-style:${resource}`,
      options: {
        attributes: { "data-caweb-stylesheet": path.relative(paths.rootDir, resource).split(path.sep).join("/") }
      }
    },
    ...referencedUse
  ];
  result.module.rules.push({
    ...rule,
    exclude: originalExclude,
    include: paths.entry,
    use: [
      { loader: styleLoader, options: { attributes: { "data-caweb-main-styles": "true" } } },
      ...originalUse.slice(1)
    ]
  });
  return result;
}
export {
  webpackFinal
};

import { resolveProjectOptions } from "./options.js";
import { registerAttributesMiddleware } from "./utils/attributesApi.js";
import { registerElementsMiddleware } from "./utils/elementsApi.js";
import { registerScssMiddleware } from "./utils/scssApi.js";
function createMiddleware(options = {}) {
  const paths = resolveProjectOptions(options);
  const builders = { attributes: true, elements: true, scss: true, ...options.builders };
  return (router) => {
    if (builders.attributes) registerAttributesMiddleware(router, paths);
    if (builders.elements) registerElementsMiddleware(router, paths);
    if (builders.scss) registerScssMiddleware(router, paths);
  };
}
export {
  createMiddleware
};

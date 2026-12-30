import { resolveProjectOptions } from './options.js';
import { registerAttributesMiddleware } from './utils/attributesApi.js';
import { registerElementsMiddleware } from './utils/elementsApi.js';
import { registerScssMiddleware } from './utils/scssApi.js';
import { registerStoryDeleteMiddleware } from './utils/storyDeleteApi.js';

/**
 * Create a Storybook middleware preset that registers enabled CAWeb APIs.
 * @param {object} [options={}] Consumer project and builder options.
 * @returns {(router: object) => void} Storybook middleware registration callback.
 */
export function createMiddleware(options = {}) {
  const paths = resolveProjectOptions(options);
  const builders = { attributes: true, elements: true, scss: true, ...options.builders };
  return (router) => {
    registerStoryDeleteMiddleware(router, paths);
    if (builders.attributes) registerAttributesMiddleware(router, { ...paths, divi: options.divi === true,
      prepareProjectChanges: options.prepareProjectChanges });
    if (builders.elements) registerElementsMiddleware(router, paths);
    if (builders.scss) registerScssMiddleware(router, paths);
  };
}

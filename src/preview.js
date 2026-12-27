// .storybook/preview.js
import { addons, useArgs, useEffect, useState } from 'storybook/preview-api';

import { elementBuilderPreviewDecorator } from './addons/element-builder/livePreviewDecorator.jsx';
import { scssBuilderPreviewDecorator } from './addons/scss-builder/livePreviewDecorator.jsx';
import { CONTROLS_PREVIEW_EVENT, CONTROLS_PREVIEW_READY_EVENT } from './addons/shared/events.js';


const argTypesByStoryId = new Map();

/** Match a selected item represented either as a string or platform object. */
const matchesItem = (item, expected) =>
  typeof item === 'string'
    ? item === expected
    : Boolean(item && typeof item === 'object' && item.platform === expected);

/** Count leading zero-width spaces used to encode a control's sort priority. */
const countLeadingZwsp = (str = '') => {
  const match = str.match(/^\u200B+/);
  return match ? match[0].length : Number.MAX_SAFE_INTEGER;
};

/** Validate configured URL controls and return errors keyed by control name. */
const getValidationErrors = (args = {}, argTypes = {}, validateHref) => {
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
        if (!item || typeof item !== 'object') {
          continue;
        }
        const res = validateHref(item[itemField] ?? '', hrefOptions);
        if (!res.valid) {
          errors[meta.name] = `"${item.label || 'Item'}": ${res.reason}`;
          break;
        }
      }
      return;
    }

    if (typeof value === 'string' || hrefOptions.required) {
      const res = validateHref(value ?? '', hrefOptions);
      if (!res.valid) {
        errors[meta.name] = res.reason;
      }
    }
  });

  return errors;
};

/** Keep generated `includes` controls in sync with their source array args. */
const syncIncludesDecorator = (Story) => {
  const [args, updateArgs] = useArgs();

  useEffect(() => {
    const updates = {};

    Object.keys(args).forEach((key) => {
      const match = key.match(/^__(.+)_includes_(.+)$/);
      if (!match) {
        return;
      }

      const [, sourceArg, expectedItem] = match;
      const arr = args[sourceArg];
      const hasItem =
        Array.isArray(arr) && arr.some((item) => matchesItem(item, expectedItem));

      if (Boolean(args[key]) !== hasItem) {
        updates[key] = hasItem;
      }
    });

    if (Object.keys(updates).length > 0) {
      updateArgs(updates);
    }
  }, [args, updateArgs]);

  return <Story />;
};

/** Subscribe to control-preview updates for one story and return the unsubscribe callback. */
function observeControlsPreview(channel, storyId, onUpdate) {
  const handlePreview = (payload) => {
    if (payload?.storyId === storyId) onUpdate(payload.argTypes);
  };
  channel.on(CONTROLS_PREVIEW_EVENT, handlePreview);
  channel.emit(CONTROLS_PREVIEW_READY_EVENT, { storyId });
  return () => channel.off(CONTROLS_PREVIEW_EVENT, handlePreview);
}

/**
 * Create a decorator that validates current Storybook args and reports errors to the manager.
 * @param {(value: string, options: object) => {valid: boolean, reason?: string}} validateHref URL validator.
 * @returns {Function} Storybook decorator.
 */
export function createValidationDecorator(validateHref) {
  if (typeof validateHref !== 'function') throw new Error('A validation callback is required.');
  return (Story, context) => {
    const [args] = useArgs();
    const [draft, setDraft] = useState(null);

    useEffect(() => observeControlsPreview(addons.getChannel(), context.id, (argTypes) => {
      setDraft({ storyId: context.id, argTypes });
    }), [context.id]);

    useEffect(() => {
      const storyArgTypes = (draft?.storyId === context.id && draft.argTypes) ||
        argTypesByStoryId.get(context.id) || {};
      const errors = getValidationErrors(args, storyArgTypes, validateHref);
      try {
        window.parent.__CAWEB_CONTROL_ERRORS__ = errors;
        window.parent.dispatchEvent(new CustomEvent('caweb:control-errors'));
      } catch (error) {
        if (error?.name !== 'SecurityError') throw error;
        // A cross-origin embedding page cannot receive validation markers from the preview iframe.
        console.warn('Control validation cannot access a cross-origin parent frame.', error);
      }
    }, [args, context.id, draft]);

    return <Story />;
  };
}

export default {
  parameters: {
    layout: 'fullscreen',
    controls: {
      expanded: true,
      sort: 'none',
    },
    docs: {
      controls: {
        sort: 'none',
      },
    },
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

          return (a?.table?.category || '').localeCompare(
            b?.table?.category || ''
          );
        }
      );

      const sorted = Object.fromEntries(entries);
      if (context.id) {
        argTypesByStoryId.set(context.id, sorted);
      }

      return sorted;
    },
  ],
  decorators: [
    syncIncludesDecorator,
    elementBuilderPreviewDecorator,
    scssBuilderPreviewDecorator,
  ],
};

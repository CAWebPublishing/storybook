// .storybook/preview.js
import { addons, useArgs, useEffect, useState } from 'storybook/preview-api';

import { elementBuilderPreviewDecorator } from './addons/element-builder/livePreviewDecorator.jsx';
import { scssBuilderPreviewDecorator } from './addons/scss-builder/livePreviewDecorator.jsx';
import { CONTROLS_PREVIEW_EVENT, CONTROLS_PREVIEW_READY_EVENT, NESTED_CONTROLS_EVENT, NESTED_CONTROLS_READY_EVENT } from './addons/shared/events.js';
import { applyPriorityOrder, PROJECT_CONDITION_GLOBAL } from './utils/buildArgTypes.js';
import { matchesArrayControlCondition, parseArrayConditionMirror } from './utils/includesMirror.js';


const argTypesByStoryId = new Map();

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

/** Keep hidden array condition Controls in sync with their source args. */
const syncIncludesDecorator = (Story) => {
  const [args, updateArgs] = useArgs();

  useEffect(() => {
    const updates = {};

    Object.keys(args).forEach((key) => {
      const rule = parseArrayConditionMirror(key);
      if (!rule) {
        return;
      }

      const hasItem = matchesArrayControlCondition(rule, args[rule.arg]);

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
    const [nested, setNested] = useState(null);

    useEffect(() => observeControlsPreview(addons.getChannel(), context.id, (argTypes) => {
      setDraft({ storyId: context.id, argTypes });
    }), [context.id]);

    useEffect(() => {
      const channel = addons.getChannel();
      const receive = (payload) => {
        if (payload?.storyId === context.id) setNested(payload);
      };
      channel.on(NESTED_CONTROLS_EVENT, receive);
      channel.emit(NESTED_CONTROLS_READY_EVENT, { storyId: context.id });
      return () => channel.off(NESTED_CONTROLS_EVENT, receive);
    }, [context.id]);

    useEffect(() => {
      const original = (draft?.storyId === context.id && draft.argTypes) ||
        argTypesByStoryId.get(context.id) || {};
      const storyArgTypes = { ...original, ...(nested?.storyId === context.id ? nested.argTypes : {}) };
      const errors = getValidationErrors(args, storyArgTypes, validateHref);
      try {
        window.parent.__CAWEB_CONTROL_ERRORS__ = errors;
        window.parent.dispatchEvent(new CustomEvent('caweb:control-errors'));
      } catch (error) {
        if (error?.name !== 'SecurityError') throw error;
        // A cross-origin embedding page cannot receive validation markers from the preview iframe.
        console.warn('Control validation cannot access a cross-origin parent frame.', error);
      }
    }, [args, context.id, draft, nested]);

    return <Story />;
  };
}

export default {
  initialGlobals: { [PROJECT_CONDITION_GLOBAL]: true },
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
      const { argTypes: sorted } = applyPriorityOrder(context.argTypes || {});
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

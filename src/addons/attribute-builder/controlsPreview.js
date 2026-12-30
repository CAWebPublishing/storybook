import { applyPriorityOrder, buildArgTypes } from '../../utils/buildArgTypes.js';
import { CONTROLS_PREVIEW_EVENT, PROJECT_VALUES_SAVED_EVENT } from '../shared/events.js';
import { matchesArrayControlCondition, parseArrayConditionMirror } from '../../utils/includesMirror.js';
import { normalizeAttributeTarget } from '../../utils/attributeTarget.js';

const previews = new Map();
/** Test own-property presence without confusing a missing arg with an undefined value. */
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Save targeted project values or prepare color defaults before native story saving. */
export async function saveControlsStory(api, saveStory, onSaved) {
  const story = api.getCurrentStoryData();
  if (story?.type !== 'story') throw new Error('Saving Controls requires the current story.');
  const rawTarget = story.parameters?.caweb?.attributeTarget;
  const target = rawTarget === undefined ? null : normalizeAttributeTarget(rawTarget);
  if (target?.scope === 'project') {
    if (story.refId) throw new Error('Saving project values requires a local story.');
    const endpoint = story.parameters.caweb.projectValuesEndpoint || '/__caweb/project-values';
    if (typeof endpoint !== 'string' || !/^\/__caweb\/[a-z0-9-]+$/.test(endpoint)) {
      throw new Error('Project values require a local CAWeb save endpoint.');
    }
    const savedArgs = { ...story.args };
    const values = Object.fromEntries(Object.entries(savedArgs).filter(([key]) =>
      Object.hasOwn(story.argTypes || {}, key) && !parseArrayConditionMirror(key) && !key.startsWith('__caweb_')));
    const response = await fetch(endpoint, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(endpoint === '/__caweb/project-values' ? { target, values } : values) });
    if (!(response.headers.get('content-type') || '').includes('application/json')) {
      throw new Error('Saving project values requires the updated Storybook development server.');
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result?.error || `Request failed (${response.status}).`);
    const generic = endpoint === '/__caweb/project-values';
    const persisted = generic ? result?.defaults : result;
    if (generic && result?.ok !== true || !persisted || typeof persisted !== 'object' || Array.isArray(persisted) ||
        Object.entries(values).some(([key, value]) => JSON.stringify(persisted[key]) !== JSON.stringify(value))) {
      throw new Error('The server did not return the saved project values.');
    }
    await api.updateStory(story.id, { initialArgs: savedArgs });
    api.emit?.(PROJECT_VALUES_SAVED_EVENT, { storyId: story.id, args: savedArgs });
    onSaved?.(savedArgs);
    return result;
  }
  const clearedColors = Object.fromEntries(Object.entries(story.initialArgs || {}).filter(([key, value]) => {
    const control = story.argTypes?.[key]?.control;
    const type = typeof control === 'string' ? control : control?.type;
    return type === 'color' && typeof value === 'string' && value !== '' && story.args?.[key] === undefined;
  }).map(([key]) => [key, '']));
  if (Object.keys(clearedColors).length) {
    try {
      await api.updateStory(story.id, { args: { ...story.args, ...clearedColors } });
      api.updateStoryArgs(story, clearedColors);
    } catch (error) {
      console.error('Unable to persist cleared color controls:', error);
      throw error;
    }
  }
  const savedArgs = { ...story.args };
  const result = await saveStory();
  onSaved?.(savedArgs);
  return result;
}

/** Rebase Controls after a project form has already persisted selected values. */
export async function syncPersistedProjectValues(api, payload) {
  const story = api.getCurrentStoryData();
  if (!story || story.type !== 'story' || story.refId || payload?.storyId !== story.id ||
      normalizeAttributeTarget(story.parameters?.caweb?.attributeTarget).scope !== 'project') {
    throw new Error('Controls synchronization requires the current local project story.');
  }
  const { values, previous } = payload;
  if (!values || typeof values !== 'object' || Array.isArray(values) ||
      !previous || typeof previous !== 'object' || Array.isArray(previous) ||
      Object.keys(values).some((key) => !Object.hasOwn(story.argTypes || {}, key) || !Object.hasOwn(previous, key))) {
    throw new Error('Invalid saved project values.');
  }
  const initialArgs = { ...story.initialArgs, ...values };
  await api.updateStory(story.id, { initialArgs });
  const current = api.getCurrentStoryData();
  const updates = current?.id === story.id ? Object.fromEntries(Object.entries(values).filter(([key]) =>
    JSON.stringify(current.args?.[key]) === JSON.stringify(previous[key]))) : {};
  if (Object.keys(updates).length) api.updateStoryArgs(current, updates);
  api.emit?.(PROJECT_VALUES_SAVED_EVENT, { storyId: story.id, args: values });
}

/** Merge generated arg types with user settings while keeping the control editable. */
function normalizedArgType(key, argType, original = {}) {
  const preserved = { ...original };
  for (const field of ['name', 'description', 'priority', 'validation', 'if', 'type', 'control', 'options']) {
    delete preserved[field];
  }
  const control = typeof argType.control === 'string'
    ? { type: argType.control, disable: false }
    : argType.control && typeof argType.control === 'object' && !hasOwn(argType.control, 'disable')
      ? { ...argType.control, disable: false }
      : argType.control;
  return {
    ...preserved,
    ...argType,
    name: argType.name || key,
    ...(control !== undefined && { control }),
    table: { ...original.table, ...argType.table, category: argType.table?.category ?? '' },
  };
}

/** Apply a temporary attribute definition and its default to a Storybook story. */
export function updateControlsPreview({
  api, storyId, owner, attributes, defaults, selectedKey, payload, previewDefault, projectAttributes,
}) {
  const story = api.getCurrentStoryData();
  if (!story || story.type !== 'story' || story.id !== storyId || story.refId) {
    throw new Error('Controls preview requires the current local story.');
  }
  const { key, definition, defaultValue } = payload;
  if (!key || key === 'attrs' || (key !== selectedKey && hasOwn(attributes, key))) {
    throw new Error('Enter an attribute key that is not already in use.');
  }

  let preview = previews.get(storyId);
  const originalArgTypes = preview?.argTypes || story.argTypes || {};
  if (key !== selectedKey && !hasOwn(attributes, key) && hasOwn(originalArgTypes, key)) {
    throw new Error('That key is already used by another story control.');
  }
  if (!preview) {
    preview = {
      owner,
      argTypes: { ...story.argTypes },
      args: {},
      lastKey: null,
      lastDefault: null,
      lastOwner: null,
    };
    previews.set(storyId, preview);
  }
  const ownerChanged = preview.owner !== owner;
  preview.owner = owner;

  const draftAttributes = { ...attributes };
  if (selectedKey && selectedKey !== key) delete draftAttributes[selectedKey];
  draftAttributes[key] = definition;
  const draftDefaults = { ...defaults, [key]: defaultValue };
  const originalTypes = buildArgTypes(attributes, defaults, projectAttributes);
  const draftTypes = buildArgTypes(draftAttributes, draftDefaults, projectAttributes);
  const argTypes = { ...preview.argTypes };

  if (selectedKey && selectedKey !== key) delete argTypes[selectedKey];
  for (const [name, argType] of Object.entries(originalTypes)) {
    if (!hasOwn(attributes, name) && !hasOwn(draftTypes, name)) delete argTypes[name];
    if (name !== selectedKey && name !== key && hasOwn(attributes, name) && argTypes[name]) {
      const oldCategory = argType.table?.category;
      const nextCategory = draftTypes[name]?.table?.category;
      if (argTypes[name].table?.category === oldCategory && oldCategory !== nextCategory) {
        argTypes[name] = { ...argTypes[name], table: { ...argTypes[name].table, category: nextCategory ?? '' } };
      }
    }
  }
  for (const [name, argType] of Object.entries(draftTypes)) {
    if (name === key || !hasOwn(draftAttributes, name)) {
      argTypes[name] = normalizedArgType(name, argType, preview.argTypes[name]);
    }
  }

  const args = story.args || {};
  const updates = {};
  if (ownerChanged) {
    for (const [name, saved] of Object.entries(preview.args)) {
      updates[name] = saved.present ? saved.value : undefined;
    }
    preview.args = {};
  }
  const remember = (name) => {
    if (!hasOwn(preview.args, name)) {
      const value = hasOwn(updates, name) ? updates[name] : args[name];
      preview.args[name] = {
        present: hasOwn(updates, name) ? value !== undefined : hasOwn(args, name),
        value,
      };
    }
  };
  // Restore values from the previous draft before applying the newly selected default.
  if (preview.lastKey && preview.lastKey !== key && preview.lastKey !== selectedKey && hasOwn(preview.args, preview.lastKey)) {
    const saved = preview.args[preview.lastKey];
    updates[preview.lastKey] = saved.present ? saved.value : undefined;
  }
  const signature = JSON.stringify(defaultValue);
  if ((previewDefault || key !== selectedKey) &&
      (preview.lastKey !== key || preview.lastDefault !== signature || preview.lastOwner !== owner)) {
    remember(key);
    updates[key] = defaultValue;
  }
  for (const [name] of Object.entries(draftTypes)) {
    if (!hasOwn(draftAttributes, name)) {
      const rule = parseArrayConditionMirror(name);
      if (!rule) continue;
      const value = hasOwn(updates, rule.arg) ? updates[rule.arg] : args[rule.arg];
      const included = matchesArrayControlCondition(rule, value);
      if (args[name] !== included) {
        remember(name);
        updates[name] = included;
      }
    }
  }
  preview.lastKey = key;
  preview.lastDefault = signature;
  preview.lastOwner = owner;

  preview.currentArgTypes = applyPriorityOrder(argTypes).argTypes;
  preview.currentAttributes = draftAttributes;
  const result = api.updateStory(storyId, { argTypes: preview.currentArgTypes });
  sendControlsPreview(api, storyId, owner);
  if (Object.keys(updates).length) api.updateStoryArgs(story, updates);
  return result;
}

/** Remove a preview draft and optionally restore its original story values. */
export function clearControlsPreview(api, storyId, owner, { keepChanges = false } = {}) {
  const preview = previews.get(storyId);
  if (!preview || preview.owner !== owner) return;
  previews.delete(storyId);
  if (keepChanges) {
    api.emit(CONTROLS_PREVIEW_EVENT, { storyId, argTypes: null });
    return;
  }

  const result = api.updateStory(storyId, { argTypes: preview.argTypes });
  api.emit(CONTROLS_PREVIEW_EVENT, { storyId, argTypes: null });
  const story = api.getData?.(storyId) || api.getCurrentStoryData();
  if (story?.id === storyId && story.type === 'story') {
    const updates = Object.fromEntries(Object.entries(preview.args).map(([name, saved]) =>
      [name, saved.present ? saved.value : undefined]));
    if (Object.keys(updates).length) api.updateStoryArgs(story, updates);
  }
  return result;
}

/** Publish the active draft's validation metadata to the preview iframe. */
export function sendControlsPreview(api, storyId, owner) {
  const preview = previews.get(storyId);
  if (preview?.owner !== owner || !preview.currentArgTypes) return;
  const argTypes = Object.fromEntries(Object.entries(preview.currentArgTypes)
    .filter(([, argType]) => argType?.validation)
    .map(([key, argType]) => [key, {
      name: argType.name,
      validation: argType.validation,
      table: { disable: argType.table?.disable },
    }]));
  api.emit(CONTROLS_PREVIEW_EVENT, { storyId, argTypes, attributes: preview.currentAttributes });
}

/** Refresh the saved arg types used as the baseline for a draft preview. */
export function refreshControlsPreview(storyId, owner, argTypes) {
  const preview = previews.get(storyId);
  if (preview?.owner === owner && argTypes && typeof argTypes === 'object') {
    preview.argTypes = { ...argTypes };
    return true;
  }
  return false;
}

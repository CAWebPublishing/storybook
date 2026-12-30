import { STORY_ARGS_UPDATED, STORY_CHANGED, STORY_PREPARED } from 'storybook/internal/core-events';
import { buildArgTypes, buildArgs } from '../../utils/buildArgTypes.js';
import { includesMirrorKey } from '../../utils/includesMirror.js';
import { guessDirFromTitle } from '../attribute-builder/formModel.js';
import { ATTRIBUTES_UPDATED_EVENT, ELEMENTS_SAVED_EVENT, NESTED_CONTROLS_EVENT, NESTED_CONTROLS_READY_EVENT } from '../shared/events.js';

/** Keep referenced component Controls available independently of open builder panels. */
export function registerNestedControls(api, channel) {
  const states = new Map();
  let requestId = 0;
  /** Send nested validation metadata to the preview iframe. */
  const sendValidation = (id, generated) => {
    const argTypes = Object.fromEntries(Object.entries(generated).filter(([, value]) => value.validation));
    channel.emit(NESTED_CONTROLS_EVENT, { storyId: id, argTypes });
  };
  /** Refresh the selected local story's instance metadata and defaults. */
  const refresh = async (id) => {
    const request = ++requestId;
    const story = api.getCurrentStoryData();
    if (!story || story.id !== id || story.refId || story.type !== 'story' ||
        !/^(?:Components|Semantics)\//i.test(story.title || '')) return;
    const dir = guessDirFromTitle(story.title);
    try {
      const response = await fetch(`/__caweb/elements?componentDir=${encodeURIComponent(dir)}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (request !== requestId || api.getCurrentStoryData()?.id !== id) return;
      const previous = states.get(id);
      const base = { ...story.argTypes };
      for (const key of previous?.keys || []) delete base[key];
      const metadata = Object.fromEntries(Object.entries(data.nested?.attributes || {})
        .filter(([key]) => key !== 'attrs' && !Object.hasOwn(data.attributes || {}, key)));
      const defaults = data.nested?.defaults || {};
      const legacyKeys = Object.fromEntries(Object.entries(data.nested?.legacyKeys || {})
        .filter(([, key]) => !Object.hasOwn(data.attributes || {}, key)));
      for (const definition of Object.values(metadata)) {
        const condition = definition.if;
        if (!condition || condition.source === 'project' || !Object.hasOwn(condition, 'includes')) continue;
        const current = includesMirrorKey(condition.arg, condition.includes);
        const legacy = `__${legacyKeys[condition.arg] || condition.arg}_includes_${String(condition.includes)}`;
        if (current !== legacy && !Object.hasOwn(data.attributes || {}, legacy)) legacyKeys[current] = legacy;
      }
      const generated = buildArgTypes(metadata, defaults, data.projectAttributes);
      for (const legacy of Object.values(legacyKeys)) delete base[legacy];
      for (const key of Object.keys(generated)) {
        // Storybook infers argTypes from saved args, including these instance keys.
        if (Object.hasOwn(base, key) && !Object.hasOwn(story.args || {}, key)) {
          throw new Error(`Nested Control conflicts with story Control "${key}".`);
        }
      }
      const argTypes = { ...base, ...generated };
      const initial = buildArgs(metadata, { ...defaults, ...(story.args || {}) });
      const updates = Object.fromEntries(Object.keys(generated)
        .filter((key) => !Object.hasOwn(story.args || {}, key) &&
          (Object.hasOwn(story.args || {}, legacyKeys[key]) || Object.hasOwn(initial, key)))
        .map((key) => [key, Object.hasOwn(story.args || {}, legacyKeys[key])
          ? story.args[legacyKeys[key]] : initial[key]]));
      for (const legacy of Object.values(legacyKeys)) {
        if (Object.hasOwn(story.args || {}, legacy)) updates[legacy] = undefined;
      }
      const signature = JSON.stringify({ generated, defaults, legacyKeys });
      if (!previous && !Object.keys(generated).length) return;
      const currentKeysPresent = Object.keys(generated).every((key) => Object.hasOwn(story.argTypes || {}, key));
      if (previous?.signature === signature && currentKeysPresent) {
        sendValidation(id, generated);
        if (Object.keys(updates).length) api.updateStoryArgs(story, updates);
        return;
      }
      states.set(id, { signature, keys: Object.keys(generated), generated, legacyKeys: Object.values(legacyKeys) });
      sendValidation(id, generated);
      await api.updateStory(id, { argTypes });
      const current = api.getCurrentStoryData();
      if (current?.id === id && states.get(id)?.signature === signature && Object.keys(updates).length) {
        api.updateStoryArgs(current, updates);
      }
    } catch (error) {
      if (request === requestId) console.error(`Unable to load nested component Controls for ${dir}:`, error);
    }
  };
  const current = () => {
    const id = api.getCurrentStoryData()?.id;
    if (id) refresh(id);
  };
  channel.on(STORY_PREPARED, (story) => refresh(story.id));
  channel.on(STORY_CHANGED, current);
  channel.on(STORY_ARGS_UPDATED, ({ storyId, args }) => {
    if (states.get(storyId)?.legacyKeys.some((key) => Object.hasOwn(args || {}, key))) refresh(storyId);
  });
  channel.on(ATTRIBUTES_UPDATED_EVENT, current);
  channel.on(ELEMENTS_SAVED_EVENT, current);
  channel.on(NESTED_CONTROLS_READY_EVENT, (event) => {
    const state = states.get(event?.storyId);
    if (state) sendValidation(event.storyId, state.generated);
    else current();
  });
  current();
}

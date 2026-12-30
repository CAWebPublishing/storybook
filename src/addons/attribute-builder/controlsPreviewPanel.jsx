import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addons, types, useParameter, useStorybookApi } from 'storybook/manager-api';
import { STORY_ARGS_UPDATED } from 'storybook/internal/core-events';
import { Bar } from 'storybook/internal/components';
import { styled } from 'storybook/theming/emotion';
import { CONTROLS_PREVIEW_EVENT, FRIENDLY_EDITOR_SAVE_EVENT, FRIENDLY_EDITOR_SAVE_RESULT_EVENT,
  PROJECT_VALUES_PERSISTED_EVENT, PROJECT_VALUES_PERSISTED_RESULT_EVENT } from '../shared/events.js';
import { saveControlsStory, syncPersistedProjectValues } from './controlsPreview.js';
import IconControls from './IconControls.jsx';
import DeleteStory, { canDeleteStory } from './DeleteStory.jsx';

const pendingSaves = new Set();

/** Route friendly preview saves through the native Controls callback. */
function FriendlySaveBridge({ api, saveStory, children }) {
  useEffect(() => {
    const channel = addons.getChannel();
    /** Save only a matching local friendly story whose args have synchronized. */
    const save = async (payload) => {
      const story = api.getCurrentStoryData();
      if (payload?.storyId !== story?.id || typeof payload.requestId !== 'string' || pendingSaves.has(payload.requestId)) return;
      pendingSaves.add(payload.requestId);
      try {
        if (story.refId || !story.parameters?.caweb?.friendlyEditor) throw new Error('Saving requires the current local friendly editor story.');
        const values = payload.values || payload.args;
        // Decorators may add preview-only args; compare the fields the editor owns.
        if (!values || typeof values !== 'object' || Array.isArray(values) ||
          Object.entries(values).some(([key, value]) => value !== undefined &&
            JSON.stringify(value) !== JSON.stringify(story.args[key]))) {
          throw new Error('Controls are still synchronizing. Retry saving.');
        }
        let args;
        await saveControlsStory(api, saveStory, (saved) => { args = saved; });
        channel.emit(FRIENDLY_EDITOR_SAVE_RESULT_EVENT, { storyId: story.id, requestId: payload.requestId, ok: true, args });
      } catch (error) {
        channel.emit(FRIENDLY_EDITOR_SAVE_RESULT_EVENT, { storyId: story.id, requestId: payload.requestId, ok: false, error: error.message });
      } finally {
        // Retain the claim through synchronous dispatch to other mounted panels.
        queueMicrotask(() => pendingSaves.delete(payload.requestId));
      }
    };
    /** Rebase only the current story after a domain-specific form save. */
    const persisted = async (payload) => {
      if (payload?.storyId !== api.getCurrentStoryData()?.id || typeof payload.requestId !== 'string' ||
          pendingSaves.has(payload.requestId)) return;
      pendingSaves.add(payload.requestId);
      try {
        await syncPersistedProjectValues(api, payload);
        channel.emit(PROJECT_VALUES_PERSISTED_RESULT_EVENT, { storyId: payload.storyId, requestId: payload.requestId, ok: true });
      } catch (error) {
        channel.emit(PROJECT_VALUES_PERSISTED_RESULT_EVENT, { storyId: payload.storyId, requestId: payload.requestId,
          ok: false, error: error.message });
      } finally {
        queueMicrotask(() => pendingSaves.delete(payload.requestId));
      }
    };
    channel.on(FRIENDLY_EDITOR_SAVE_EVENT, save);
    channel.on(PROJECT_VALUES_PERSISTED_EVENT, persisted);
    return () => {
      channel.off(FRIENDLY_EDITOR_SAVE_EVENT, save);
      channel.off(PROJECT_VALUES_PERSISTED_EVENT, persisted);
    };
  }, [api, saveStory]);
  return children;
}

const DeleteBar = styled(Bar)(({ theme }) => ({
  position: 'sticky',
  bottom: 0,
  zIndex: 1,
  borderTop: `1px solid ${theme.appBorderColor}`,
  background: theme.background.bar,
}));

/** Place deletion alongside native actions, or at the bottom when they are hidden. */
function NativeControlsWithDelete({ controls, api }) {
  const container = useRef(null);
  const [actions, setActions] = useState(null);
  const [busy, setBusy] = useState(false);
  const options = useParameter('controls', {});
  const story = api.getCurrentStoryData();
  useEffect(() => {
    const root = container.current;
    if (!root) return undefined;
    /** Track Storybook's conditional native actions without replacing its controls. */
    const sync = () => {
      const reset = root.querySelector('#save-from-controls [aria-label="Reset changes"]');
      setActions(reset?.parentElement || null);
      setBusy(Boolean(root.querySelector('#save-from-controls [aria-label="Saving changes to story"]')));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
    return () => observer.disconnect();
  }, [story?.id]);
  const deletion = canDeleteStory(story, options) && <DeleteStory api={api} disabled={busy} />;
  return <div ref={container}>
    {controls}
    {deletion && (actions ? createPortal(deletion, actions) :
      <DeleteBar>{deletion}</DeleteBar>)}
  </div>;
}

/** Wrap Storybook's Controls panel to persist pending builder preview values on save. */
export function ControlsPreviewPanel({ active, renderPanel }) {
  const api = useStorybookApi();
  const storyId = api.getCurrentStoryData()?.id;
  const [, setVersion] = useState(0);

  // Re-read args after array/object edits and builder metadata changes.
  useEffect(() => {
    const channel = addons.getChannel();
    const refresh = (payload) => {
      if (payload?.storyId === storyId) setVersion((version) => version + 1);
    };
    channel.on(CONTROLS_PREVIEW_EVENT, refresh);
    channel.on(STORY_ARGS_UPDATED, refresh);
    return () => {
      channel.off(CONTROLS_PREVIEW_EVENT, refresh);
      channel.off(STORY_ARGS_UPDATED, refresh);
    };
  }, [storyId]);

  const panel = renderPanel({ active });
  if (!React.isValidElement(panel)) return panel;
  const controls = panel.props.children;
  if (!React.isValidElement(controls) || typeof controls.props.saveStory !== 'function') return panel;
  const story = api.getCurrentStoryData();
  const hasIcons = Object.values(story?.argTypes || {}).some((row) =>
    (typeof row.control === 'string' ? row.control : row.control?.type) === 'icon');
  const wrapped = hasIcons ? React.cloneElement(panel, { hasScrollbar: false, hasHorizontalScrollbar: false }, React.createElement(IconControls, {
    saveStory: () => saveControlsStory(api, controls.props.saveStory),
    createStory: controls.props.createStory,
  })) : React.cloneElement(panel, undefined, <NativeControlsWithDelete api={api} controls={React.cloneElement(controls, {
    saveStory: () => saveControlsStory(api, controls.props.saveStory),
  })} />);
  return <FriendlySaveBridge api={api} saveStory={controls.props.saveStory}>{wrapped}</FriendlySaveBridge>;
}

/** Replace the Controls panel renderer with the preview-aware wrapper. */
export function registerControlsPreviewPanel() {
  const controls = Object.entries(addons.getElements(types.PANEL))
    .find(([, entry]) => entry.paramKey === 'controls');
  if (!controls) {
    console.error('Unable to register Icon Picker Controls: the native Controls panel is unavailable.');
    return;
  }
  const [id, entry] = controls;
  if (typeof entry.render !== 'function') {
    console.error('Unable to subscribe Controls to Attribute Builder previews: panel render is unavailable.');
    return;
  }
  addons.add(id, {
    ...entry,
    render: ({ active }) => <ControlsPreviewPanel active={active} renderPanel={entry.render} />,
  });
}

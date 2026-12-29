import React, { useEffect, useState } from 'react';
import { addons, types, useStorybookApi } from 'storybook/manager-api';
import { CONTROLS_PREVIEW_EVENT } from '../shared/events.js';
import { saveControlsStory } from './controlsPreview.js';
import IconControls from './IconControls.jsx';

/** Wrap Storybook's Controls panel to persist pending builder preview values on save. */
export function ControlsPreviewPanel({ active, renderPanel }) {
  const api = useStorybookApi();
  const storyId = api.getCurrentStoryData()?.id;
  const [, setVersion] = useState(0);

  // Storybook can mutate its index without notifying manager consumers.
  useEffect(() => {
    const channel = addons.getChannel();
    const refresh = (payload) => {
      if (payload?.storyId === storyId) setVersion((version) => version + 1);
    };
    channel.on(CONTROLS_PREVIEW_EVENT, refresh);
    return () => channel.off(CONTROLS_PREVIEW_EVENT, refresh);
  }, [storyId]);

  const panel = renderPanel({ active });
  if (!React.isValidElement(panel)) return panel;
  const controls = panel.props.children;
  if (!React.isValidElement(controls) || typeof controls.props.saveStory !== 'function') return panel;
  const story = api.getCurrentStoryData();
  const hasIcons = Object.values(story?.argTypes || {}).some((row) =>
    (typeof row.control === 'string' ? row.control : row.control?.type) === 'icon');
  if (hasIcons) return React.cloneElement(panel, { hasScrollbar: false, hasHorizontalScrollbar: false }, React.createElement(IconControls, {
    saveStory: () => saveControlsStory(api, controls.props.saveStory),
    createStory: controls.props.createStory,
  }));
  return React.cloneElement(panel, undefined, React.cloneElement(controls, {
    saveStory: () => saveControlsStory(api, controls.props.saveStory),
  }));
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

import React, { useEffect, useState } from 'react';
import { STORY_ARGS_UPDATED, STORY_PREPARED } from 'storybook/internal/core-events';
import { addons, useArgs, useStorybookApi } from 'storybook/manager-api';
import { previewableElements, previewHtml, previewJsx } from '../element-builder/treeModel.js';
import {
  ATTRIBUTES_UPDATED_EVENT, ELEMENTS_SAVED_EVENT,
} from '../shared/events.js';
import { fieldsetStyle, legendStyle, previewTabsStyle, previewTabButtonStyle, previewPreStyle } from '../shared/styles.js';

/** Show saved element output with the current story's Controls values. */
export function ElementOutputPreview({ storyId, componentDir }) {
  const api = useStorybookApi();
  const [managerArgs] = useArgs();
  const [observedArgs, setObservedArgs] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('html');
  const args = observedArgs?.storyId === storyId ? observedArgs.args : managerArgs || {};

  useEffect(() => {
    if (!storyId || !componentDir) return undefined;
    const channel = addons.getChannel();
    let active = true;
    let sequence = 0;
    setError('');
    const load = async () => {
      const current = ++sequence;
      try {
        const query = `?componentDir=${encodeURIComponent(componentDir)}`;
        const response = await fetch(`/__caweb/elements${query}`, { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
        if (!active || current !== sequence) return;
        setSaved({ storyId, componentDir, elements: data.elements, attributes: data.attributes || {} });
        setError('');
      } catch (err) {
        if (active && current === sequence) {
          setSaved(null);
          setError(err.message);
        }
      }
    };
    const onSavedChange = (payload) => {
      if (payload?.componentDir?.trim() === componentDir) load();
    };
    const onArgs = (payload) => {
      if (payload?.storyId === storyId) setObservedArgs({ storyId, args: payload.args || {} });
    };
    const onPrepared = (payload) => {
      if (payload?.id === storyId) setObservedArgs({ storyId, args: payload.args || {} });
    };
    channel.on(ELEMENTS_SAVED_EVENT, onSavedChange);
    channel.on(ATTRIBUTES_UPDATED_EVENT, onSavedChange);
    channel.on(STORY_ARGS_UPDATED, onArgs);
    channel.on(STORY_PREPARED, onPrepared);
    const story = api.getCurrentStoryData();
    if (story?.id === storyId && story.type === 'story' && story.args) {
      setObservedArgs({ storyId, args: story.args });
    }
    load();
    return () => {
      active = false;
      channel.off(ELEMENTS_SAVED_EVENT, onSavedChange);
      channel.off(ATTRIBUTES_UPDATED_EVENT, onSavedChange);
      channel.off(STORY_ARGS_UPDATED, onArgs);
      channel.off(STORY_PREPARED, onPrepared);
    };
  }, [api, storyId, componentDir]);

  const current = saved?.storyId === storyId && saved.componentDir === componentDir ? saved : null;
  const slug = componentDir.split('/').filter(Boolean).pop() || 'component';
  const nodes = current ? previewableElements(current.elements, current.attributes, args) : [];

  return (
    <fieldset style={{ ...fieldsetStyle, gridColumn: '1 / -1' }}>
      <legend style={legendStyle}>Element Generated Output Preview</legend>
      <div style={previewTabsStyle}>
        <button type="button" onClick={() => setMode('html')} style={previewTabButtonStyle(mode === 'html')}>{slug}.html</button>
        <button type="button" onClick={() => setMode('jsx')} style={previewTabButtonStyle(mode === 'jsx')}>{slug}.jsx</button>
      </div>
      {error && <small role="alert">Element preview error: {error}</small>}
      {current && <pre style={previewPreStyle}>{mode === 'jsx'
        ? previewJsx(slug, nodes, current.attributes, args)
        : previewHtml(nodes, args, 0, current.attributes)}</pre>}
      {!current && !error && <small>Loading element output...</small>}
    </fieldset>
  );
}

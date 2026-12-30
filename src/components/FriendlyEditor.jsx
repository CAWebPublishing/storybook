import React, { useCallback, useEffect, useRef, useState } from 'react';
import { addons, useArgs, useStoryContext } from 'storybook/preview-api';
import { attributeTargetKey, normalizeAttributeTarget, validateProjectValues } from '../utils/attributeTarget.js';
import { ATTRIBUTES_UPDATED_EVENT, CONTROLS_PREVIEW_EVENT, CONTROLS_PREVIEW_READY_EVENT,
  FRIENDLY_EDITOR_SAVE_EVENT, FRIENDLY_EDITOR_SAVE_RESULT_EVENT } from '../addons/shared/events.js';
import FriendlyFields from './FriendlyFields.jsx';

/** Edit targeted story values with live metadata and the existing Controls save path. */
export function FriendlyEditor({ args, onChange, context, attributes: imported, defaults, project, icons }) {
  const target = normalizeAttributeTarget(context.parameters?.caweb?.attributeTarget);
  const targetKey = attributeTargetKey(target);
  const [metadata, setMetadata] = useState(imported);
  const [preview, setPreview] = useState(null);
  const [saved, setSaved] = useState(context.initialArgs || defaults);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(null);
  const attributes = preview || metadata;
  const values = Object.fromEntries(Object.keys(attributes).filter((key) => key !== 'attrs').map((key) => [key, args[key]]));
  const signature = JSON.stringify(values);
  const baseline = Object.fromEntries(Object.keys(values).map((key) => [key, saved?.[key]]));
  const validation = validateProjectValues(values, attributes);
  const changed = signature !== JSON.stringify(baseline);
  const fieldError = Object.values(errors).find(Boolean);
  useEffect(() => { setMetadata(imported); }, [imported]);
  useEffect(() => { setSaved(context.initialArgs || defaults); }, [context.initialArgs, defaults]);
  useEffect(() => { setError(''); setMessage(''); }, [signature, attributes]);
  useEffect(() => {
    const channel = addons.getChannel();
    setPreview(null);
    setBusy(false);
    /** Apply only the current story's full draft definitions. */
    const receivePreview = (payload) => {
      if (payload?.storyId !== context.id) return;
      if (payload.argTypes === null) setPreview(null);
      else if (payload.attributes && typeof payload.attributes === 'object' && !Array.isArray(payload.attributes)) {
        setPreview(payload.attributes);
      }
    };
    /** Rebase persisted definitions from the same explicit target. */
    const receiveMetadata = (payload) => {
      if (payload?.target?.scope !== target.scope ||
        (target.scope === 'project' ? payload.target.namespace !== target.namespace : payload.target.componentDir !== target.componentDir)) return;
      if (payload.attributes && typeof payload.attributes === 'object' && !Array.isArray(payload.attributes)) {
        setMetadata(payload.attributes);
      }
    };
    /** Acknowledge only this editor's pending save, preserving newer input. */
    const receiveSave = (payload) => {
      if (payload?.storyId !== context.id || payload.requestId !== pending.current?.id) return;
      clearTimeout(pending.current.timer);
      pending.current = null;
      setBusy(false);
      if (payload.ok === true && payload.args && typeof payload.args === 'object' && !Array.isArray(payload.args)) {
        setSaved(payload.args);
        setMessage('Settings saved.');
      } else setError(payload.error || 'Controls did not confirm the saved values.');
    };
    channel.on(CONTROLS_PREVIEW_EVENT, receivePreview);
    channel.on(ATTRIBUTES_UPDATED_EVENT, receiveMetadata);
    channel.on(FRIENDLY_EDITOR_SAVE_RESULT_EVENT, receiveSave);
    channel.emit(CONTROLS_PREVIEW_READY_EVENT, { storyId: context.id });
    return () => {
      channel.off(CONTROLS_PREVIEW_EVENT, receivePreview);
      channel.off(ATTRIBUTES_UPDATED_EVENT, receiveMetadata);
      channel.off(FRIENDLY_EDITOR_SAVE_RESULT_EVENT, receiveSave);
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
    };
  }, [context.id, targetKey]);
  /** Track incomplete JSON without replacing the last valid value. */
  const reportError = useCallback((key, value) => setErrors((current) => {
    if (current[key] === value || !value && !Object.hasOwn(current, key)) return current;
    const next = { ...current };
    if (value) next[key] = value;
    else delete next[key];
    return next;
  }), []);
  /** Ask the manager to save through the same handler as native Controls. */
  const save = (event) => {
    event.preventDefault();
    if (busy || preview || validation || fieldError || !changed) return;
    const id = crypto.randomUUID();
    setBusy(true);
    setError('');
    setMessage('');
    const timer = setTimeout(() => {
      pending.current = null;
      setBusy(false);
      setError('Controls did not respond. Use the development server with the updated CAWeb Storybook package.');
    }, 30000);
    pending.current = { id, timer };
    addons.getChannel().emit(FRIENDLY_EDITOR_SAVE_EVENT, { storyId: context.id, requestId: id, args, values });
  };
  return <div className="py-4">
    <h1>{context.title?.split('/').at(-1) || 'Settings'}</h1>
    <p>Edit values here or in Controls; both stay synchronized. Attribute Builder manages the fields.</p>
    <form onSubmit={save} noValidate aria-busy={busy}>
      <fieldset disabled={busy}>
        <legend className="visually-hidden">Settings</legend>
        <FriendlyFields values={args} attributes={attributes} project={project} icons={icons}
          onChange={onChange} onError={reportError} />
      </fieldset>
      {preview && <p role="status">Save or cancel the field definitions in Attribute Builder before saving values.</p>}
      <button className="btn btn-primary mt-3" type="submit"
        disabled={busy || !!preview || !!validation || !!fieldError || !changed}>Save</button>
    </form>
    {(error || validation || fieldError) && <p className="text-danger mt-2" role="alert">{error || validation || fieldError}</p>}
    {message && <p role="status">{message}</p>}
  </div>;
}

/** Create a CSF render function so Storybook hooks stay in the story hook context. */
export function createFriendlyEditor(options) {
  /** Share the current story's args with the friendly form and native Controls. */
  return function FriendlyEditorStory() {
    const [args, updateArgs] = useArgs();
    const context = useStoryContext();
    return <FriendlyEditor {...options} args={args} onChange={updateArgs} context={context} />;
  };
}

// .storybook/addons/attribute-builder/index.jsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { STORY_ARGS_UPDATED, STORY_PREPARED } from 'storybook/internal/core-events';
import { addons, types, useArgs, useStorybookApi } from 'storybook/manager-api';
import builderConfig from './builder.json';
import BuilderTarget from '../shared/BuilderTarget.jsx';
import AttributeFieldsEditor from './AttributeFieldsEditor.jsx';
import { attributeTargetKey } from '../../utils/attributeTarget.js';
import { ATTRIBUTES_LOADED_EVENT, ATTRIBUTES_UPDATED_EVENT, CONTROLS_PREVIEW_READY_EVENT, ELEMENTS_SAVED_EVENT } from '../shared/events.js';
import { encodeNestedKey, nestedPrefix } from '../../utils/nestedComponents.js';
import { validateAttributeRequirements } from '../../utils/attributeRequirements.js';
import { evaluateClassnames } from '../../utils/classnameRules.js';
import { interpolateWithArgs, resolveStyleObject } from '../../utils/interpolation.js';
import { findProjectValue, projectValueEntries } from '../../utils/projectValues.js';
import {
  ROOT_ATTRS_KEY,
  getOrderedAttributeKeys,
  guessDirFromTitle,
  createNewAttributeForm,
  rootAttrsToForm,
  formToRootAttrs,
  attributeToForm,
  formToPayload,
  extractControlType,
  resolveDiviTypeForControl,
} from './formModel.js';
import { clearControlsPreview, refreshControlsPreview, sendControlsPreview, updateControlsPreview } from './controlsPreview.js';
import {
  CoreControlSection,
  OptionsAndConditionSection,
  ValidationSection,
  DiviMappingSection,
  HtmlAttrsSection,
} from './sections.jsx';
import {
  formStyle,
  inputStyle,
  fieldsetStyle,
  legendStyle,
  previewTabsStyle,
  previewTabButtonStyle,
  previewPreStyle,
} from './styles.js';

const ADDON_ID = 'caweb/attribute-builder';

/** Capture the selected local index entry before a story file changes. */
function captureStorySelection(api, story) {
  if (!story?.id || story.refId) return null;
  const entry = api.getIndex()?.entries?.[story.id];
  return entry ? { entry, route: new URLSearchParams(window.location.search).get('path') } : null;
}

/** Follow a rewritten story after Storybook indexes its new title. */
async function followStoryTitleUpdate(api, selection, updates) {
  if (!selection || !Array.isArray(updates)) return '';
  const { entry, route } = selection;
  const importPath = entry.importPath?.replaceAll('\\', '/').replace(/^\.\//, '');
  const update = updates.find(({ file, oldTitle }) =>
    oldTitle === entry.title && (importPath === file || importPath?.endsWith(`/${file}`)));
  if (!update) return '';
  const isSameRoute = () => new URLSearchParams(window.location.search).get('path') === route;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && isSameRoute()) {
    await api.fetchIndex();
    if (!isSameRoute()) return '';
    const matches = Object.values(api.getIndex()?.entries || {}).filter((candidate) =>
      candidate.importPath === entry.importPath && candidate.title === update.newTitle &&
      candidate.type === entry.type &&
      (entry.exportName ? candidate.exportName === entry.exportName : candidate.name === entry.name));
    if (matches.length === 1) {
      if (matches[0].id !== entry.id) api.selectStory(matches[0].id);
      return '';
    }
    if (matches.length > 1) return 'Saved, but the updated story could not be identified uniquely.';
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return isSameRoute() ? 'Saved, but Storybook did not index the updated story. Select it from the sidebar.' : '';
}
const PANEL_ID = `${ADDON_ID}/panel`;
const deletedAttributesByDir = new Map();
export { ATTRIBUTES_LOADED_EVENT, ATTRIBUTES_UPDATED_EVENT } from '../shared/events.js';

/** Resolve HTML attribute templates and class rules without changing saved metadata. */
function resolvePreviewAttrs(attrs, values, attributeKey = null, project = {}) {
  if (!attrs) return {};
  const resolved = { ...attrs };
  if (attrs.classnames !== undefined) {
    resolved.classnames = evaluateClassnames(attrs.classnames, values, attributeKey, { project }).join(' ');
  }
  if (attrs.id !== undefined) {
    resolved.id = interpolateWithArgs(attrs.id, values, project);
  }
  if (attrs.style !== undefined) {
    resolved.style = resolveStyleObject(attrs.style, values, project);
  }
  return resolved;
}

/** Count editable attribute definitions, excluding the special root attrs entry. */
function countAttributes(attributes = {}) {
  if (!attributes || typeof attributes !== 'object' || Array.isArray(attributes)) {
    return 0;
  }
  return Object.keys(attributes).filter((k) => k !== 'attrs').length;
}

/** Notify other builder panels that attribute metadata has changed. */
function emitAttributesUpdated(dir, attributes, defaults, order, source, target) {
  addons.getChannel().emit(ATTRIBUTES_UPDATED_EVENT, {
    componentDir: dir.trim(),
    attributes: attributes || {},
    defaults,
    order,
    source,
    target,
  });
}

/** Subscribe to updates for one component directory and return the unsubscribe callback. */
function observeAttributeUpdates(channel, componentDir, onUpdate) {
  const handleUpdate = (payload) => {
    if (typeof payload?.componentDir !== 'string' || payload.componentDir.trim() !== componentDir.trim()) return;
    if (!payload.attributes || typeof payload.attributes !== 'object' || Array.isArray(payload.attributes)) return;
    onUpdate(payload.attributes, payload.defaults, payload.order, payload.source);
  };
  channel.on(ATTRIBUTES_UPDATED_EVENT, handleUpdate);
  return () => channel.off(ATTRIBUTES_UPDATED_EVENT, handleUpdate);
}

/** Render the panel title with the current attribute count. */
function AttributeBuilderTitle() {
  const api = useStorybookApi();
  const story = api.getCurrentStoryData();
  const target = story?.parameters?.caweb?.attributeTarget;
  const [count, setCount] = useState(null);
  const baseTitle = builderConfig.panel?.title || 'Attribute Builder';

  useEffect(() => {
    setCount(null);
    const channel = addons.getChannel();
    const handleSync = (payload) => {
      if (target?.scope === 'project'
        ? payload?.target?.scope !== 'project' || payload.target.namespace !== target.namespace
        : payload?.target?.scope === 'project') return;
      if (payload && payload.attributes) {
        setCount(countAttributes(payload.attributes));
      }
    };

    channel.on(ATTRIBUTES_LOADED_EVENT, handleSync);
    channel.on(ATTRIBUTES_UPDATED_EVENT, handleSync);
    return () => {
      channel.off(ATTRIBUTES_LOADED_EVENT, handleSync);
      channel.off(ATTRIBUTES_UPDATED_EVENT, handleSync);
    };
  }, [story?.id, target?.scope, target?.namespace, target?.componentDir]);

  if (count === null) {
    return baseTitle;
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span>{baseTitle}</span>
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          lineHeight: 1,
          padding: '2px 6px',
          borderRadius: 999,
          background: 'rgba(115, 130, 140, 0.16)',
        }}
      >
        {count}
      </span>
    </span>
  );
}

/** Render the attribute editor and coordinate its persisted and preview state. */
function AttributeBuilderPanel({ attributeTarget }) {
  const api = useStorybookApi();
  const diviEnabled = attributeTarget?.scope !== 'project' && globalThis.__CAWEB_STORYBOOK_OPTIONS__?.divi === true;
  const [managerArgs] = useArgs();
  const story = api.getCurrentStoryData();
  const storyId = story?.id || '';
  const [observedArgs, setObservedArgs] = useState(null);
  const storyArgs = observedArgs?.storyId === storyId ? observedArgs.args : managerArgs || {};
  const storyTitle = story?.title || '';
  const projectTarget = attributeTarget?.scope === 'project';
  const namespace = attributeTarget?.namespace;
  const targetDir = attributeTarget ? attributeTargetKey(attributeTarget) : guessDirFromTitle(storyTitle);
  const currentTarget = useRef('');
  currentTarget.current = `${storyId}:${targetDir}`;
  /** Route all metadata requests through the story's explicit scope. */
  const requestAttributes = useCallback(async (url, options = {}) => {
    if (!attributeTarget) return fetch(url, options);
    const identity = `${storyId}:${targetDir}`;
    const requestUrl = new URL(url, window.location.origin);
    const body = options.body === undefined ? null : JSON.parse(options.body);
    const target = projectTarget ? { scope: 'project', namespace }
      : { scope: 'component', componentDir: body?.componentDir || requestUrl.searchParams.get('componentDir') };
    if (!body) requestUrl.searchParams.set('target', JSON.stringify(target));
    const response = await fetch(body ? url : `${requestUrl.pathname}${requestUrl.search}`,
      body ? { ...options, body: JSON.stringify({ ...body, target }) } : options);
    if (currentTarget.current !== identity) throw new Error('The builder target changed during the request. Reload the current target.');
    return response;
  }, [!!attributeTarget, projectTarget, namespace, storyId, targetDir]);
  const defaultCategory =
    storyTitle.split('/').pop()?.trim() ||
    builderConfig.panel?.defaultCategory ||
    'General';
  const docsUrl = builderConfig.panel?.docsUrl?.trim() || '';
  const docsLabel = builderConfig.panel?.docsLabel?.trim() || 'More info';

  const [componentDir, setComponentDir] = useState(targetDir);
  const [existingAttrs, setExistingAttrs] = useState({});
  const [projectAttributes, setProjectAttributes] = useState({});
  const [attributeOrder, setAttributeOrder] = useState([]);
  const [existingDefaults, setExistingDefaults] = useState({});
  const [usedBy, setUsedBy] = useState([]);
  const [nestedReferences, setNestedReferences] = useState([]);
  const [loadedDir, setLoadedDir] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [form, setForm] = useState(() => createNewAttributeForm(defaultCategory));
  const [automaticPriority, setAutomaticPriority] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [draftStoryId, setDraftStoryId] = useState('');
  const [previewDefault, setPreviewDefault] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [fieldsError, setFieldsError] = useState('');
  const [previewVersion, setPreviewVersion] = useState(0);
  const previewOwner = useRef({});
  const instanceId = useRef(`${Date.now()}-${Math.random()}`);
  const loadRequest = useRef(0);
  const [previewTab, setPreviewTab] = useState('attributes');
  const [status, setStatus] = useState('');
  const [deletions, setDeletions] = useState([]);
  const [restoring, setRestoring] = useState(false);
  const selection = useRef({});
  selection.current = { selectedKey, isDirty, defaultCategory };

  const reconcileSelection = useCallback((attributes, defaults) => {
    const { selectedKey: key, isDirty: dirty, defaultCategory: category } = selection.current;
    if (key && key !== ROOT_ATTRS_KEY && !Object.hasOwn(attributes, key)) {
      setSelectedKey('');
      if (dirty) return `"${key}" was removed; your unsaved edits are available as a new attribute.`;
      setAutomaticPriority(true);
      setForm(createNewAttributeForm(category, attributes));
      return `"${key}" was removed.`;
    }
    if (key && !dirty) {
      setForm(key === ROOT_ATTRS_KEY
        ? rootAttrsToForm(attributes.attrs, category)
        : attributeToForm(key, attributes[key], defaults?.[key]));
    }
    return '';
  }, []);

  useEffect(() => {
    setDeletions(deletedAttributesByDir.get(componentDir.trim()) || []);
  }, [componentDir]);

  useEffect(() => observeAttributeUpdates(addons.getChannel(), componentDir, (attributes, defaults, order, source) => {
    if (source === instanceId.current) return;
    loadRequest.current += 1;
    setExistingAttrs(attributes);
    setAttributeOrder(Array.isArray(order) ? order : []);
    if (defaults && typeof defaults === 'object' && !Array.isArray(defaults)) {
      setExistingDefaults(defaults);
    }
    setLoadedDir(componentDir.trim());
    const message = reconcileSelection(attributes, defaults);
    if (message) setStatus(message);
    else if (!selection.current.selectedKey) setStatus(`Attributes synchronized for ${componentDir.trim()}.`);
    setDeletions(deletedAttributesByDir.get(componentDir.trim()) || []);
  }), [componentDir, reconcileSelection]);

  useEffect(() => {
    if (selectedKey || !automaticPriority) return;
    setForm((prev) => {
      const { priority } = createNewAttributeForm(defaultCategory, existingAttrs);
      return priority === prev.priority ? prev : { ...prev, priority };
    });
  }, [selectedKey, automaticPriority, existingAttrs, defaultCategory]);

  const update = useCallback((field, value) => {
    if (field === 'priority') setAutomaticPriority(false);
    if (field === 'defaultValueText' || field === 'type' || field === 'control') setPreviewDefault(true);
    setDraftStoryId(storyId);
    setIsDirty(true);
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'control') {
        const mappedDiviType = resolveDiviTypeForControl(value);
        if (diviEnabled && mappedDiviType !== null) {
          next.diviType = mappedDiviType;
        }
        if (extractControlType(value) === 'boolean') {
          next.defaultValueText =
            String(prev.defaultValueText).trim().toLowerCase() === 'true'
              ? 'true'
              : 'false';
        }
      }
      return next;
    });
  }, [storyId, diviEnabled]);

  const loadDirectory = useCallback(async (dir) => {
    const cleanDir = dir.trim();
    if (!cleanDir) {
      setStatus('Enter a directory under src/components or src/semantics.');
      return;
    }

    const request = ++loadRequest.current;
    setLoadedDir('');
    setStatus(`Loading ${cleanDir}...`);
    try {
      const res = await requestAttributes(
        `/__caweb/attributes?componentDir=${encodeURIComponent(cleanDir)}`,
        { cache: 'no-store' }
      );
      if (request !== loadRequest.current) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setStatus(
          'Dev endpoint /__caweb/attributes did not return JSON. Restart Storybook so .storybook/middleware.js loads.'
        );
        return;
      }

      const data = await res.json();
      if (request !== loadRequest.current) return;
      if (!res.ok) {
        setStatus(`Error loading: ${data.error}`);
        return;
      }

      const loadedAttrs = data.attributes || {};
      const count = countAttributes(loadedAttrs);
      setExistingAttrs(loadedAttrs);
      setProjectAttributes(data.projectAttributes || {});
      setAttributeOrder(Array.isArray(data.order) ? data.order : []);
      setExistingDefaults(data.defaults || {});
      setUsedBy(Array.isArray(data.usedBy) ? data.usedBy : []);
      setLoadedDir(cleanDir);
      const selectionMessage = reconcileSelection(loadedAttrs, data.defaults);
      addons.getChannel().emit(ATTRIBUTES_LOADED_EVENT, {
        componentDir: cleanDir,
        attributes: loadedAttrs,
        target: attributeTarget,
      });
      emitAttributesUpdated(cleanDir, loadedAttrs, data.defaults || {}, data.order, instanceId.current, attributeTarget);
      setStatus(
        selectionMessage || `Loaded ${count} attribute(s) from ${cleanDir}. Pick one in the dropdown to edit.`
      );
    } catch (err) {
      if (request === loadRequest.current) setStatus(`Error loading: ${err.message}`);
    }
  }, [reconcileSelection, requestAttributes, targetDir]);

  useEffect(() => {
    if (projectTarget || !loadedDir || globalThis.__CAWEB_STORYBOOK_OPTIONS__?.builders?.elements === false) {
      setNestedReferences([]);
      return undefined;
    }
    let active = true;
    /** Reload instance metadata after element or shared attribute edits. */
    const refresh = async () => {
      try {
        const response = await fetch(`/__caweb/elements?componentDir=${encodeURIComponent(loadedDir)}`, { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (active) setNestedReferences(data.nested?.references || []);
      } catch (error) {
        if (active) setStatus(`Error loading nested attributes: ${error.message}`);
      }
    };
    const channel = addons.getChannel();
    channel.on(ELEMENTS_SAVED_EVENT, refresh);
    channel.on(ATTRIBUTES_UPDATED_EVENT, refresh);
    refresh();
    return () => {
      active = false;
      channel.off(ELEMENTS_SAVED_EVENT, refresh);
      channel.off(ATTRIBUTES_UPDATED_EVENT, refresh);
    };
  }, [loadedDir, projectTarget]);

  useEffect(() => {
    if (!storyTitle) return;
    const guessed = targetDir;
    const nextCategory =
      storyTitle.split('/').pop()?.trim() ||
      builderConfig.panel?.defaultCategory ||
      'General';
    setComponentDir(guessed);
    setSelectedKey('');
    setAutomaticPriority(true);
    setIsDirty(false);
    setDraftStoryId('');
    setPreviewDefault(false);
    setForm(createNewAttributeForm(nextCategory));
    loadDirectory(guessed);
  }, [storyId, storyTitle, targetDir, loadDirectory]);

  useEffect(() => {
    if (!storyId) return undefined;
    const channel = addons.getChannel();
    const owner = previewOwner.current;
    const handlePrepared = (prepared) => {
      if (prepared.id !== storyId) return;
      setObservedArgs({ storyId, args: prepared.args || {} });
      if (refreshControlsPreview(storyId, owner, prepared.argTypes)) {
        setPreviewVersion((version) => version + 1);
      }
    };
    const handlePreviewReady = (payload) => {
      if (payload?.storyId === storyId) sendControlsPreview(api, storyId, owner);
    };
    const handleArgsUpdated = (payload) => {
      if (payload.storyId === storyId) setObservedArgs({ storyId, args: payload.args });
    };
    channel.on(STORY_PREPARED, handlePrepared);
    channel.on(STORY_ARGS_UPDATED, handleArgsUpdated);
    channel.on(CONTROLS_PREVIEW_READY_EVENT, handlePreviewReady);
    return () => {
      channel.off(STORY_PREPARED, handlePrepared);
      channel.off(STORY_ARGS_UPDATED, handleArgsUpdated);
      channel.off(CONTROLS_PREVIEW_READY_EVENT, handlePreviewReady);
      try {
        Promise.resolve(clearControlsPreview(api, storyId, owner)).catch((error) => {
          console.error('Unable to restore Controls preview:', error);
        });
      } catch (error) {
        console.error('Unable to restore Controls preview:', error);
      }
    };
  }, [api, storyId]);

  useEffect(() => {
    if (!storyId) return;
    const owner = previewOwner.current;
    try {
      if (!isDirty || draftStoryId !== storyId || selectedKey === ROOT_ATTRS_KEY ||
          componentDir.trim() !== targetDir || loadedDir !== componentDir.trim()) {
        Promise.resolve(clearControlsPreview(api, storyId, owner)).catch((error) => {
          setPreviewError(error.message);
        });
        setPreviewError(isDirty && draftStoryId === storyId && selectedKey !== ROOT_ATTRS_KEY
          ? 'Load the current story directory to preview Controls.' : '');
        return;
      }
      const payload = formToPayload(form);
      Promise.resolve(updateControlsPreview({
        api, storyId, owner, attributes: existingAttrs, defaults: existingDefaults,
        selectedKey, payload, previewDefault, projectAttributes,
      })).catch((error) => setPreviewError(error.message));
      setPreviewError('');
    } catch (error) {
      setPreviewError(error.message);
    }
  }, [api, storyId, storyTitle, componentDir, loadedDir, existingAttrs, existingDefaults,
    selectedKey, form, isDirty, draftStoryId, previewDefault, previewVersion, projectAttributes, targetDir]);

  function resetForm(attrsSource = existingAttrs, categoryOverride = defaultCategory) {
    setSelectedKey('');
    setAutomaticPriority(true);
    setIsDirty(false);
    setPreviewDefault(false);
    setForm(createNewAttributeForm(categoryOverride, attrsSource));
  }

  /** Confirm edits that affect every use of a shared component. */
  function confirmSharedChange() {
    if (!usedBy.length) return false;
    return window.confirm(`This changes a shared component used by:\n${usedBy.join('\n')}\n\n` +
      'Changes to generated markup require saving this component in Element Builder. Continue?')
      ? true : null;
  }

  /** Navigate only after a successful save, without mistaking navigation errors for save errors. */
  async function followSavedStory(selection, updates) {
    try {
      const warning = await followStoryTitleUpdate(api, selection, updates);
      if (warning) setStatus(warning);
    } catch (error) {
      setStatus(`Saved, but could not navigate to the updated story: ${error.message}`);
    }
  }

  function handleSelectAttribute(attrKey) {
    setIsDirty(false);
    setPreviewDefault(false);
    if (attrKey === ROOT_ATTRS_KEY) {
      setSelectedKey(ROOT_ATTRS_KEY);
      setForm(rootAttrsToForm(existingAttrs.attrs, defaultCategory));
      setStatus('Editing root "attrs".');
      return;
    }
    if (!attrKey || !existingAttrs[attrKey]) {
      resetForm();
      return;
    }
    setSelectedKey(attrKey);
    setForm(attributeToForm(attrKey, existingAttrs[attrKey], existingDefaults[attrKey]));
    setStatus(`Editing "${attrKey}".`);
  }

  async function handleMoveSelected(offset) {
    if (!selectedKey || selectedKey === ROOT_ATTRS_KEY) return;
    if (!loadedDir || componentDir.trim() !== loadedDir) {
      setStatus('Load the target component before changing its attributes.');
      return;
    }
    const keys = getOrderedAttributeKeys(existingAttrs, attributeOrder);
    const fromIndex = keys.indexOf(selectedKey);
    const toIndex = fromIndex + offset;
    if (fromIndex === -1 || toIndex < 0 || toIndex >= keys.length) {
      return;
    }
    const confirmShared = confirmSharedChange();
    if (confirmShared === null) return;

    const nextOrder = [...keys];
    const [moved] = nextOrder.splice(fromIndex, 1);
    nextOrder.splice(toIndex, 0, moved);

    setStatus(`Moving "${selectedKey}"...`);
    try {
      const res = await requestAttributes('/__caweb/attributes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          componentDir: componentDir.trim(),
          order: nextOrder,
          confirmShared,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      const nextAttrs = data.attributes || {};
      setExistingAttrs(nextAttrs);
      setAttributeOrder(Array.isArray(data.order) ? data.order : nextOrder);
      setExistingDefaults(data.defaults || {});
      emitAttributesUpdated(componentDir, nextAttrs, data.defaults, data.order, instanceId.current, attributeTarget);
      setStatus(`Moved "${selectedKey}" to position ${toIndex + 1} of ${nextOrder.length}.`);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!loadedDir || componentDir.trim() !== loadedDir) {
      setStatus('Load the target component before changing its attributes.');
      return;
    }
    const confirmShared = confirmSharedChange();
    if (confirmShared === null) return;
    setStatus('Saving...');

    try {
      if (selectedKey === ROOT_ATTRS_KEY) {
        const rootAttrs = formToRootAttrs(form);
        const selection = captureStorySelection(api, story);
        const res = await requestAttributes('/__caweb/attributes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            componentDir: componentDir.trim(),
            rootAttrs,
            confirmShared,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus(`Error: ${data.error}`);
          return;
        }
        const nextAttrs = data.attributes || {};
        setExistingAttrs(nextAttrs);
        setAttributeOrder(Array.isArray(data.order) ? data.order : []);
        setExistingDefaults(data.defaults || {});
        emitAttributesUpdated(componentDir, nextAttrs, data.defaults, data.order, instanceId.current, attributeTarget);
        setStatus(
          rootAttrs
            ? `Saved root "attrs" to ${componentDir}`
            : `Removed empty root "attrs" from ${componentDir}`
        );
        await followSavedStory(selection, data.storyTitleUpdates);
        return;
      }

      const requiredErrors = validateAttributeRequirements(form.key.trim(), form);
      if (fieldsError) {
        setStatus(`Error: ${fieldsError}`);
        return;
      }
      if (requiredErrors.length > 0) {
        setStatus(`Error: ${requiredErrors.join(' ')}`);
        return;
      }
      const payload = formToPayload(form);
      const res = await requestAttributes('/__caweb/attributes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          componentDir: componentDir.trim(),
          previousKey: selectedKey || undefined,
          confirmShared,
          ...payload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      const nextAttrs = data.attributes || {};
      const savedPriority = nextAttrs[data.key]?.priority;
      Promise.resolve(clearControlsPreview(api, storyId, previewOwner.current, { keepChanges: true }))
        .catch((error) => setPreviewError(error.message));
      setExistingAttrs(nextAttrs);
      setAttributeOrder(Array.isArray(data.order) ? data.order : []);
      setExistingDefaults(data.defaults || {});
      setSelectedKey(data.key);
      setIsDirty(false);
      setPreviewDefault(false);
      if (savedPriority !== undefined) {
        setForm((prev) => ({ ...prev, key: data.key, priority: String(savedPriority) }));
      }
      emitAttributesUpdated(componentDir, nextAttrs, data.defaults, data.order, instanceId.current, attributeTarget);
      setStatus(`Saved "${data.key}" to ${componentDir}`);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }

  async function handleDelete() {
    if (!selectedKey) return;
    if (!loadedDir || componentDir.trim() !== loadedDir) {
      setStatus('Load the target component before changing its attributes.');
      return;
    }
    const confirmShared = confirmSharedChange();
    if (confirmShared === null) return;
    setStatus(`Removing "${selectedKey}"...`);
    try {
      const dir = componentDir.trim();
      const selection = selectedKey === ROOT_ATTRS_KEY ? captureStorySelection(api, story) : null;
      const res = await requestAttributes('/__caweb/attributes', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ componentDir: dir, key: selectedKey === ROOT_ATTRS_KEY ? 'attrs' : selectedKey, confirmShared }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      const nextAttrs = data.attributes || {};
      if (data.restoreToken) {
        const history = [...(deletedAttributesByDir.get(dir) || []), { key: selectedKey === ROOT_ATTRS_KEY ? 'attrs' : selectedKey, token: data.restoreToken }];
        deletedAttributesByDir.set(dir, history);
        setDeletions(history);
      }
      setExistingAttrs(nextAttrs);
      setAttributeOrder(Array.isArray(data.order) ? data.order : []);
      setExistingDefaults(data.defaults || {});
      emitAttributesUpdated(dir, nextAttrs, data.defaults, data.order, instanceId.current, attributeTarget);
      resetForm(nextAttrs);
      const storyCount = data.updatedStories?.length || 0;
      setStatus(`Removed "${selectedKey}" from ${dir} and updated ${storyCount} stor${storyCount === 1 ? 'y' : 'ies'}.${data.restoreToken ? '' : ' Undo unavailable; restart Storybook.'}`);
      await followSavedStory(selection, data.storyTitleUpdates);
    } catch (error) {
      setStatus(`Error: ${error.message}`);
    }
  }

  async function handleUndoDelete() {
    const dir = componentDir.trim();
    if (!loadedDir || dir !== loadedDir) {
      setStatus('Load the target component before changing its attributes.');
      return;
    }
    const deleted = deletions.at(-1);
    if (!deleted || restoring) return;
    const confirmShared = confirmSharedChange();
    if (confirmShared === null) return;
    setRestoring(true);
    try {
      const selection = deleted.key === 'attrs' ? captureStorySelection(api, story) : null;
      const res = await requestAttributes('/__caweb/attributes/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ componentDir: dir, restoreToken: deleted.token, confirmShared }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Undo error: ${data.error}`);
        return;
      }
      const history = (deletedAttributesByDir.get(dir) || []).filter((entry) => entry.token !== deleted.token);
      deletedAttributesByDir.set(dir, history);
      setDeletions(history);
      setExistingAttrs(data.attributes);
      setAttributeOrder(data.order);
      setExistingDefaults(data.defaults);
      emitAttributesUpdated(dir, data.attributes, data.defaults, data.order, instanceId.current, attributeTarget);
      setStatus(`Restored "${deleted.key}" and its story overrides.`);
      await followSavedStory(selection, data.storyTitleUpdates);
    } catch (error) {
      setStatus(`Undo error: ${error.message}`);
    } finally {
      setRestoring(false);
    }
  }

  async function handleGenerateSchema() {
    setStatus('Regenerating attributes schema...');
    const res = await fetch('/__caweb/schema', { method: 'POST' });
    const data = await res.json();
    setStatus(
      res.ok ? `Schema updated. ${data.output || ''}`.trim() : `Schema error: ${data.error}`
    );
  }

  const isEditingRootAttrs = selectedKey === ROOT_ATTRS_KEY;
  const attrKeys = getOrderedAttributeKeys(existingAttrs, attributeOrder);
  const projectKeys = projectValueEntries(projectAttributes).map(([key]) => key);
  const selectedIndex = attrKeys.indexOf(selectedKey);

  let previewText = '';
  try {
    if (isEditingRootAttrs) {
      const rootAttrs = formToRootAttrs(form);
      const previewRoot = rootAttrs ? { attrs: rootAttrs } : {};
      previewText = JSON.stringify(
        previewTab === 'defaults' ? existingDefaults
          : previewTab === 'resolved' ? { attrs: resolvePreviewAttrs(rootAttrs, storyArgs, null, projectAttributes) }
            : previewRoot,
        null,
        2
      );
    } else {
      const { key, definition, defaultValue } = formToPayload(form);
      const previewKey = key || 'attributeKey';
      previewText = JSON.stringify(
        previewTab === 'defaults'
          ? { [previewKey]: defaultValue }
          : previewTab === 'resolved'
            ? { [previewKey]: { attrs: resolvePreviewAttrs(definition.attrs, storyArgs, key, projectAttributes) } }
            : { [previewKey]: definition },
        null,
        2
      );
    }
  } catch (err) {
    previewText = `// ${err.message}`;
  }

  return (
    <form onSubmit={handleSubmit} style={formStyle}>
      <div
        style={{
          gridColumn: '1 / -1',
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
          width: '100%',
        }}
      >
        <button type="submit">
          {isEditingRootAttrs
            ? 'Save Root "attrs"'
            : selectedKey
              ? `Update "${selectedKey}"`
              : 'Add Attribute'}
        </button>
        <button type="button" onClick={() => resetForm()}>
          Clear
        </button>
        <button type="button" onClick={handleUndoDelete} disabled={!deletions.length || restoring}>
          Undo Delete
        </button>
        <button type="button" onClick={handleGenerateSchema} disabled={projectTarget}>
          Regenerate Schema
        </button>
        {isEditingRootAttrs && <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <input type="checkbox" checked={form.attrsActive !== false}
            onChange={(event) => update('attrsActive', event.target.checked)} />
          Active
        </label>}
        {docsUrl && (
          <a
            href={docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 12, marginLeft: 'auto' }}
          >
            {docsLabel}
          </a>
        )}
        {status && <small style={{ width: '100%' }}>{status}</small>}
        {previewError && <small role="status" style={{ width: '100%', color: '#b42318' }}>Controls preview: {previewError}</small>}
      </div>

      <fieldset style={{ ...fieldsetStyle, gridColumn: '1 / -1' }}>
        <legend style={legendStyle}>Target &amp; Existing Attribute</legend>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', width: '100%' }}>
          <input
            style={{ ...inputStyle, width: 'auto', flex: '1 1 220px', minWidth: 0 }}
            value={componentDir}
            readOnly={projectTarget}
            aria-label={projectTarget ? 'Project attribute target' : 'Component directory'}
            onChange={(e) => setComponentDir(e.target.value)}
            placeholder={builderConfig.panel?.defaultDir || 'src/components/example'}
            required
          />
          <button type="button" onClick={() => loadDirectory(componentDir)}>
            Load
          </button>
          <select
            style={{ ...inputStyle, width: 'auto', flex: '1 1 180px', minWidth: 0 }}
            value={selectedKey}
            onChange={(e) => handleSelectAttribute(e.target.value)}
          >
            <option value="">+ New attribute ({attrKeys.length} loaded)</option>
            {!projectTarget && <option value={ROOT_ATTRS_KEY}>Edit: root attrs (component root)</option>}
            {attrKeys.map((k) => (
              <option key={k} value={k}>
                Edit: {k}
              </option>
            ))}
          </select>
          {selectedKey && (
            <>
              <button
                type="button"
                title="Move attribute earlier"
                disabled={isEditingRootAttrs || selectedIndex <= 0}
                onClick={() => handleMoveSelected(-1)}
              >
                ↑
              </button>
              <button
                type="button"
                title="Move attribute later"
                disabled={
                  isEditingRootAttrs ||
                  selectedIndex === -1 ||
                  selectedIndex >= attrKeys.length - 1
                }
                onClick={() => handleMoveSelected(1)}
              >
                ↓
              </button>
              <button type="button" onClick={handleDelete}>
                Delete
              </button>
            </>
          )}
        </div>
      </fieldset>

      {nestedReferences.length > 0 && (
        <fieldset style={{ ...fieldsetStyle, gridColumn: '1 / -1' }}>
          <legend style={legendStyle}>Nested components</legend>
          {nestedReferences.map((ref) => (
            <details key={ref.id}>
              <summary>{ref.component} ({ref.id})</summary>
              <button type="button" onClick={() => {
                if (isDirty && !window.confirm('Discard the current unsaved attribute edits?')) return;
                resetForm();
                setComponentDir(ref.component);
                loadDirectory(ref.component);
              }}>Edit shared attributes</button>
              <ul>
                {Object.entries(ref.attributes).filter(([key]) => key !== 'attrs').map(([key, definition]) => {
                  const binding = ref.bindings[key];
                  const control = `${nestedPrefix(ref.id)}${encodeNestedKey(key)}`;
                  const projectBinding = binding && typeof binding === 'object' && binding.source === 'project';
                  const value = projectBinding ? findProjectValue(projectAttributes, binding.attr).value
                    : binding ? storyArgs[binding] : storyArgs[control] ?? ref.defaults[key];
                  return <li key={key}>
                    {definition.label || key}: {JSON.stringify(value) ?? 'not set'}
                    {binding ? ` (bound to ${projectBinding ? binding.attr : binding}${projectBinding ? ', read-only' : ''})` : ' (instance Control)'}
                  </li>;
                })}
              </ul>
            </details>
          ))}
          <small>Use Controls to change instance values; use Element Builder to bind them to parent attributes.</small>
        </fieldset>
      )}

      {isEditingRootAttrs ? (
        <HtmlAttrsSection form={form} update={update} attrKeys={attrKeys} projectKeys={projectKeys} componentDir={componentDir} diviEnabled={diviEnabled} />
      ) : (
        <>
          <CoreControlSection form={form} update={update} />
          <OptionsAndConditionSection form={form} update={update} attrKeys={attrKeys} projectKeys={projectKeys} />
          <ValidationSection form={form} update={update} />
          {['array', 'object'].includes(form.type) && !form.extraFields.recursive &&
            <AttributeFieldsEditor form={form} update={update} onError={setFieldsError} projectKeys={projectKeys} />}
          {diviEnabled && <DiviMappingSection form={form} update={update} />}
          <HtmlAttrsSection form={form} update={update} attrKeys={attrKeys} projectKeys={projectKeys} componentDir={componentDir} diviEnabled={diviEnabled} />
        </>
      )}

      <fieldset
        style={{
          ...fieldsetStyle,
          gridColumn: '1 / -1',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <legend style={legendStyle}>Generated Output Preview</legend>
        <div style={previewTabsStyle}>
          <button
            type="button"
            onClick={() => setPreviewTab('attributes')}
            style={previewTabButtonStyle(previewTab === 'attributes')}
          >
            attributes.json
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('defaults')}
            style={previewTabButtonStyle(previewTab === 'defaults')}
          >
            default-attributes.json
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('resolved')}
            style={previewTabButtonStyle(previewTab === 'resolved')}
          >
            Resolved attrs
          </button>
        </div>
        <pre style={previewPreStyle}>
          {previewText}
        </pre>
      </fieldset>
    </form>
  );
}

addons.register(ADDON_ID, () => {
  addons.add(PANEL_ID, {
    type: types.PANEL,
    title: () => <AttributeBuilderTitle />,
    render: ({ active }) => (active ? <BuilderTarget project><AttributeBuilderPanel /></BuilderTarget> : null),
  });
});

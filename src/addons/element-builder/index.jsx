// .storybook/addons/element-builder/index.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addons, types, useArgs, useStorybookApi } from 'storybook/manager-api';
import { STORY_ARGS_UPDATED, STORY_PREPARED } from 'storybook/internal/core-events';
import { guessDirFromTitle } from '../attribute-builder/formModel.js';
import BuilderTarget from '../shared/BuilderTarget.jsx';
import builderConfig from './builder.json';
import { ClassnamesEditor } from '../shared/ClassnamesEditor.jsx';
import { ConditionsEditor } from '../shared/ConditionsEditor.jsx';
import { conditionRules } from '../../utils/conditions.js';
import {
  validateClassnames, validateElementClassnames, validateVisibilityRule,
  validateBindings, validateHtmlAttrName, validateHtmlAttrValue, sanitizeNodesForSave, previewableElements,
  getMetadataBindingKey,
} from './enforcement.js';
import {
  ATTRIBUTES_UPDATED_EVENT,
  LIVE_PREVIEW_EVENT,
  LIVE_PREVIEW_CLEAR_EVENT,
  LIVE_PREVIEW_READY_EVENT,
  ELEMENTS_SAVED_EVENT,
} from '../shared/events.js';
import {
  formStyle,
  fieldStyle,
  inputStyle,
  fieldsetStyle,
  legendStyle,
  fullRowStyle,
  targetRowStyle,
  growInputStyle,
  panelsRowStyle,
  sidePaneStyle,
  previewPaneStyle,
  treeListStyle,
  treeNodeButtonStyle,
  treeActionsStyle,
  monoTextareaStyle,
  detailsStyle,
  detailsSummaryStyle,
  extraAttrsListStyle,
  extraAttrItemStyle,
  extraAttrRowStyle,
  extraAttrNameInputStyle,
  extraAttrValueInputStyle,
  errorTextStyle,
  previewTabsStyle,
  previewTabButtonStyle,
  previewPreStyle,
} from './styles.js';
import {
  makeNodeId,
  createNode,
  flattenTree,
  flattenDisplayTree,
  findNode,
  updateNode,
  appendChildNode,
  removeNode,
  restoreNode,
  moveSibling,
  resolveTagName,
  resolvePreviewText,
  previewHtml,
  previewJsx,
} from './treeModel.js';
import { innerTextPosition } from '../../utils/elementContent.js';
import { validateStyle } from '../../utils/interpolation.js';
import { itemField } from '../../utils/itemBindings.js';
import { findProjectValue, projectValueEntries } from '../../utils/projectValues.js';
import { registerNestedControls } from './nestedControlsManager.js';

const ADDON_ID = 'caweb/element-builder';
const PANEL_ID = `${ADDON_ID}/panel`;
const WIDE_BREAKPOINT = builderConfig.layout?.wideBreakpoint ?? 820;
const TREE_PANE_WIDTH = builderConfig.layout?.treeWidth ?? 240;
const SELECTED_PANE_WIDTH = builderConfig.layout?.selectedWidth ?? 280;
const COMMON_HTML_ATTRS = builderConfig.commonHtmlAttrs || [];
const ATTRS_CLASSNAMES_DOCS = builderConfig.attrsClassnames || {};
const livePreviewOwners = new Map();
const deletedElementsByDir = new Map();

/** Show invalid bindings in the editor instead of interrupting the panel. */
function previewOrError(render) {
  try {
    return render();
  } catch (error) {
    return `Preview error: ${error.message}`;
  }
}

/** Subscribe to story arg changes and return a cleanup callback. */
function observeStoryArgs(channel, api, storyId, onArgs) {
  const handleUpdate = (event) => {
    if (event.storyId === storyId) onArgs(event.args);
  };
  const handlePrepared = (event) => {
    if (event.id === storyId) onArgs(event.args);
  };
  channel.on(STORY_ARGS_UPDATED, handleUpdate);
  channel.on(STORY_PREPARED, handlePrepared);

  // Subscribe before reading the current story so preparation and updates are not missed.
  const story = api.getCurrentStoryData();
  if (story?.id === storyId && story.type === 'story') onArgs(story.args || {});

  return () => {
    channel.off(STORY_ARGS_UPDATED, handleUpdate);
    channel.off(STORY_PREPARED, handlePrepared);
  };
}

/** Clear a story's live preview only when this builder owns it. */
function clearLivePreview(channel, storyId, owner) {
  if (livePreviewOwners.get(storyId) === owner.id) {
    livePreviewOwners.delete(storyId);
  }
  if (owner.storyId !== storyId) return;
  channel.emit(LIVE_PREVIEW_CLEAR_EVENT, { storyId, ownerId: owner.id });
  owner.storyId = null;
}

/** Publish an active dirty draft and listen for iframe readiness requests. */
function observeLivePreview(channel, storyId, owner, preview) {
  const sendPreview = () => {
    const enabled = preview.active && preview.isDirty;
    if (enabled && livePreviewOwners.get(storyId) === owner.id) {
      owner.storyId = storyId;
      channel.emit(LIVE_PREVIEW_EVENT, {
        storyId,
        ownerId: owner.id,
        elements: preview.elements,
        attributes: preview.attributes,
        args: preview.args,
        projectAttributes: preview.projectAttributes,
        references: preview.references,
      });
    } else if (!enabled) {
      clearLivePreview(channel, storyId, owner);
    }
  };
  const handleReady = (payload) => {
    if (payload?.storyId === storyId) sendPreview();
  };
  channel.on(LIVE_PREVIEW_READY_EVENT, handleReady);
  sendPreview();
  return () => channel.off(LIVE_PREVIEW_READY_EVENT, handleReady);
}

/** Fill defaults and recursively normalize persisted element nodes. */
function normalizeLoadedNodes(nodes = []) {
  return nodes.map((node) => ({
    ...node,
    id: node.id || makeNodeId(),
    tagBind: typeof node.tagBind === 'string' ? node.tagBind : '',
    metadataBind: typeof node.metadataBind === 'string' ? node.metadataBind : '',
    attrs: {
      classnames: Array.isArray(node.attrs?.classnames)
        ? node.attrs.classnames
        : typeof node.attrs?.classnames === 'string' && node.attrs.classnames.trim()
          ? node.attrs.classnames.split(/\s+/).filter(Boolean)
          : [],
      id: typeof node.attrs?.id === 'string' ? node.attrs.id : '',
      style:
        node.attrs?.style && typeof node.attrs.style === 'object' && !Array.isArray(node.attrs.style)
          ? node.attrs.style
          : {},
    },
    htmlAttrs:
      node.htmlAttrs && typeof node.htmlAttrs === 'object' && !Array.isArray(node.htmlAttrs)
        ? node.htmlAttrs
        : {},
    text: typeof node.text === 'string' ? node.text : '',
    bind: typeof node.bind === 'string' ? node.bind : '',
    children: Array.isArray(node.children) ? normalizeLoadedNodes(node.children) : [],
  }));
}

/** Build the session-storage key used to remember selection per component. */
function selectionStorageKey(dir) {
  return `caweb:element-builder:selected:${dir.trim()}`;
}

/** Render the element tree editor, persistence controls, and live preview. */
function ElementBuilderPanel({ active, attributeTarget }) {
  const api = useStorybookApi();
  const [managerArgs, updateStoryArgs] = useArgs();
  const story = api.getCurrentStoryData();
  const storyId = story?.id || '';
  const storyTitle = story?.title || '';
  const targetDir = attributeTarget?.componentDir || guessDirFromTitle(storyTitle);
  const [observedArgs, setObservedArgs] = useState(null);
  const storyArgs = observedArgs?.storyId === storyId ? observedArgs.args : managerArgs || {};

  const formRef = useRef(null);
  const previewOwnerRef = useRef(null);
  if (!previewOwnerRef.current) {
    previewOwnerRef.current = { id: makeNodeId(), storyId: null };
  }
  const [isWide, setIsWide] = useState(true);
  const [componentDir, setComponentDir] = useState(targetDir);
  const [loadedDir, setLoadedDir] = useState('');
  const [elements, setElements] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [styleDraft, setStyleDraft] = useState('{}');
  const [styleError, setStyleError] = useState('');
  const [attributesMap, setAttributesMap] = useState({});
  const [projectAttributes, setProjectAttributes] = useState({});
  const [references, setReferences] = useState([]);
  const [componentPath, setComponentPath] = useState('');
  const [componentChoices, setComponentChoices] = useState([]);
  const [referenceError, setReferenceError] = useState('');
  const [previewMode, setPreviewMode] = useState('html');
  const [isDirty, setIsDirty] = useState(false);
  const [status, setStatus] = useState('');
  const [deletions, setDeletions] = useState([]);
  const attrKeys = Object.keys(attributesMap).filter((k) => k !== 'attrs');
  const previewElements = useMemo(
    () => previewableElements(elements, attributesMap, storyArgs, false, projectAttributes),
    [elements, attributesMap, storyArgs, projectAttributes]
  );

  useEffect(() => {
    if (!storyId) return undefined;
    return observeStoryArgs(addons.getChannel(), api, storyId, (args) => {
      setObservedArgs({ storyId, args });
    });
  }, [api, storyId]);

  useEffect(() => {
    const el = formRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width ?? 0;
      setIsWide(width >= WIDE_BREAKPOINT);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const refreshAttributes = useCallback(async (dir) => {
    const cleanDir = dir.trim();
    if (!cleanDir) return;
    try {
      const attrRes = await fetch(
        `/__caweb/attributes?componentDir=${encodeURIComponent(cleanDir)}`,
        { cache: 'no-store' }
      );
      const attrData = await attrRes.json();
      if (!attrRes.ok) throw new Error(attrData.error || `Request failed (${attrRes.status}).`);
      setAttributesMap(attrData.attributes || {});
      setProjectAttributes(attrData.projectAttributes || {});
    } catch (error) {
      setStatus(`Error refreshing attributes: ${error.message}`);
    }
  }, []);

  const loadDirectory = useCallback(async (dir) => {
    const cleanDir = dir.trim();
    if (!cleanDir) {
      setStatus('Enter a directory under src/components or src/semantics.');
      return;
    }

    setStatus(`Loading ${cleanDir}...`);
    try {
      const [elRes, attrRes] = await Promise.all([
        fetch(`/__caweb/elements?componentDir=${encodeURIComponent(cleanDir)}`, {
          cache: 'no-store',
        }),
        fetch(`/__caweb/attributes?componentDir=${encodeURIComponent(cleanDir)}`, {
          cache: 'no-store',
        }),
      ]);
      const elData = await elRes.json();
      if (!elRes.ok) {
        setStatus(`Error loading elements: ${elData.error}`);
        return;
      }

      const loaded = normalizeLoadedNodes(elData.elements || []);
      setProjectAttributes(elData.projectAttributes || {});
      setReferences(elData.nested?.references || []);
      setReferenceError('');
      const flat = flattenTree(loaded);
      const savedSelectedId = window.sessionStorage.getItem(selectionStorageKey(cleanDir));
      const initialNode =
        (savedSelectedId && findNode(loaded, savedSelectedId)) ||
        flat.find((row) => row.node.text !== '')?.node ||
        loaded[0] ||
        null;

      setElements(loaded);
      setSelectedId(initialNode?.id || '');
      setStyleDraft(JSON.stringify(initialNode?.attrs?.style || {}, null, 2));
      setStyleError('');
      setIsDirty(false);
      setLoadedDir(cleanDir);
      const history = (deletedElementsByDir.get(cleanDir) || [])
        .filter((entry) => entry.persisted && !findNode(loaded, entry.node.id));
      deletedElementsByDir.set(cleanDir, history);
      setDeletions(history);

      if (attrRes.ok) {
        const attrData = await attrRes.json();
        setAttributesMap(attrData.attributes || {});
      }
      setStatus(`Loaded ${flat.length} element(s) from ${cleanDir}.`);
    } catch (err) {
      setStatus(`Error loading: ${err.message}`);
    }
  }, []);

  useEffect(() => {
    if (!storyTitle) return;
    const guessed = targetDir;
    setComponentDir(guessed);
    loadDirectory(guessed);
  }, [storyId, storyTitle, targetDir, loadDirectory]);

  useEffect(() => {
    const channel = addons.getChannel();
    const handleAttributesUpdated = (payload) => {
      if (payload?.target?.scope === 'project') return;
      const updatedDir = payload?.componentDir?.trim();
      if (!updatedDir || updatedDir === componentDir.trim()) {
        refreshAttributes(componentDir);
      }
    };
    channel.on(ATTRIBUTES_UPDATED_EVENT, handleAttributesUpdated);
    return () => {
      channel.off(ATTRIBUTES_UPDATED_EVENT, handleAttributesUpdated);
    };
  }, [componentDir, refreshAttributes]);

  useEffect(() => {
    if (active) {
      refreshAttributes(componentDir);
    }
  }, [active, componentDir, refreshAttributes]);

  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    fetch('/__caweb/nested-components', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setComponentChoices(data.components);
      }).catch((error) => {
        if (error.name !== 'AbortError') setStatus(`Error listing components: ${error.message}`);
      });
    return () => controller.abort();
  }, [active, loadedDir]);

  useEffect(() => {
    if (!loadedDir || componentDir.trim() !== loadedDir) return undefined;
    const controller = new AbortController();
    fetch('/__caweb/nested-resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ componentDir: loadedDir, elements: previewElements }),
      signal: controller.signal,
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setReferences(data.references || []);
      setReferenceError('');
    }).catch((error) => {
      if (error.name !== 'AbortError') setReferenceError(error.message);
    });
    return () => controller.abort();
  }, [loadedDir, componentDir, previewElements]);

  useEffect(() => {
    if (!storyId) return;
    return observeLivePreview(addons.getChannel(), storyId, previewOwnerRef.current, {
      active,
      isDirty,
      elements: previewElements,
      attributes: attributesMap,
      args: storyArgs || {},
      projectAttributes,
      references,
    });
  }, [active, isDirty, storyId, previewElements, attributesMap, storyArgs, projectAttributes, references]);

  useEffect(() => {
    return () => {
      if (storyId) {
        clearLivePreview(addons.getChannel(), storyId, previewOwnerRef.current);
      }
    };
  }, [storyId]);

  const selectedNode = findNode(elements, selectedId);
  const flatRows = flattenTree(elements);
  const selectedRow = flatRows.find((row) => row.node.id === selectedId);
  let parentId = selectedRow?.parentId;
  let repeatAncestor = '';
  let repeatAncestorSource = '';
  while (parentId) {
    const parent = flatRows.find((row) => row.node.id === parentId);
    if (parent?.node.repeat) {
      repeatAncestor = parent.node.repeat;
      repeatAncestorSource = parent.node.repeatSource;
      break;
    }
    parentId = parent?.parentId;
  }
  const repeatScope = selectedNode?.repeat || repeatAncestor;
  const repeatSource = selectedNode?.repeat ? selectedNode.repeatSource : repeatAncestorSource;
  const repeatValue = repeatSource === 'project'
    ? findProjectValue(projectAttributes, repeatScope).value : storyArgs?.[repeatScope];
  const sampleItems = Array.isArray(repeatValue) ? repeatValue : [];
  const itemKeys = [...new Set(sampleItems.flatMap((item) =>
    item && typeof item === 'object' && !Array.isArray(item) ? Object.keys(item).map((key) => `item.${key}`) : []))]
    .filter(itemField);
  const selectedItemKeys = [
    selectedNode?.bind, selectedNode?.classBind,
    ...[selectedNode?.visibility, ...(Array.isArray(selectedNode?.attrs?.classnames) ? selectedNode.attrs.classnames : []),
      ...Object.values(selectedNode?.attrs?.style || {}), ...Object.values(selectedNode?.htmlAttrs || {})]
      .flatMap((rule) => [rule?.attr, ...conditionRules(rule).map((condition) => condition.attr)]),
  ]
    .filter((key) => repeatScope && itemField(key));
  const scopedKeys = [...new Set([...attrKeys, ...itemKeys, ...selectedItemKeys])];
  const projectEntries = projectValueEntries(projectAttributes);
  const projectKeys = projectEntries.map(([key]) => key);
  const selectedReference = references.find((ref) => ref.id === selectedId);
  const slug = componentDir.trim().split('/').filter(Boolean).pop() || 'component';

  const tagBindKey = selectedNode?.tagBind?.trim() || '';
  const boundTagArgValue = selectedNode?.tagBindSource === 'project'
    ? findProjectValue(projectAttributes, tagBindKey).value
    : tagBindKey && storyArgs ? storyArgs[tagBindKey] : undefined;
  const resolvedSelectedTag = selectedNode
    ? resolveTagName(selectedNode.tag, boundTagArgValue)
    : '';

  const boundKey = selectedNode?.bind?.trim() || '';
  const boundArgValue = selectedNode?.bindSource === 'project'
    ? findProjectValue(projectAttributes, boundKey).value
    : boundKey && storyArgs ? storyArgs[boundKey] : undefined;
  const resolvedBoundText = selectedNode ? previewOrError(() => resolvePreviewText(selectedNode, storyArgs || {}, projectAttributes)) : '';

  const htmlAttrEntries = Object.entries(selectedNode?.htmlAttrs || {});
  const htmlAttrSuggestions = [...new Set([
    ...COMMON_HTML_ATTRS,
    ...(builderConfig.tagHtmlAttrs?.[resolvedSelectedTag] || []),
  ])];
  const htmlAttrsListId = `caweb-element-html-attrs-${previewOwnerRef.current.id}`;
  const classEntries = selectedNode?.attrs?.classnames || [];
  const metadataKey = getMetadataBindingKey(selectedNode);
  const inheritedAttrs = attributesMap[metadataKey]?.attrs;
  const inheritedClasses = Array.isArray(inheritedAttrs?.classnames)
    ? inheritedAttrs.classnames
    : typeof inheritedAttrs?.classnames === 'string' && inheritedAttrs.classnames.trim()
      ? [inheritedAttrs.classnames] : [];
  const inheritedId = typeof inheritedAttrs?.id === 'string' ? inheritedAttrs.id : '';
  const inheritedStyle = inheritedAttrs?.style || {};
  const unbindMetadataHint = selectedNode?.metadataBind?.trim()
    ? 'Clear the metadata binding' : 'Unbind the content attribute';
  const visibility = selectedNode?.visibility;
  const visibilityError = validateVisibilityRule(visibility, scopedKeys, projectAttributes);
  const bindingError = selectedNode ? validateBindings(selectedNode, attributesMap, storyArgs, Boolean(repeatScope), projectAttributes) : null;
  const selectedStyleError = styleError || (selectedNode?.attrs?.style !== undefined
    ? validateStyle(selectedNode.attrs.style, scopedKeys, projectAttributes) : '');

  function selectNode(node) {
    setSelectedId(node.id);
    setStyleDraft(JSON.stringify(node.attrs?.style || {}, null, 2));
    setStyleError('');
    if (componentDir.trim() && node.id) {
      window.sessionStorage.setItem(selectionStorageKey(componentDir), node.id);
    }
  }

  function updateElements(updater) {
    if (storyId && active) {
      livePreviewOwners.set(storyId, previewOwnerRef.current.id);
    }
    setIsDirty(true);
    setElements(updater);
  }

  function handleUndoDelete() {
    const deleted = [...deletions].reverse().find((entry) => !findNode(elements, entry.node.id));
    if (!deleted) return;
    try {
      const restored = restoreNode(elements, deleted);
      updateElements(() => restored);
      setStatus('Restored the deleted element. Save to persist the restoration.');
    } catch (error) {
      setStatus(`Undo error: ${error.message}`);
    }
  }

  function mutateSelected(patchFn) {
    if (!selectedId) return;
    updateElements((prev) => updateNode(prev, selectedId, patchFn));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!loadedDir || componentDir.trim() !== loadedDir) {
      setStatus('Load the target component before saving.');
      return;
    }
    if (styleError) {
      setStatus(`Validation error: ${styleError}`);
      return;
    }
    const { nodes: cleanedElements, errors } = sanitizeNodesForSave(elements, attributesMap, storyArgs, projectAttributes);
    if (errors.length > 0) {
      setStatus(`Validation error: ${errors[0]}`);
      return;
    }
    if (referenceError) {
      setStatus(`Validation error: ${referenceError}`);
      return;
    }
    setStatus(`Saving elements.json, ${slug}.html, and ${slug}.jsx...`);
    try {
      const res = await fetch('/__caweb/elements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          componentDir: componentDir.trim(),
          elements: cleanedElements,
          confirmOverwrite: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      setProjectAttributes(data.projectAttributes || {});
      setReferences(data.nested?.references || []);
      setElements(cleanedElements);
      setIsDirty(false);
      const dir = componentDir.trim();
      const history = (deletedElementsByDir.get(dir) || [])
        .filter((entry) => !findNode(cleanedElements, entry.node.id))
        .map((entry) => ({ ...entry, persisted: true }));
      deletedElementsByDir.set(dir, history);
      setDeletions(history);
      addons.getChannel().emit(ELEMENTS_SAVED_EVENT, { componentDir: dir });
      setStatus(`Saved elements.json, ${slug}.html, and ${slug}.jsx (story refreshes via HMR).`);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }

  /** Add a validated referenced component without copying its source files. */
  async function addComponent() {
    const requested = componentPath.trim();
    if (!requested) {
      setStatus('Enter a component directory.');
      return;
    }
    try {
      const response = await fetch(`/__caweb/nested-component?componentDir=${encodeURIComponent(requested)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const child = { ...createNode('div'), component: data.component, bindings: {} };
      const next = appendChildNode(elements, selectedId || null, child);
      const validation = await fetch('/__caweb/nested-resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ componentDir: componentDir.trim(), elements: next }),
      });
      const resolved = await validation.json();
      if (!validation.ok) throw new Error(resolved.error);
      setReferences(resolved.references || []);
      updateElements(() => next);
      selectNode(child);
      setComponentPath('');
      setStatus(`Added reference to ${data.component}.`);
    } catch (error) {
      setStatus(`Cannot add component: ${error.message}`);
    }
  }

  const canUndoDelete = componentDir.trim() === loadedDir &&
    deletions.some((entry) => !findNode(elements, entry.node.id));

  return (
    <form ref={formRef} onSubmit={handleSave} style={formStyle}>
      <div style={fullRowStyle}>
        <button type="submit">Save Elements, HTML &amp; JSX</button>
        <button type="button" onClick={handleUndoDelete} disabled={!canUndoDelete}>Undo Delete</button>
        {isDirty && (
          <button type="button" onClick={() => loadDirectory(componentDir)}>
            Discard Unsaved Changes
          </button>
        )}
        {status && <small>{status}</small>}
      </div>

      <fieldset style={{ ...fieldsetStyle, gridColumn: '1 / -1' }}>
        <legend style={legendStyle}>Target Component</legend>
        <div style={targetRowStyle}>
          <input
            style={growInputStyle(220)}
            value={componentDir}
            onChange={(e) => setComponentDir(e.target.value)}
            placeholder={builderConfig.panel?.defaultDir || 'src/components/panel'}
            required
          />
          <button type="button" onClick={() => loadDirectory(componentDir)}>
            Load
          </button>
          <button
            type="button"
            disabled={Boolean(selectedNode?.component)}
            onClick={() => {
              const child = createNode('div');
              updateElements((prev) => appendChildNode(prev, selectedId || null, child));
              selectNode(child);
            }}
          >
            + Add Child
          </button>
          <button
            type="button"
            onClick={() => {
              const sibling = createNode('div');
              updateElements((prev) =>
                appendChildNode(prev, selectedRow?.parentId || null, sibling)
              );
              selectNode(sibling);
            }}
          >
            + Add Sibling
          </button>
        </div>
        <div style={targetRowStyle}>
          <input style={growInputStyle(220)} value={componentPath}
            onChange={(event) => setComponentPath(event.target.value)}
            list={`caweb-component-paths-${previewOwnerRef.current.id}`}
            placeholder="src/components/example" aria-label="Referenced component directory" />
          <datalist id={`caweb-component-paths-${previewOwnerRef.current.id}`}>
            {componentChoices.map((directory) => <option key={directory} value={directory} />)}
          </datalist>
          <button type="button" onClick={addComponent}
            disabled={Boolean(selectedNode?.component) || Boolean(repeatScope) || componentDir.trim() !== loadedDir}>
            + Add Component
          </button>
        </div>
      </fieldset>

      <div style={panelsRowStyle(isWide)}>
        <fieldset style={{ ...sidePaneStyle(isWide, TREE_PANE_WIDTH), alignContent: 'start' }}>
          <legend style={legendStyle}>Element Tree</legend>
          <div style={treeListStyle}>
            {flattenDisplayTree(elements).map(({ node, depth, isText }) => {
              if (isText) return <div key={`${node.id}-inner-text`} style={treeNodeButtonStyle(depth, false)}>
                <small>{node.bind?.trim() ? `Text ← ${node.bind.trim()}` : 'Text'}: {previewOrError(() => resolvePreviewText(node, storyArgs, projectAttributes))}</small>
              </div>;
              const activeRow = node.id === selectedId;
              const rowTagBind = node.tagBind?.trim() || '';
              const rowTag = resolveTagName(
                node.tag,
                rowTagBind && storyArgs ? storyArgs[rowTagBind] : undefined
              );
              const label = node.component ? `Component: ${node.component}` : [
                rowTagBind ? `<${rowTag} ← ${rowTagBind}>` : `<${rowTag}>`,
                node.attrs?.classnames?.length
                  ? `.${node.attrs.classnames
                    .filter((item) => typeof item === 'string')
                    .join('.')}`
                  : '',
                node.attrs?.id ? `#${node.attrs.id}` : '',
                node.repeat ? ` (repeat: ${node.repeat})` : '',
              ]
                .filter(Boolean)
                .join('');

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => selectNode(node)}
                  style={treeNodeButtonStyle(depth, activeRow)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {selectedRow && (
            <div style={treeActionsStyle}>
              <button
                type="button"
                disabled={selectedRow.parentId === null && selectedRow.index <= 0}
                aria-label="Move element up"
                onClick={() => updateElements((prev) => moveSibling(prev, selectedId, -1))}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={selectedRow.parentId === null && selectedRow.index >= selectedRow.siblingCount - 1}
                aria-label="Move element down"
                onClick={() => updateElements((prev) => moveSibling(prev, selectedId, 1))}
              >
                ↓
              </button>
              <button
                type="button"
                disabled={flatRows.length <= 1 || componentDir.trim() !== loadedDir}
                onClick={() => {
                  const siblings = selectedRow.parentId
                    ? findNode(elements, selectedRow.parentId)?.children || []
                    : elements;
                  const deleted = {
                    node: selectedRow.node,
                    parentId: selectedRow.parentId,
                    index: selectedRow.index,
                    beforeId: siblings[selectedRow.index - 1]?.id,
                    afterId: siblings[selectedRow.index + 1]?.id,
                    beforeText: selectedRow.parentId !== null &&
                      selectedRow.index < innerTextPosition(findNode(elements, selectedRow.parentId)),
                    persisted: false,
                  };
                  const dir = componentDir.trim();
                  const history = [...(deletedElementsByDir.get(dir) || [])
                    .filter((entry) => entry.node.id !== deleted.node.id), deleted];
                  deletedElementsByDir.set(dir, history);
                  setDeletions(history);
                  const next = removeNode(elements, selectedId);
                  const fallback = next[0] || null;
                  updateElements(() => next);
                  setSelectedId(fallback?.id || '');
                  setStyleDraft(JSON.stringify(fallback?.attrs?.style || {}, null, 2));
                  setStyleError('');
                }}
              >
                Delete
              </button>
            </div>
          )}
        </fieldset>

        {selectedNode && (
          <fieldset style={sidePaneStyle(isWide, SELECTED_PANE_WIDTH)}>
            <legend style={legendStyle}>Selected Element</legend>
            <label style={fieldStyle}>
              Visibility
              <select
                style={inputStyle}
                value={visibility !== undefined ? 'conditional' : 'always'}
                onChange={(e) => {
                  if (e.target.value === 'conditional') {
                    mutateSelected((node) => ({ ...node, visibility: { attr: '', when: '' } }));
                  } else {
                    mutateSelected((node) => {
                      const { visibility: ignored, ...rest } = node;
                      return rest;
                    });
                  }
                }}
              >
                <option value="always">Always visible</option>
                <option value="conditional">Conditional</option>
              </select>
            </label>
            {visibility && typeof visibility === 'object' && !Array.isArray(visibility) && (
              <div style={extraAttrItemStyle}>
                <ConditionsEditor rule={visibility} prefix="Visibility" attributeKeys={scopedKeys}
                  projectKeys={projectKeys} repeatScope={repeatScope}
                  onChange={(next) => mutateSelected((node) => ({ ...node, visibility: next }))} />
              </div>
            )}
            {visibilityError && <small style={errorTextStyle}>{visibilityError} Not applied in preview.</small>}
            {selectedNode.component ? (
              <>
                <small>Referenced component: {selectedNode.component}</small>
                <small>Each unbound attribute has its own Control after the elements are saved.</small>
                {referenceError && <small style={errorTextStyle}>{referenceError}</small>}
                {selectedReference && Object.entries(selectedReference.attributes)
                  .filter(([key]) => key !== 'attrs')
                  .map(([key, definition]) => (
                    <label key={key} style={fieldStyle}>
                      {definition.label || key}
                      <select style={inputStyle} value={selectedNode.bindings?.[key]
                        ? typeof selectedNode.bindings[key] === 'string'
                          ? `component:${selectedNode.bindings[key]}`
                          : `project:${selectedNode.bindings[key].attr}`
                        : ''}
                        onChange={(event) => {
                          const value = event.target.value;
                          mutateSelected((node) => {
                            const bindings = { ...node.bindings };
                            if (value) Object.defineProperty(bindings, key, {
                              value: value.startsWith('project:')
                                ? { source: 'project', attr: value.slice('project:'.length) }
                                : value.slice('component:'.length),
                              enumerable: true, configurable: true, writable: true,
                            });
                            else delete bindings[key];
                            return { ...node, bindings };
                          });
                        }}>
                        <option value="">Use instance Control</option>
                        {attrKeys.map((name) => <option key={`component:${name}`} value={`component:${name}`}>Bind to {name}</option>)}
                        {projectKeys.map((name) => <option key={`project:${name}`} value={`project:${name}`}>Bind to {name} (read-only)</option>)}
                      </select>
                    </label>
                  ))}
              </>
            ) : (
              <>
            <label style={fieldStyle}>
              Repeat for each
              <select style={inputStyle} value={selectedNode.repeat
                ? `${selectedNode.repeatSource === 'project' ? 'project' : 'component'}:${selectedNode.repeat}` : ''}
                disabled={Boolean(repeatAncestor)}
                onChange={(event) => mutateSelected((node) => {
                  const projectSource = event.target.value.startsWith('project:');
                  const { repeatSource: ignored, ...rest } = node;
                  return {
                    ...rest,
                    repeat: event.target.value ? event.target.value.slice(projectSource ? 8 : 10) : '',
                    ...(projectSource ? { repeatSource: 'project' } : {}),
                  };
                })}>
                <option value="">Do not repeat</option>
                {selectedNode.repeat && !(selectedNode.repeatSource === 'project' ? projectKeys : attrKeys).includes(selectedNode.repeat) &&
                  <option value={`${selectedNode.repeatSource === 'project' ? 'project' : 'component'}:${selectedNode.repeat}`}>{selectedNode.repeat} (not in attributes)</option>}
                {attrKeys.filter((key) => {
                  const type = attributesMap[key]?.type;
                  return type === 'array' || type?.name === 'array';
                }).map((key) => <option key={key} value={`component:${key}`}>{key}</option>)}
                {projectEntries.some(([, value]) => Array.isArray(value)) && <optgroup label="Project attributes">
                  {projectEntries.filter(([, value]) => Array.isArray(value)).map(([key]) =>
                    <option key={key} value={`project:${key}`}>{key}</option>)}
                </optgroup>}
              </select>
              <small>Repeat this element for each array item. Bind fields with item.label or {'{{item.href}}'}.</small>
              {repeatAncestor && <small>Nested repeats are not supported.</small>}
            </label>
            <label style={fieldStyle}>
              Tag (fallback)
              <select
                style={inputStyle}
                value={selectedNode.tag}
                onChange={(e) =>
                  mutateSelected((n) => ({ ...n, tag: e.target.value }))
                }
              >
                {(builderConfig.tags || []).map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label style={fieldStyle}>
              Tag binding source
              <select style={inputStyle} value={selectedNode.tagBindSource || 'component'}
                onChange={(event) => mutateSelected((node) => {
                  const { tagBindSource: ignored, ...rest } = node;
                  return { ...rest, tagBind: '', ...(event.target.value === 'project' ? { tagBindSource: 'project' } : {}) };
                })}>
                <option value="component">Component attributes</option>
                <option value="project">Project attributes</option>
              </select>
            </label>
            <label style={fieldStyle}>
              Bind tag key
              <input
                style={inputStyle}
                list={selectedNode.tagBindSource === 'project' ? 'caweb-element-project-keys' : 'caweb-element-bind-keys'}
                value={selectedNode.tagBind || ''}
                onChange={(e) =>
                  mutateSelected((n) => ({ ...n, tagBind: e.target.value }))
                }
                placeholder="titleHeadingLevel"
              />
            </label>
            {tagBindKey && (
              <label style={fieldStyle}>
                Bound tag value (`{tagBindKey}`)
                <input
                  style={inputStyle}
                  value={String(boundTagArgValue ?? '')}
                  readOnly
                  placeholder={selectedNode.tag}
                />
                <small>Rendered tag: &lt;{resolvedSelectedTag}&gt;</small>
                <small>{selectedNode.tagBindSource === 'project' ? 'Project values are read-only.' : 'Read-only here. Change the value in Controls.'}</small>
              </label>
            )}
            {bindingError && <small style={errorTextStyle}>{bindingError}</small>}
            <label style={fieldStyle}>
              Metadata attribute key
              <input
                style={inputStyle}
                list="caweb-element-bind-keys"
                value={selectedNode.metadataBind || ''}
                onChange={(e) => mutateSelected((node) => ({ ...node, metadataBind: e.target.value }))}
                placeholder="image"
              />
              <small>Inherit classes, ID, and styles only. When empty, use the content binding's metadata.</small>
            </label>
            <details style={detailsStyle}>
              <summary style={detailsSummaryStyle}>
                attrs.classnames{classEntries.length + inheritedClasses.length ? ` (${classEntries.length + inheritedClasses.length})` : ''}
              </summary>
              <div style={extraAttrsListStyle}>
                {ATTRS_CLASSNAMES_DOCS.docsUrl && (
                  <a href={ATTRS_CLASSNAMES_DOCS.docsUrl} target="_blank" rel="noopener noreferrer">
                    {ATTRS_CLASSNAMES_DOCS.docsLabel?.trim() || 'Docs'}
                  </a>
                )}
                {inheritedClasses.length > 0 && (
                  <>
                    <small>Inherited from "{metadataKey}". {unbindMetadataHint} to remove these classes.</small>
                    <ClassnamesEditor
                      entries={inheritedClasses}
                      readOnly
                      defaultAttribute={metadataKey}
                      allowAttributeSelection={false}
                      staticPlaceholder="class-name"
                      validateEntry={(entry) => validateClassnames([entry])}
                    />
                  </>
                )}
                <ClassnamesEditor
                  key={selectedNode.id}
                  entries={classEntries}
                  onChange={(classnames) => mutateSelected((node) => ({
                    ...node, attrs: { ...node.attrs, classnames },
                  }))}
                  attributeKeys={scopedKeys}
                  projectKeys={projectKeys}
                  defaultAttribute={selectedNode.classBind || selectedNode.bind}
                  defaultSource={selectedNode.classBind ? selectedNode.classBindSource : selectedNode.bindSource}
                  repeatScope={repeatScope}
                  validateEntry={(entry) => validateElementClassnames([entry], selectedNode.classBind, selectedNode.bind, scopedKeys, projectAttributes, selectedNode.bindSource, selectedNode.classBindSource)}
                />
                {(selectedNode.classBind || classEntries.some((entry) => entry && typeof entry === 'object' && !entry.attr)) && (
                  <label style={fieldStyle}>
                    Default class rule attribute
                    <select
                      style={inputStyle}
                      value={selectedNode.classBind ? `${selectedNode.classBindSource === 'project' ? 'project' : 'component'}:${selectedNode.classBind}` : ''}
                      onChange={(e) => {
                        const value = e.target.value;
                        mutateSelected((node) => ({
                          ...node,
                          classBind: value ? value.slice(value.indexOf(':') + 1) : '',
                          classBindSource: value.startsWith('project:') ? 'project' : undefined,
                        }));
                      }}
                    >
                      <option value="">Use content binding (if set)</option>
                      {selectedNode.classBind && !(selectedNode.classBindSource === 'project' ? projectKeys : scopedKeys).includes(selectedNode.classBind) && (
                        <option value={`${selectedNode.classBindSource === 'project' ? 'project' : 'component'}:${selectedNode.classBind}`}>{selectedNode.classBind} (not in attributes)</option>
                      )}
                      {scopedKeys.map((key) => <option key={`component:${key}`} value={`component:${key}`}>{key}</option>)}
                      {projectKeys.map((key) => <option key={`project:${key}`} value={`project:${key}`}>{key} (read-only)</option>)}
                    </select>
                  </label>
                )}
              </div>
            </details>
            <label style={fieldStyle}>
              attrs.id
              <input
                style={inputStyle}
                value={inheritedId || selectedNode.attrs?.id || ''}
                readOnly={Boolean(inheritedId)}
                onChange={inheritedId ? undefined : (e) =>
                  mutateSelected((n) => ({
                    ...n,
                    attrs: { ...n.attrs, id: e.target.value },
                  }))
                }
                placeholder="panel-header"
              />
              {inheritedId && <small>Inherited from "{metadataKey}". {unbindMetadataHint} to edit the ID.</small>}
            </label>
            <label style={fieldStyle}>
              Content binding source
              <select style={inputStyle} value={selectedNode.bindSource || 'component'}
                onChange={(event) => mutateSelected((node) => {
                  const { bindSource: ignored, ...rest } = node;
                  return { ...rest, bind: '', ...(event.target.value === 'project' ? { bindSource: 'project' } : {}) };
                })}>
                <option value="component">Component attributes</option>
                <option value="project">Project attributes</option>
              </select>
            </label>
            <label style={fieldStyle}>
              Bind attribute key
              <input
                style={inputStyle}
                list={selectedNode.bindSource === 'project' ? 'caweb-element-project-keys' : 'caweb-element-bind-keys'}
                value={selectedNode.bind || ''}
                onChange={(e) =>
                  mutateSelected((n) => ({ ...n, bind: e.target.value }))
                }
                placeholder="heading"
              />
              <datalist id="caweb-element-bind-keys">
                {scopedKeys.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
              <datalist id="caweb-element-project-keys">
                {projectKeys.map((key) => <option key={key} value={key} />)}
              </datalist>
            </label>
            {boundKey && !itemField(boundKey) && (
              <label style={fieldStyle}>
                {selectedNode.bindSource === 'project' ? 'Bound project value' : 'Bound Control value'} (`{boundKey}`)
                <input
                  style={inputStyle}
                  value={boundArgValue ?? ''}
                  readOnly={selectedNode.bindSource === 'project'}
                  onChange={selectedNode.bindSource === 'project' ? undefined : (e) => updateStoryArgs({ [boundKey]: e.target.value })}
                  placeholder={selectedNode.text || `Synced with Controls.${boundKey}`}
                />
                {resolvedBoundText && (
                  <small>Rendered text: {resolvedBoundText}</small>
                )}
              </label>
            )}
            <label style={fieldStyle}>
              Inner text (fallback when unbound or empty)
              <input
                style={inputStyle}
                value={selectedNode.text ?? ''}
                onChange={(e) =>
                  mutateSelected((n) => ({ ...n, text: e.target.value }))
                }
                placeholder="Optional text or {{attrKey}}"
              />
            </label>
            {Object.keys(inheritedStyle).length > 0 && (
              <label style={fieldStyle}>
                Inherited attrs.style (`{metadataKey}`)
                <textarea
                  style={monoTextareaStyle}
                  rows={2}
                  value={JSON.stringify(inheritedStyle, null, 2)}
                  readOnly
                />
                <small>{unbindMetadataHint} to remove these styles. Local styles can override individual properties.</small>
              </label>
            )}
            <label style={fieldStyle}>
              attrs.style (JSON object)
              <textarea
                style={monoTextareaStyle}
                rows={2}
                value={styleDraft}
                placeholder={'{"background-color":"blue"}'}
                onBlur={() => {
                  if (!selectedStyleError) setStyleDraft(JSON.stringify(selectedNode.attrs?.style || {}, null, 2));
                }}
                onChange={(e) => {
                  const raw = e.target.value;
                  setStyleDraft(raw);
                  try {
                    const parsed = JSON.parse(raw || '{}');
                    const error = validateStyle(parsed, scopedKeys, projectAttributes);
                    if (!error) {
                      setStyleError('');
                      mutateSelected((n) => ({
                        ...n,
                        attrs: { ...n.attrs, style: parsed },
                      }));
                    } else {
                      setStyleError(error);
                    }
                  } catch (error) {
                    setStyleError(`Invalid style JSON: ${error.message}`);
                  }
                }}
              />
              <small>Use plain values, {'{{attributeName}}'} bindings, or conditional rules with value and a single condition, all (AND), or any (OR) group. Unmatched rules omit the property.</small>
              {selectedStyleError && <small style={errorTextStyle}>{selectedStyleError}</small>}
            </label>
            <details style={detailsStyle}>
              <summary style={detailsSummaryStyle}>
                Extra HTML attributes
                {htmlAttrEntries.length ? ` (${htmlAttrEntries.length})` : ''}
              </summary>
              <div style={extraAttrsListStyle}>
                <datalist id={htmlAttrsListId}>
                  {htmlAttrSuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>

                {htmlAttrEntries.map(([attrName, attrVal], idx) => {
                  const nameError = validateHtmlAttrName(attrName);
                  const conditional = Boolean(attrVal && typeof attrVal === 'object' && !Array.isArray(attrVal));
                  const valueError = validateHtmlAttrValue(attrVal, scopedKeys, projectAttributes);
                  /** Update a single HTML attribute while retaining its current name. */
                  const updateValue = (value) => mutateSelected((node) => {
                    const entries = Object.entries(node.htmlAttrs || {});
                    entries[idx] = [attrName, value];
                    return { ...node, htmlAttrs: Object.fromEntries(entries) };
                  });
                  return (
                    <div key={idx} style={extraAttrItemStyle}>
                      <div style={extraAttrRowStyle}>
                        <input
                          style={extraAttrNameInputStyle(Boolean(nameError))}
                          list={htmlAttrsListId}
                          value={attrName}
                          placeholder="aria-label"
                          onChange={(e) => {
                            const nextKey = e.target.value;
                            mutateSelected((n) => {
                              const entries = Object.entries(n.htmlAttrs || {});
                              entries[idx] = [nextKey, attrVal];
                              return { ...n, htmlAttrs: Object.fromEntries(entries) };
                            });
                          }}
                        />
                        <input
                          style={extraAttrValueInputStyle}
                          value={String((conditional ? attrVal.value : attrVal) ?? '')}
                          placeholder="value or {{attrKey}}"
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            updateValue(conditional ? { ...attrVal, value: nextVal } : nextVal);
                          }}
                        />
                        <button
                          type="button"
                          title="Remove attribute"
                          onClick={() => {
                            mutateSelected((n) => {
                              const entries = Object.entries(n.htmlAttrs || {});
                              entries.splice(idx, 1);
                              return { ...n, htmlAttrs: Object.fromEntries(entries) };
                            });
                          }}
                        >
                          ×
                        </button>
                      </div>
                      {nameError && <small style={errorTextStyle}>{nameError}</small>}
                      <label style={fieldStyle}>
                        Attribute visibility
                        <select style={inputStyle} value={conditional ? 'conditional' : 'always'}
                          onChange={(event) => updateValue(event.target.value === 'conditional'
                            ? { attr: '', when: true, value: attrVal ?? '' }
                            : attrVal.value)}>
                          <option value="always">Always</option>
                          <option value="conditional">Conditional</option>
                        </select>
                      </label>
                      {conditional && (
                        <ConditionsEditor rule={attrVal} prefix="Condition" valuePrefix=""
                          attributeKeys={scopedKeys} projectKeys={projectKeys} repeatScope={repeatScope}
                          onChange={updateValue} />
                      )}
                      {valueError && <small style={errorTextStyle}>{valueError}</small>}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    mutateSelected((n) => ({
                      ...n,
                      htmlAttrs: { ...(n.htmlAttrs || {}), '': '' },
                    }));
                  }}
                >
                  + Add attribute
                </button>
              </div>
            </details>
              </>
            )}
          </fieldset>
        )}

        <fieldset style={previewPaneStyle(isWide)}>
          <legend style={legendStyle}>Generated Output Preview</legend>
          <div style={previewTabsStyle}>
            <button
              type="button"
              onClick={() => setPreviewMode('html')}
              style={previewTabButtonStyle(previewMode === 'html')}
            >
              {slug}.html
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('jsx')}
              style={previewTabButtonStyle(previewMode === 'jsx')}
            >
              {slug}.jsx
            </button>
          </div>
          <pre style={previewPreStyle}>
            {previewMode === 'jsx'
              ? previewOrError(() => previewJsx(slug, previewElements, attributesMap, storyArgs || {}, projectAttributes, references))
              : previewOrError(() => previewHtml(previewElements, storyArgs || {}, 0, attributesMap, true, projectAttributes, references))}
          </pre>
        </fieldset>
      </div>
    </form>
  );
}

addons.register(ADDON_ID, (api) => {
  registerNestedControls(api, addons.getChannel());
  addons.add(PANEL_ID, {
    type: types.PANEL,
    title: builderConfig.panel?.title || 'Element Builder',
    render: ({ active }) => (active ? <BuilderTarget><ElementBuilderPanel active={active} /></BuilderTarget> : null),
  });
});

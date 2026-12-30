// .storybook/addons/element-builder/livePreviewDecorator.jsx
import React from 'react';
import { addons, useEffect, useState } from 'storybook/preview-api';
import { evaluateClassnames } from '../../utils/classnameRules.js';
import { matchesVisibility } from '../../utils/conditions.js';
import { interpolateWithArgs, resolveLiveHtmlAttrs } from './treeModel.js';
import { getMetadataBindingKey, resolveTagName } from './enforcement.js';
import { projectAttribute, reactStyleObject } from '../../utils/interpolation.js';
import { withInnerText } from '../../utils/elementContent.js';
import { nestedProjectValues, nestedProps } from '../../utils/nestedComponents.js';
import { itemContent, itemField, repeatItems, repeatProjectItems, scopedValue } from '../../utils/itemBindings.js';
import { LIVE_PREVIEW_EVENT, LIVE_PREVIEW_CLEAR_EVENT, LIVE_PREVIEW_READY_EVENT } from '../shared/events.js';

export { LIVE_PREVIEW_EVENT, LIVE_PREVIEW_CLEAR_EVENT, LIVE_PREVIEW_READY_EVENT } from '../shared/events.js';

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const nestedModules = new Map();

/** Reuse lazy component imports between draft renders. */
function nestedModule(url) {
  if (!nestedModules.has(url)) {
    nestedModules.set(url, React.lazy(() => import(/* webpackIgnore: true */ /* @vite-ignore */ url)));
  }
  return nestedModules.get(url);
}

/** Display asynchronous component import failures in the draft preview. */
class NestedPreviewBoundary extends React.Component {
  /** Initialize the boundary's import error state. */
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  /** Retain an error raised while loading or rendering a nested component. */
  static getDerivedStateFromError(error) {
    return { error };
  }

  /** Retry a failed preview when the draft's values change. */
  componentDidUpdate(previousProps) {
    if (this.state.error && (previousProps.values !== this.props.values || previousProps.project !== this.props.project)) {
      this.setState({ error: null });
    }
  }

  /** Show the error or the referenced component. */
  render() {
    return this.state.error
      ? <div role="alert">Nested component preview error: {this.state.error.message}</div>
      : this.props.children;
  }
}

/** Render one element-tree node as a live React element. */
function renderLiveNode(node, attributes = {}, values = {}, key = 'root', isRoot = false, project = {}, references = []) {
  if (node.repeat) {
    const { repeat, ...template } = node;
    const items = node.repeatSource === 'project' ? repeatProjectItems(project, repeat) : repeatItems(values, repeat);
    return items.map((item, index) =>
      renderLiveNode(template, attributes, { ...values, item }, `${key}-${index}`, isRoot, project, references));
  }
  if (node.visibility && !matchesVisibility(node.visibility, values, project)) return null;
  if (node.component) {
    const ref = references.find((item) => item.id === node.id);
    if (!ref?.moduleUrl) throw new Error(`Missing nested component reference: ${node.component}`);
    const Component = nestedModule(ref.moduleUrl);
    return <NestedPreviewBoundary key={`${key}-${ref.moduleUrl}`} values={values} project={project}>
      <React.Suspense fallback={<span>Loading component...</span>}>
        <Component {...nestedProps(values, node.id, node.bindings, nestedProjectValues(node.bindings, project))} />
      </React.Suspense>
    </NestedPreviewBoundary>;
  }
  const tagBindKey =
    typeof node.tagBind === 'string' && node.tagBind.trim()
      ? node.tagBind.trim()
      : '';
  const tag = resolveTagName(
    node.tag,
    tagBindKey ? (node.tagBindSource === 'project' ? projectAttribute(tagBindKey, project) : values[tagBindKey]) : undefined
  );
  const attrs = node.attrs || {};
  const bindKey = typeof node.bind === 'string' && node.bind.trim() ? node.bind.trim() : '';
  const metadataKey = getMetadataBindingKey(node);
  const boundDef = metadataKey && attributes[metadataKey] ? attributes[metadataKey] : null;
  const rootAttrs =
    isRoot && attributes.attrs && typeof attributes.attrs === 'object'
      ? attributes.attrs
      : null;

  const classes = [
    ...evaluateClassnames(rootAttrs?.classnames, values, null, { project }),
    ...evaluateClassnames(attrs.classnames, values, node.classBind?.trim() || bindKey || null, {
      project, defaultSource: node.classBind?.trim() ? node.classBindSource : node.bindSource,
    }),
    ...evaluateClassnames(boundDef?.attrs?.classnames, values, metadataKey || null, { project }),
  ];

  if (isRoot) {
    if (values.className) {
      classes.push(values.className);
    }
  }

  const props = { key, ...resolveLiveHtmlAttrs(node.htmlAttrs, values, project) };
  const className = classes.filter(Boolean).join(' ');
  if (className) {
    props.className = className;
  }

  const rawId = boundDef?.attrs?.id || attrs.id || rootAttrs?.id || '';
  const resolvedId = interpolateWithArgs(rawId, values, project);
  if (resolvedId) {
    props.id = resolvedId;
  }

  const mergedStyle = {
    ...(rootAttrs?.style || {}),
    ...(boundDef?.attrs?.style || {}),
    ...(attrs.style || {}),
  };
  const style = reactStyleObject(mergedStyle, values, project);
  if (Object.keys(style).length > 0) props.style = style;
  // React clears declarations but leaves style="" on an existing DOM node.
  props.ref = (element) => {
    if (element?.getAttribute('style') === '') element.removeAttribute('style');
  };

  if (VOID_TAGS.has(tag)) {
    return React.createElement(tag, props);
  }

  const children = Array.isArray(node.children) ? node.children : [];
  const text = interpolateWithArgs(typeof node.text === 'string' ? node.text : '', values, project);
  const boundValue = bindKey ? (node.bindSource === 'project'
    ? String(projectAttribute(bindKey, project)) : scopedValue(values, bindKey)) : undefined;
  const inner = withInnerText(node, children.map((child, idx) =>
    renderLiveNode(child, attributes, values, child.id || `${key}-${idx}`, false, project, references)),
    bindKey ? (itemField(bindKey) ? itemContent(values, bindKey, text) : boundValue || text) : text || undefined);

  return React.createElement(tag, props, ...inner);
}

/** Display the active element-builder draft in the Storybook preview iframe. */
export function elementBuilderPreviewDecorator(Story, context) {
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    const channel = addons.getChannel();

    const handlePreview = (payload) => {
      if (!payload || payload.storyId !== context.id) return;
      setDraft(payload);
    };

    const handleClear = (payload) => {
      if (payload?.storyId && payload.storyId !== context.id) return;
      // A second mounted builder must not clear another builder's draft.
      setDraft((current) => !payload?.ownerId || current?.ownerId === payload.ownerId ? null : current);
    };

    channel.on(LIVE_PREVIEW_EVENT, handlePreview);
    channel.on(LIVE_PREVIEW_CLEAR_EVENT, handleClear);
    // Request the current draft after an iframe reload, which can miss earlier events.
    channel.emit(LIVE_PREVIEW_READY_EVENT, { storyId: context.id });

    return () => {
      channel.off(LIVE_PREVIEW_EVENT, handlePreview);
      channel.off(LIVE_PREVIEW_CLEAR_EVENT, handleClear);
    };
  }, [context.id]);

  if (!draft || !Array.isArray(draft.elements)) {
    return <Story />;
  }

  const mergedValues = {
    ...(draft.args || {}),
    ...(context.args || {}),
  };

  /** Render the draft at the original component position inside story decorators. */
  const DraftComponent = (values) => {
    try {
      return <>{draft.elements.map((node, idx) =>
        renderLiveNode(node, draft.attributes || {}, { ...mergedValues, ...values },
          node.id || `live-${idx}`, idx === 0, draft.projectAttributes || {}, draft.references || []))}</>;
    } catch (error) {
      return <div role="alert">Element preview error: {error.message}</div>;
    }
  };
  return <Story originalStoryFn={(args) => <DraftComponent {...args} />} />;
}

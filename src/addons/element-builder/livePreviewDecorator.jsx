// .storybook/addons/element-builder/livePreviewDecorator.jsx
import React from 'react';
import { addons, useEffect, useState } from 'storybook/preview-api';
import { evaluateClassnames, matchesCondition } from '../../utils/classnameRules.js';
import { interpolateWithArgs, resolveLiveHtmlAttrs } from './treeModel.js';
import { getMetadataBindingKey, resolveTagName } from './enforcement.js';
import { reactStyleObject } from '../../utils/interpolation.js';
import { withInnerText } from '../../utils/elementContent.js';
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

/** Render one element-tree node as a live React element. */
function renderLiveNode(node, attributes = {}, values = {}, key = 'root', isRoot = false) {
  if (node.visibility && !matchesCondition(node.visibility, values)) return null;
  const tagBindKey =
    typeof node.tagBind === 'string' && node.tagBind.trim()
      ? node.tagBind.trim()
      : '';
  const tag = resolveTagName(
    node.tag,
    tagBindKey ? values[tagBindKey] : undefined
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
    ...evaluateClassnames(rootAttrs?.classnames, values),
    ...evaluateClassnames(attrs.classnames, values, node.classBind?.trim() || bindKey || null),
    ...evaluateClassnames(boundDef?.attrs?.classnames, values, metadataKey || null),
  ];

  if (isRoot) {
    if (values.className) {
      classes.push(values.className);
    }
  }

  const props = { key, ...resolveLiveHtmlAttrs(node.htmlAttrs, values) };
  const className = classes.filter(Boolean).join(' ');
  if (className) {
    props.className = className;
  }

  const rawId = boundDef?.attrs?.id || attrs.id || rootAttrs?.id || '';
  const resolvedId = interpolateWithArgs(rawId, values);
  if (resolvedId) {
    props.id = resolvedId;
  }

  const mergedStyle = {
    ...(rootAttrs?.style || {}),
    ...(boundDef?.attrs?.style || {}),
    ...(attrs.style || {}),
  };
  const style = reactStyleObject(mergedStyle, values);
  if (Object.keys(style).length > 0) props.style = style;
  // React clears declarations but leaves style="" on an existing DOM node.
  props.ref = (element) => {
    if (element?.getAttribute('style') === '') element.removeAttribute('style');
  };

  if (VOID_TAGS.has(tag)) {
    return React.createElement(tag, props);
  }

  const children = Array.isArray(node.children) ? node.children : [];
  const text = interpolateWithArgs(typeof node.text === 'string' ? node.text : '', values);
  const inner = withInnerText(node, children.map((child, idx) =>
    renderLiveNode(child, attributes, values, child.id || `${key}-${idx}`, false)),
    bindKey ? values[bindKey] || text : text || undefined);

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

  if (!draft || !Array.isArray(draft.elements) || draft.elements.length === 0) {
    return <Story />;
  }

  const mergedValues = {
    ...(draft.args || {}),
    ...(context.args || {}),
  };

  /** Render the draft at the original component position inside story decorators. */
  const DraftComponent = (values) => (
    <>
      {draft.elements.map((node, idx) =>
        renderLiveNode(
          node,
          draft.attributes || {},
          { ...mergedValues, ...values },
          node.id || `live-${idx}`,
          idx === 0
        )
      )}
    </>
  );
  return <Story component={DraftComponent} />;
}

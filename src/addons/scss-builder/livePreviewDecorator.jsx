import React from 'react';
import { addons, useEffect } from 'storybook/preview-api';
import { SCSS_PREVIEW_EVENT, SCSS_PREVIEW_CLEAR_EVENT, SCSS_PREVIEW_READY_EVENT } from '../shared/events.js';

/** Apply the active SCSS draft to the preview while preserving original stylesheets. */
export function scssBuilderPreviewDecorator(Story, context) {
  useEffect(() => {
    const channel = addons.getChannel();
    const options = globalThis.__CAWEB_STORYBOOK_OPTIONS__ ?? {};
    let style;
    const originals = new Map();
    let stylesheet;
    let owner;
    let activeEntry;

    /** Resolve Vite's injected stylesheet identifier to a normalized path. */
    const viteStylesheet = (node) => {
      const id = node.getAttribute('data-vite-dev-id');
      if (!id) return null;
      let pathname = id.split(/[?#]/, 1)[0];
      try {
        pathname = new URL(pathname, window.location.href).pathname;
      } catch {
        // Vite module IDs can also be filesystem paths rather than URLs.
      }
      try {
        return decodeURIComponent(pathname).replace(/\\/g, '/');
      } catch {
        return pathname.replace(/\\/g, '/');
      }
    };
    /** Match a style element to the target stylesheet by explicit or Vite metadata. */
    const matchesStylesheet = (node, target) => {
      const marked = node.getAttribute('data-caweb-stylesheet');
      if (marked) return marked === target;
      const loaded = viteStylesheet(node);
      const normalized = target.replace(/\\/g, '/').replace(/^\/+/, '');
      return loaded === `/${normalized}` || loaded?.endsWith(`/${normalized}`);
    };
    const isMainStylesheet = (node) => node.hasAttribute('data-caweb-main-styles') ||
      options.entry && matchesStylesheet(node, options.entry);
    const trackedStylesheets = () =>
      document.querySelectorAll('style[data-caweb-main-styles], style[data-caweb-stylesheet], style[data-vite-dev-id]');
    /** Prefer the last marked entry, which can temporarily override the default. */
    const currentEntry = () => {
      const entries = document.querySelectorAll('style[data-caweb-scss-entry]');
      return entries.length ? entries[entries.length - 1].getAttribute('data-caweb-scss-entry') : '';
    };

    /** Restore the media attributes changed while the draft was applied. */
    const restoreOriginals = () => {
      for (const [original, media] of originals) {
        if (media === null) original.removeAttribute('media');
        else original.setAttribute('media', media);
      }
      originals.clear();
    };
    /** Hide original target stylesheets and ensure the draft style remains last. */
    const applyStyles = () => {
      if (!style) return;
      for (const original of trackedStylesheets()) {
        if (!isMainStylesheet(original) && !matchesStylesheet(original, stylesheet)) continue;
        if (!originals.has(original)) originals.set(original, original.getAttribute('media'));
        original.setAttribute('media', 'not all');
      }
      if (document.head.lastElementChild !== style) document.head.append(style);
    };
    /** Clear only the draft owned by this story and builder instance. */
    const clear = (payload) => {
      if (payload?.storyId && payload.storyId !== context.id) return;
      if (payload?.ownerId && payload.ownerId !== owner) return;
      style?.remove();
      style = null;
      restoreOriginals();
      stylesheet = null;
      owner = null;
    };
    /** Apply a valid draft after confirming its target stylesheets exist. */
    const show = (payload) => {
      if (payload?.storyId !== context.id || typeof payload.css !== 'string') return;
      if (payload.entry !== undefined && payload.entry !== currentEntry()) return;
      if (typeof payload.stylesheet !== 'string' || !payload.stylesheet ||
          ![...trackedStylesheets()].some(isMainStylesheet)) {
        channel.emit(SCSS_PREVIEW_CLEAR_EVENT, {
          storyId: context.id,
          error: 'The SCSS preview target or main stylesheet was not found. Restart Storybook.',
        });
        return;
      }
      if (stylesheet !== payload.stylesheet) restoreOriginals();
      stylesheet = payload.stylesheet;
      if (!style) {
        style = document.createElement('style');
        style.setAttribute('data-caweb-scss-preview', '');
      }
      owner = payload.ownerId;
      style.textContent = payload.css;
      applyStyles();
    };
    /** Tell the manager which explicitly marked entry supplies the active palette. */
    const ready = (changed = false) => {
      const entry = currentEntry();
      const entryChanged = entry !== activeEntry;
      activeEntry = entry;
      channel.emit(SCSS_PREVIEW_READY_EVENT, { storyId: context.id, entry, changed: changed || entryChanged });
    };
    const observer = new MutationObserver((records) => {
      applyStyles();
      const changed = records.some((record) =>
        record.target.nodeType === 1 && record.target.hasAttribute('data-caweb-scss-entry') ||
        [...record.addedNodes, ...record.removedNodes].some((node) =>
          node.nodeType === 1 && node.hasAttribute('data-caweb-scss-entry')));
      if (changed) ready(true);
    });
    observer.observe(document.head, { childList: true, subtree: true, attributes: true,
      attributeFilter: ['data-caweb-scss-entry'] });
    const onReadyRequest = (payload) => {
      if (payload?.storyId === context.id && payload.request) ready();
    };
    channel.on(SCSS_PREVIEW_EVENT, show);
    channel.on(SCSS_PREVIEW_CLEAR_EVENT, clear);
    channel.on(SCSS_PREVIEW_READY_EVENT, onReadyRequest);
    ready();
    return () => {
      observer.disconnect();
      channel.off(SCSS_PREVIEW_EVENT, show);
      channel.off(SCSS_PREVIEW_CLEAR_EVENT, clear);
      channel.off(SCSS_PREVIEW_READY_EVENT, onReadyRequest);
      clear();
    };
  }, [context.id]);
  return <Story />;
}

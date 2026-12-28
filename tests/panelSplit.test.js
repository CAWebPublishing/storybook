import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseAsync, transformAsync } from '@babel/core';
import { CacheProvider, createCache } from 'storybook/theming/emotion';

const source = fs.readFileSync(new URL('../src/addons/panel-split/index.jsx', import.meta.url), 'utf8');

/** Extract and compile one panel helper with only its declared dependencies injected. */
async function loadFunction(name, dependencies = {}) {
  const ast = await parseAsync(source, { babelrc: false, configFile: false, presets: ['@babel/preset-react'] });
  const declaration = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === name);
  assert.ok(declaration, `Missing ${name}`);
  const { code } = await transformAsync(source.slice(declaration.start, declaration.end), {
    babelrc: false,
    configFile: false,
    presets: [['@babel/preset-react', { runtime: 'classic' }]],
  });
  return Function(...Object.keys(dependencies), `${code}; return ${name};`)(...Object.values(dependencies));
}

test('popout copies CSSOM rules along with regular styles and stylesheet links', async () => {
  const syncHeadStyles = await loadFunction('syncHeadStyles');
  const nodes = [
    { tagName: 'STYLE', textContent: '', sheet: { cssRules: [{ cssText: '.native { color: red; }' }] } },
    { tagName: 'STYLE', textContent: '.custom { color: blue; }', sheet: null },
    { tagName: 'LINK', href: '/manager.css' },
  ];
  const copied = [];
  let removed = false;
  const target = {
    head: {
      querySelectorAll: () => [{ remove: () => { removed = true; } }],
      appendChild: (node) => copied.push(node),
    },
    importNode: (node) => ({ ...node, setAttribute(name, value) { this[name] = value; } }),
  };

  syncHeadStyles({ head: { querySelectorAll: () => nodes } }, target);

  assert.equal(removed, true);
  assert.equal(copied[0].textContent, '.native { color: red; }');
  assert.equal(copied[1].textContent, '.custom { color: blue; }');
  assert.equal(copied[2].href, '/manager.css');
  assert.ok(copied.every((node) => node['data-caweb-copied-style'] === 'true'));
});

test('popout panels insert newly generated Emotion rules into the popup and clean them up', async () => {
  const previousDocument = globalThis.document;
  const popupHead = {
    children: [],
    insertBefore(node) { this.children.push(node); node.parentNode = this; },
    removeChild(node) { this.children.splice(this.children.indexOf(node), 1); node.parentNode = null; },
  };
  globalThis.document = {
    querySelectorAll: () => [],
    createTextNode: (text) => ({ text }),
    createElement: () => ({
      setAttribute() {},
      appendChild() {},
      sheet: {
        cssRules: [],
        insertRule(rule) { this.cssRules.push(rule); },
      },
    }),
  };

  try {
    const cache = createCache({ key: 'caweb-popout', container: popupHead });
    const popup = { addEventListener() {}, removeEventListener() {}, closed: false };
    const popout = { container: {}, popup, cache };
    const effects = [];
    let panelStyle = 'color:red;';
    const PaneHost = () => {
      const currentCache = React.useContext(CacheProvider._context);
      currentCache.insert('.native', { name: panelStyle, styles: panelStyle }, currentCache.sheet, true);
      return React.createElement('div', null, 'Native panel');
    };
    const PopoutManager = await loadFunction('PopoutManager', {
      React,
      CacheProvider,
      useStorybookApi: () => ({}),
      useRef: () => ({ current: null }),
      useState: (initial) => [initial === null ? popout : 'native', () => {}],
      useEffect: (effect) => effects.push(effect),
      readSavedSplit: () => ({}),
      getPopoutPanels: () => [{ id: 'native', entry: {} }],
      resolvePopoutSelection: (panels, selected) => panels.find((panel) => panel.id === selected)?.id || panels[0]?.id || selected,
      PANEL_ID: 'split',
      SplitContextMenu: () => null,
      PopoutTabs: PaneHost,
      panelRootStyle: {},
      createPortal: (element) => element,
      window: { setInterval: () => 1, clearInterval() {}, addEventListener() {}, removeEventListener() {} },
      POPOUT_POLL_MS: 300,
    });

    assert.match(renderToStaticMarkup(React.createElement(PopoutManager)), /Native panel/);
    panelStyle = 'color:blue;';
    renderToStaticMarkup(React.createElement(PopoutManager));
    assert.deepEqual(popupHead.children[0].sheet.cssRules, [
      '.native{color:red;}',
      '.native{color:blue;}',
    ]);

    const cleanup = effects[2]();
    cleanup();
    assert.equal(popupHead.children.length, 0);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('popout tabs use Storybook controls and keep all panel contents mounted', async () => {
  const PopoutTabs = await loadFunction('PopoutTabs', {
    React,
    Button: 'button',
    StatelessTabsView: 'tabs',
    StatelessTabList: 'tab-list',
    StatelessTab: 'tab',
    StatelessTabPanel: 'tab-panel',
    SplitViewPanel: 'split-view',
    PaneHost: 'pane-host',
    PANEL_ID: 'split',
  });
  const selected = [];
  let docked = false;
  const tabs = PopoutTabs({
    panels: [
      { id: 'controls', entry: { title: 'Controls' }, label: 'Controls' },
      { id: 'split', entry: { title: 'Split View' }, label: 'Split View' },
    ],
    selectedPanel: 'controls',
    onSelect: (id) => selected.push(id),
    onDockBack: () => { docked = true; },
  });
  const [list, contents] = tabs.props.children;
  assert.equal(tabs.props.selected, 'controls');
  assert.deepEqual(list.props.children.map((tab) => tab.props.name), ['controls', 'split']);
  assert.deepEqual(contents.map((panel) => panel.props.name), ['controls', 'split']);
  assert.equal(contents[0].props.children.type, 'pane-host');
  assert.equal(contents[1].props.children.type, 'split-view');
  tabs.props.onSelectionChange('split');
  tabs.props.tools.props.onClick();
  assert.deepEqual(selected, ['split']);
  assert.equal(docked, true);
});

test('popout includes a closed Split View while still filtering disabled panels', async () => {
  const split = { id: 'split', entry: { hidden: () => true }, label: 'Split View' };
  const getPopoutPanels = await loadFunction('getPopoutPanels', {
    getRegisteredPanels: ({ includeSplit }) => [
      ...(includeSplit ? [split] : []),
      { id: 'controls', entry: { paramKey: 'controls' } },
      { id: 'disabled', entry: { disabled: true } },
      { id: 'conditional', entry: { disabled: (parameters) => parameters.hideConditional } },
    ],
  });
  const panels = getPopoutPanels({ getCurrentStoryData: () => ({
    type: 'story', parameters: { controls: { disable: true }, hideConditional: true },
  }) });
  assert.deepEqual(panels, [split]);
});

test('popout follows the selected tab when docking or closing', async () => {
  for (const [closeVia, openFromPopup] of [
    ['button', false], ['button', true], ['window', false], ['window', true],
  ]) {
    const refs = [];
    const state = [null, ''];
    let refIndex;
    let stateIndex;
    let effects;
    let currentSplit = { open: !openFromPopup, leftId: 'controls', rightId: 'other', ratio: 50 };
    const selected = [];
    const listeners = {};
    const popup = {
      document: { head: {}, title: '' },
      addEventListener: (event, handler) => { listeners[event] = handler; },
      removeEventListener() {},
      focus() {},
      close() { this.closed = true; },
      closed: false,
    };
    const callbacks = {};
    const channel = {
      on: (event, callback) => { callbacks[event] = callback; },
      off() {},
      emit() {},
    };
    const api = { setSelectedPanel: (id) => selected.push(id) };
    const PopoutManager = await loadFunction('PopoutManager', {
      React,
      CacheProvider,
      useStorybookApi: () => api,
      useRef(initial) {
        const index = refIndex++;
        if (!refs[index]) refs[index] = { current: initial };
        return refs[index];
      },
      useState() {
        const index = stateIndex++;
        return [state[index], (value) => { state[index] = value; }];
      },
      useEffect: (effect) => effects.push(effect),
      addons: { getChannel: () => channel },
      OPEN_POPOUT_EVENT: 'open',
      OPEN_SPLIT_EVENT: 'open-split',
      PANEL_ID: 'split',
      PANEL_TITLE: 'Split View',
      POPOUT_SPLIT_WIDTH: 1280,
      POPOUT_SINGLE_WIDTH: 860,
      POPOUT_WINDOW_NAME: 'popup',
      POPOUT_HEIGHT: 800,
      POPOUT_POLL_MS: 300,
      readSavedSplit: () => currentSplit,
      writeSavedSplit: (value) => { currentSplit = value; },
      resolveTitleText: () => 'Split View',
      preparePopoutDocument: () => ({}),
      createCache: () => ({ sheet: { flush() {} } }),
      setDockedPanelVisible() {},
      getPopoutPanels: () => [
        { id: 'split', label: 'Split View', entry: {} },
        { id: 'controls', label: 'Controls', entry: {} },
      ],
      resolvePopoutSelection: (panels, selected) => panels.find((panel) => panel.id === selected)?.id || panels[0]?.id || selected,
      PopoutTabs: 'popout-tabs',
      SplitContextMenu: 'split-context-menu',
      panelRootStyle: {},
      popoutNoticeStyle: {},
      createPortal: (element) => element,
      window: {
        open: () => popup,
        setInterval: () => 1,
        clearInterval() {},
        addEventListener() {},
        removeEventListener() {},
      },
    });
    const render = () => {
      refIndex = 0;
      stateIndex = 0;
      effects = [];
      return PopoutManager();
    };

    assert.equal(render(), null);
    effects[1]();
    callbacks.open({ panelId: openFromPopup ? 'controls' : 'split', label: 'Panel' });
    assert.equal(currentSplit.open, false);
    let [contextMenu, tabs] = render().props.children.props.children;
    effects[2]();
    if (openFromPopup) {
      assert.deepEqual(tabs.props.panels.map((panel) => panel.id), ['split', 'controls']);
      tabs.props.onSelect('split');
      [contextMenu, tabs] = render().props.children.props.children;
      assert.equal(tabs.props.selectedPanel, 'split');
      assert.deepEqual(tabs.props.panels.map((panel) => panel.id), ['split', 'controls']);
      assert.equal(popup.document.title, 'Split View — Storybook');
      if (closeVia === 'button') {
        contextMenu.props.onDockBack('controls');
        assert.equal(selected.at(-1), 'controls');
        assert.equal(currentSplit.open, true);
        continue;
      }
    }
    tabs.props.onSelect('controls');
    [, tabs] = render().props.children.props.children;
    assert.equal(tabs.props.selectedPanel, 'controls');
    assert.equal(popup.document.title, 'Controls — Storybook');
    if (closeVia === 'button') tabs.props.onDockBack();
    else listeners.beforeunload();
    assert.equal(selected.at(-1), 'controls');
    assert.equal(currentSplit.open, true);
  }
});

test('panel context menu uses the correct document and opens splits in the same window', async () => {
  const matchPanelByTabButton = await loadFunction('matchPanelByTabButton');
  for (const popup of [false, true]) {
    const listeners = {};
    const body = {};
    const doc = {
      body,
      defaultView: { innerWidth: 500, innerHeight: 400 },
      addEventListener: (type, handler) => { listeners[type] = handler; },
      removeEventListener: (type, handler) => {
        assert.equal(listeners[type], handler);
        delete listeners[type];
      },
    };
    const panels = [
      { id: 'controls', label: 'Controls' },
      { id: 'other', label: 'Other' },
      { id: 'split', label: 'Split View' },
    ];
    let state = null;
    let effect;
    let portalTarget;
    let saved = { ratio: 50 };
    const emitted = [];
    const selected = [];
    const opened = [];
    const docked = [];
    const SplitContextMenu = await loadFunction('SplitContextMenu', {
      React,
      useStorybookApi: () => ({ setSelectedPanel: (id) => selected.push(id) }),
      useState: () => [state, (value) => { state = value; }],
      useEffect: (callback) => { effect = callback; },
      getRegisteredPanels: () => panels,
      matchPanelByTabButton,
      PANEL_ID: 'split',
      MENU_OFFSET_X: 235,
      MENU_ROW_HEIGHT: 32,
      MENU_BASE_HEIGHT: 56,
      contextMenuStyle: (x, y) => ({ left: x, top: y }),
      contextMenuHeaderStyle: {},
      contextMenuItemStyle: {},
      contextMenuDividerStyle: {},
      readSavedSplit: () => saved,
      writeSavedSplit: (next) => { saved = next; },
      addons: { getChannel: () => ({ emit: (...args) => emitted.push(args) }) },
      OPEN_SPLIT_EVENT: 'open-split',
      OPEN_POPOUT_EVENT: 'popout',
      createPortal: (element, target) => { portalTarget = target; return element; },
    });
    const props = {
      targetDocument: doc,
      ...(popup ? {
        onOpenSplit: (next) => opened.push(next),
        onDockBack: (id) => docked.push(id),
      } : {}),
    };
    assert.equal(SplitContextMenu(props), null);
    const cleanup = effect();
    let prevented = false;
    listeners.contextmenu({
      target: { closest: () => ({ getAttribute: () => '', textContent: 'Unrelated tab' }) },
      preventDefault: () => { prevented = true; },
    });
    assert.equal(prevented, false);
    const tab = {
      getAttribute: (name) => name === 'id' ? 'react-aria-tab-controls' : null,
      textContent: 'Controls 5',
    };
    const openMenu = () => listeners.contextmenu({
      target: { closest: () => tab },
      clientX: 490,
      clientY: 390,
      preventDefault: () => { prevented = true; },
    });
    openMenu();
    assert.equal(prevented, true);
    let menu = SplitContextMenu(props);
    assert.equal(portalTarget, body);
    assert.equal(menu.props.style.left, 265);
    const [header, , splitChoices] = menu.props.children;
    assert.equal(header.props.children, 'Controls');
    const choices = splitChoices.props.children[2];
    assert.equal(choices.length, 1);
    choices[0].props.onClick();
    assert.deepEqual(saved, { ratio: 50, open: true, leftId: 'controls', rightId: 'other' });
    assert.deepEqual(emitted[0], ['open-split', saved]);
    assert.deepEqual(selected, popup ? [] : ['split']);
    assert.deepEqual(opened, popup ? [saved] : []);
    assert.equal(state, null);

    openMenu();
    menu = SplitContextMenu(props);
    menu.props.children[1].props.onClick();
    if (popup) assert.deepEqual(docked, ['controls']);
    else assert.deepEqual(emitted[1], ['popout', { panelId: 'controls', label: 'Controls' }]);
    openMenu();
    listeners.keydown({ key: 'Escape' });
    assert.equal(state, null);
    cleanup();
    assert.deepEqual(listeners, {});
  }
});

test('popout filters unavailable panels and falls back when selection disappears', async () => {
  const panels = [
    { id: 'controls', entry: { paramKey: 'controls' } },
    { id: 'disabled', entry: { disabled: true } },
    { id: 'other', entry: {} },
  ];
  const getPopoutPanels = await loadFunction('getPopoutPanels', {
    getRegisteredPanels: () => panels,
  });
  const resolvePopoutSelection = await loadFunction('resolvePopoutSelection');
  const api = { getCurrentStoryData: () => ({ type: 'story', parameters: { controls: { disable: true } } }) };
  const available = getPopoutPanels(api, false);
  assert.deepEqual(available.map((panel) => panel.id), ['other']);
  assert.equal(resolvePopoutSelection(available, 'controls'), 'other');
  assert.equal(resolvePopoutSelection([], 'controls'), 'controls');
});

test('popout button follows the docking control and survives toolbar replacement', async () => {
  const placePopoutButton = await loadFunction('placePopoutButton');
  const makeNode = (name) => ({
    name,
    parentElement: null,
    get nextSibling() {
      const siblings = this.parentElement?.children || [];
      return siblings[siblings.indexOf(this) + 1] || null;
    },
    remove() {
      if (!this.parentElement) return;
      const siblings = this.parentElement.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    },
  });
  const makeToolbar = (...nodes) => {
    const toolbar = {
      children: [],
      insertBefore(node, before) {
        node.remove();
        const index = before ? this.children.indexOf(before) : this.children.length;
        this.children.splice(index, 0, node);
        node.parentElement = this;
      },
    };
    nodes.forEach((node) => toolbar.insertBefore(node, null));
    return toolbar;
  };
  const docking = makeNode('docking');
  const hide = makeNode('hide');
  const target = makeNode('popout');
  const desktop = makeToolbar(docking, hide);
  const desktopRoot = { querySelector: (selector) => selector.includes('Move addon') ? docking : null };

  placePopoutButton(target, desktopRoot);
  placePopoutButton(target, desktopRoot);
  assert.deepEqual(desktop.children.map((node) => node.name), ['docking', 'popout', 'hide']);

  const close = makeNode('close');
  const mobile = makeToolbar(close);
  placePopoutButton(target, { querySelector: (selector) => selector.includes('Close addon') ? close : null });
  assert.deepEqual(desktop.children.map((node) => node.name), ['docking', 'hide']);
  assert.deepEqual(mobile.children.map((node) => node.name), ['popout', 'close']);

  placePopoutButton(target, null);
  assert.deepEqual(mobile.children.map((node) => node.name), ['close']);
});

test('shared popout button opens the currently selected panel', async () => {
  let selected = 'controls';
  const emitted = [];
  const PanelPopoutButton = await loadFunction('PanelPopoutButton', {
    React,
    Button: 'button',
    useStorybookApi: () => ({ getSelectedPanel: () => selected }),
    useState: () => [{}, () => {}],
    useEffect: () => {},
    createPortal: (element) => element,
    getRegisteredPanels: () => [
      { id: 'controls', label: 'Controls' },
      { id: 'split', label: 'Split View' },
    ],
    addons: { getChannel: () => ({ emit: (...args) => emitted.push(args) }) },
    OPEN_POPOUT_EVENT: 'open-popout',
  });

  const button = PanelPopoutButton();
  assert.equal(button.props.ariaLabel, 'Pop out selected panel');
  button.props.onClick();
  selected = 'split';
  button.props.onClick();
  assert.deepEqual(emitted, [
    ['open-popout', { panelId: 'controls', label: 'Controls' }],
    ['open-popout', { panelId: 'split', label: 'Split View' }],
  ]);
});

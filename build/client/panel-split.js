// src/addons/panel-split/index.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, StatelessTab, StatelessTabList, StatelessTabPanel, StatelessTabsView } from "storybook/internal/components";
import { addons, types, useStorybookApi } from "storybook/manager-api";
import { CacheProvider, createCache } from "storybook/theming/emotion";

// src/addons/panel-split/builder.json
var builder_default = {
  panel: {
    title: "Split View",
    defaultLeftId: "caweb/attribute-builder/panel",
    defaultRightId: "caweb/element-builder/panel",
    defaultRatio: 50
  },
  resize: {
    minRatio: 20,
    maxRatio: 80,
    dividerWidth: 5
  },
  popout: {
    windowName: "caweb-storybook-panel-popout",
    singleWidth: 860,
    splitWidth: 1280,
    height: 820,
    pollIntervalMs: 300
  },
  contextMenu: {
    width: 225,
    edgePadding: 8,
    rowHeight: 32,
    baseHeight: 56
  },
  knownLabels: {
    "caweb/attribute-builder/panel": "Attribute Builder",
    "caweb/element-builder/panel": "Element Builder",
    "caweb/scss-builder/panel": "SCSS Builder",
    "storybook/controls/panel": "Controls",
    "storybook/actions/panel": "Actions",
    "storybook/interactions/panel": "Interactions",
    "caweb/panel-split/panel": "Split View"
  }
};

// src/addons/panel-split/styles.js
var EDGE_PADDING = builder_default.contextMenu?.edgePadding ?? 8;
var MENU_WIDTH = builder_default.contextMenu?.width ?? 225;
var DIVIDER_WIDTH = builder_default.resize?.dividerWidth ?? 5;
var contextMenuStyle = (x, y) => ({
  position: "fixed",
  top: Math.max(EDGE_PADDING, y),
  left: Math.max(EDGE_PADDING, x),
  zIndex: 99999,
  minWidth: MENU_WIDTH,
  maxHeight: `calc(100vh - ${EDGE_PADDING * 2}px)`,
  overflowY: "auto",
  boxSizing: "border-box",
  padding: 4,
  background: "#fff",
  border: "1px solid #c9d1d9",
  borderRadius: 6,
  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.14)",
  fontSize: 12
});
var contextMenuHeaderStyle = {
  padding: "4px 8px",
  fontSize: 11,
  fontWeight: 700,
  color: "#57606a",
  borderBottom: "1px solid #eaeef2",
  marginBottom: 4
};
var contextMenuItemStyle = {
  display: "block",
  width: "100%",
  textAlign: "left",
  padding: "6px 8px",
  border: "none",
  background: "transparent",
  borderRadius: 4,
  fontSize: 12,
  cursor: "pointer"
};
var contextMenuDividerStyle = {
  height: 1,
  background: "#eaeef2",
  margin: "4px 0"
};
var panelRootStyle = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  width: "100%",
  minWidth: 0,
  overflow: "hidden",
  background: "#fff"
};
var toolbarStyle = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  padding: "6px 10px",
  borderBottom: "1px solid #d9dee3",
  background: "#f6f8fa",
  fontSize: 12,
  flexShrink: 0
};
var toolbarSelectStyle = {
  padding: "2px 6px",
  fontSize: 12
};
var toolbarButtonStyle = {
  padding: "2px 7px",
  fontSize: 12,
  cursor: "pointer"
};
var panesRowStyle = {
  display: "flex",
  flex: "1 1 auto",
  minHeight: 0,
  minWidth: 0,
  overflow: "hidden"
};
var leftPaneStyle = (ratio) => ({
  width: `${ratio}%`,
  minWidth: 0,
  height: "100%",
  overflow: "auto"
});
var dividerStyle = {
  width: DIVIDER_WIDTH,
  flexShrink: 0,
  cursor: "col-resize",
  background: "#e1e6eb"
};
var rightPaneStyle = {
  flex: "1 1 0%",
  minWidth: 0,
  height: "100%",
  overflow: "auto"
};
var popoutNoticeStyle = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: 16,
  fontSize: 12,
  color: "#24292f"
};

// src/addons/panel-split/index.jsx
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var ADDON_ID = "caweb/panel-split";
var PANEL_ID = `${ADDON_ID}/panel`;
var OPEN_SPLIT_EVENT = `${ADDON_ID}/open`;
var OPEN_POPOUT_EVENT = `${ADDON_ID}/popout`;
var STORAGE_KEY = "caweb:panel-split:state";
var PANEL_TITLE = builder_default.panel?.title || "Split View";
var KNOWN_LABELS = builder_default.knownLabels || {};
var MIN_RATIO = builder_default.resize?.minRatio ?? 20;
var MAX_RATIO = builder_default.resize?.maxRatio ?? 80;
var POPOUT_WINDOW_NAME = builder_default.popout?.windowName || "caweb-storybook-panel-popout";
var POPOUT_SINGLE_WIDTH = builder_default.popout?.singleWidth ?? 860;
var POPOUT_SPLIT_WIDTH = builder_default.popout?.splitWidth ?? 1280;
var POPOUT_HEIGHT = builder_default.popout?.height ?? 820;
var POPOUT_POLL_MS = builder_default.popout?.pollIntervalMs ?? 300;
var MENU_OFFSET_X = (builder_default.contextMenu?.width ?? 225) + 10;
var MENU_ROW_HEIGHT = builder_default.contextMenu?.rowHeight ?? 32;
var MENU_BASE_HEIGHT = builder_default.contextMenu?.baseHeight ?? 56;
var DEFAULT_SPLIT = {
  open: false,
  leftId: builder_default.panel?.defaultLeftId || "caweb/attribute-builder/panel",
  rightId: builder_default.panel?.defaultRightId || "caweb/element-builder/panel",
  ratio: builder_default.panel?.defaultRatio ?? 50
};
function resolveTitleText(rawTitle, id, domLabel = "") {
  if (typeof rawTitle === "string" && rawTitle.trim()) {
    return rawTitle.trim();
  }
  if (domLabel && domLabel.trim()) {
    return domLabel.trim();
  }
  if (KNOWN_LABELS[id]) {
    return KNOWN_LABELS[id];
  }
  const parts = String(id || "").split("/").filter(Boolean);
  const raw = parts.length >= 2 ? parts[parts.length - 2] : id;
  return String(raw).replace(/[-_]+/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}
function getRegisteredPanels({ includeSplit = false } = {}) {
  const map = addons.getElements(types.PANEL) || {};
  return Object.entries(map).filter(([id]) => includeSplit || id !== PANEL_ID).map(([id, entry]) => ({
    id,
    entry,
    label: resolveTitleText(entry?.title, id)
  }));
}
function getPopoutPanels(api, includeSplit) {
  const story = api.getCurrentStoryData();
  const parameters = story?.parameters;
  return getRegisteredPanels({ includeSplit }).filter(({ entry }) => {
    if (story && story.type !== "story") return true;
    if (entry.paramKey && parameters?.[entry.paramKey]?.disable) return false;
    return entry.disabled !== true && !(typeof entry.disabled === "function" && entry.disabled(parameters));
  });
}
function resolvePopoutSelection(panels, selectedPanel) {
  return panels.find((panel) => panel.id === selectedPanel)?.id || panels[0]?.id || selectedPanel;
}
function matchPanelByTabButton(btn, panels) {
  const domId = btn.getAttribute("id") || "";
  const controls = btn.getAttribute("aria-controls") || "";
  const text = (btn.textContent || "").replace(/\d+$/, "").trim().toLowerCase();
  return panels.find(
    (p) => domId && domId.includes(p.id) || controls && controls.includes(p.id)
  ) || panels.find((p) => p.label.toLowerCase() === text) || null;
}
function readSavedSplit() {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || "null");
    if (parsed && typeof parsed.leftId === "string" && typeof parsed.rightId === "string") {
      return {
        ...DEFAULT_SPLIT,
        ...parsed,
        open: Boolean(parsed.open)
      };
    }
  } catch {
  }
  return { ...DEFAULT_SPLIT };
}
function writeSavedSplit(next) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
  }
}
function isDockedPanelVisible(api) {
  const layoutState = api.getLayoutState?.();
  if (typeof layoutState?.showPanel === "boolean") {
    return layoutState.showPanel;
  }
  const currentState = api.getCurrentState?.();
  if (typeof currentState?.layout?.showPanel === "boolean") {
    return currentState.layout.showPanel;
  }
  const el = document.getElementById("storybook-panel-root");
  if (!el || el.hidden) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}
function setDockedPanelVisible(api, visible) {
  if (typeof api.setOptions === "function") {
    api.setOptions({ showPanel: visible });
  }
  if (typeof api.togglePanel === "function" && isDockedPanelVisible(api) !== visible) {
    api.togglePanel(visible);
  }
}
function syncHeadStyles(sourceDoc, targetDoc) {
  targetDoc.head.querySelectorAll("[data-caweb-copied-style]").forEach((el) => el.remove());
  sourceDoc.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    const clone = targetDoc.importNode(node, true);
    if (node.tagName === "STYLE" && node.sheet?.cssRules.length) {
      clone.textContent = Array.from(node.sheet.cssRules, (rule) => rule.cssText).join("\n");
    }
    clone.setAttribute("data-caweb-copied-style", "true");
    targetDoc.head.appendChild(clone);
  });
}
function preparePopoutDocument(popup, titleText) {
  const doc = popup.document;
  doc.title = `${titleText} \u2014 Storybook`;
  doc.documentElement.style.height = "100%";
  doc.body.style.height = "100%";
  doc.body.style.margin = "0";
  doc.body.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  doc.body.style.background = "#fff";
  syncHeadStyles(document, doc);
  let root = doc.getElementById("caweb-panel-popout-root");
  if (!root) {
    root = doc.createElement("div");
    root.id = "caweb-panel-popout-root";
    root.style.height = "100%";
    root.style.width = "100%";
    doc.body.innerHTML = "";
    doc.body.appendChild(root);
  }
  return root;
}
function PaneHost({ entry, active }) {
  if (typeof entry?.render !== "function") {
    return null;
  }
  return entry.render({ active });
}
function placePopoutButton(container, root) {
  const positionButton = root?.querySelector('button[aria-label^="Move addon panel to "]');
  const closeButton = root?.querySelector('button[aria-label="Close addon panel"]');
  const anchor = positionButton || closeButton;
  if (!anchor?.parentElement) {
    container.remove();
    return;
  }
  const parent = anchor.parentElement;
  const before = positionButton ? anchor.nextSibling : anchor;
  if (container.parentElement !== parent || before !== container && container.nextSibling !== before) {
    parent.insertBefore(container, before);
  }
}
function PanelPopoutButton() {
  const api = useStorybookApi();
  const [container, setContainer] = useState(null);
  useEffect(() => {
    const target = document.createElement("span");
    target.style.display = "contents";
    const place = () => placePopoutButton(target, document.getElementById("storybook-panel-root"));
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
    place();
    setContainer(target);
    return () => {
      observer.disconnect();
      target.remove();
    };
  }, []);
  if (!container) return null;
  return createPortal(
    /* @__PURE__ */ jsx(
      Button,
      {
        padding: "small",
        variant: "ghost",
        ariaLabel: "Pop out selected panel",
        onClick: () => {
          const panelId = api.getSelectedPanel();
          const panel = getRegisteredPanels({ includeSplit: true }).find((item) => item.id === panelId);
          if (!panel) {
            console.error("Cannot pop out the selected Storybook panel:", panelId);
            return;
          }
          addons.getChannel().emit(OPEN_POPOUT_EVENT, { panelId, label: panel.label });
        },
        children: "\u2197"
      }
    ),
    container
  );
}
function SplitContextMenu({ targetDocument = document, onOpenSplit, onDockBack }) {
  const api = useStorybookApi();
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    const targetWindow = targetDocument.defaultView || window;
    const handleContextMenu = (e) => {
      const btn = e.target?.closest?.('button[role="tab"], [id^="tabbutton-"]');
      if (!btn) return;
      const allPanels = getRegisteredPanels({ includeSplit: true });
      const source = matchPanelByTabButton(btn, allPanels);
      if (!source) return;
      e.preventDefault();
      const targets = source.id === PANEL_ID ? [] : allPanels.filter((p) => p.id !== PANEL_ID && p.id !== source.id);
      const itemCount = targets.length + 1;
      setMenu({
        x: Math.min(e.clientX, targetWindow.innerWidth - MENU_OFFSET_X),
        y: Math.min(
          e.clientY,
          targetWindow.innerHeight - (itemCount * MENU_ROW_HEIGHT + MENU_BASE_HEIGHT)
        ),
        source,
        targets
      });
    };
    const closeMenu = () => setMenu(null);
    const handleKeyDown = (e) => {
      if (e.key === "Escape") closeMenu();
    };
    targetDocument.addEventListener("contextmenu", handleContextMenu);
    targetDocument.addEventListener("click", closeMenu);
    targetDocument.addEventListener("keydown", handleKeyDown);
    return () => {
      targetDocument.removeEventListener("contextmenu", handleContextMenu);
      targetDocument.removeEventListener("click", closeMenu);
      targetDocument.removeEventListener("keydown", handleKeyDown);
    };
  }, [targetDocument]);
  if (!menu) return null;
  return createPortal(
    /* @__PURE__ */ jsxs(
      "div",
      {
        role: "menu",
        onClick: (e) => e.stopPropagation(),
        style: contextMenuStyle(menu.x, menu.y),
        children: [
          /* @__PURE__ */ jsx("div", { style: contextMenuHeaderStyle, children: menu.source.label }),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              role: "menuitem",
              onClick: () => {
                if (onDockBack) {
                  onDockBack(menu.source.id);
                } else {
                  addons.getChannel().emit(OPEN_POPOUT_EVENT, {
                    panelId: menu.source.id,
                    label: menu.source.label
                  });
                }
                setMenu(null);
              },
              style: contextMenuItemStyle,
              children: onDockBack ? `\u2199 Dock \u201C${menu.source.label}\u201D` : `\u2197 Pop out \u201C${menu.source.label}\u201D`
            }
          ),
          menu.targets.length > 0 && /* @__PURE__ */ jsxs(Fragment, { children: [
            /* @__PURE__ */ jsx("div", { style: contextMenuDividerStyle }),
            /* @__PURE__ */ jsx("div", { style: contextMenuHeaderStyle, children: "Split with\u2026" }),
            menu.targets.map((target) => /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                role: "menuitem",
                onClick: () => {
                  const current = readSavedSplit();
                  const next = {
                    ...current,
                    open: true,
                    leftId: menu.source.id,
                    rightId: target.id
                  };
                  writeSavedSplit(next);
                  addons.getChannel().emit(OPEN_SPLIT_EVENT, next);
                  if (onOpenSplit) onOpenSplit(next);
                  else api.setSelectedPanel(PANEL_ID);
                  setMenu(null);
                },
                style: contextMenuItemStyle,
                children: target.label
              },
              target.id
            ))
          ] })
        ]
      }
    ),
    targetDocument.body
  );
}
function PopoutTabs({ panels, selectedPanel, onSelect, onDockBack }) {
  return /* @__PURE__ */ jsxs(
    StatelessTabsView,
    {
      selected: selectedPanel,
      onSelectionChange: onSelect,
      tools: /* @__PURE__ */ jsx(Button, { padding: "small", variant: "ghost", ariaLabel: "Dock back", onClick: onDockBack, children: "\u2199" }),
      children: [
        /* @__PURE__ */ jsx(StatelessTabList, { "aria-label": "Available addons", children: panels.map(({ id, entry, label }) => /* @__PURE__ */ jsx(StatelessTab, { name: id, children: typeof entry.title === "function" ? React.createElement(entry.title) : entry.title || label }, id)) }),
        panels.map(({ id, entry }) => /* @__PURE__ */ jsx(StatelessTabPanel, { name: id, hasScrollbar: false, children: id === PANEL_ID ? /* @__PURE__ */ jsx(SplitViewPanel, { active: true, isPopout: true, onRequestClose: onDockBack }) : /* @__PURE__ */ jsx(PaneHost, { entry, active: true }) }, id))
      ]
    }
  );
}
function PopoutManager() {
  const api = useStorybookApi();
  const popupRef = useRef(null);
  const activePopoutRef = useRef(null);
  const openedSplitInPopoutRef = useRef(false);
  const didEnsurePanelOnBootRef = useRef(false);
  const [popout, setPopout] = useState(null);
  const [selectedPanel, setSelectedPanel] = useState("");
  useEffect(() => {
    if (didEnsurePanelOnBootRef.current) return;
    didEnsurePanelOnBootRef.current = true;
    const frameId = window.requestAnimationFrame(() => {
      setDockedPanelVisible(api, true);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [api]);
  const restoreDocked = (targetPanelId, restoreSplit) => {
    setDockedPanelVisible(api, true);
    if (restoreSplit || targetPanelId === PANEL_ID) {
      const next = { ...readSavedSplit(), open: true };
      writeSavedSplit(next);
      addons.getChannel().emit(OPEN_SPLIT_EVENT, next);
    }
    if (targetPanelId) api.setSelectedPanel(targetPanelId);
  };
  useEffect(() => {
    const channel = addons.getChannel();
    const handleOpenPopout = ({ panelId, label }) => {
      if (!panelId) return;
      const width = panelId === PANEL_ID ? POPOUT_SPLIT_WIDTH : POPOUT_SINGLE_WIDTH;
      const popup = window.open(
        "",
        POPOUT_WINDOW_NAME,
        `popup=yes,width=${width},height=${POPOUT_HEIGHT},resizable=yes,scrollbars=yes`
      );
      if (!popup) return;
      const titleText = label || resolveTitleText(null, panelId);
      const container = preparePopoutDocument(popup, titleText);
      const cache = createCache({ key: "caweb-popout", container: popup.document.head });
      const currentSplit = readSavedSplit();
      const includeSplit = currentSplit.open || panelId === PANEL_ID;
      popupRef.current = popup;
      activePopoutRef.current = panelId;
      openedSplitInPopoutRef.current = false;
      setSelectedPanel(panelId);
      if (panelId === PANEL_ID) {
        const closedDocked = { ...currentSplit, open: false };
        writeSavedSplit(closedDocked);
        channel.emit(OPEN_SPLIT_EVENT, closedDocked);
        if (currentSplit.leftId) {
          api.setSelectedPanel(currentSplit.leftId);
        }
      }
      setDockedPanelVisible(api, false);
      setPopout({ container, popup, cache, includeSplit, restoreSplit: panelId === PANEL_ID });
      popup.focus();
    };
    channel.on(OPEN_POPOUT_EVENT, handleOpenPopout);
    return () => {
      channel.off(OPEN_POPOUT_EVENT, handleOpenPopout);
    };
  }, [api]);
  useEffect(() => {
    if (!popout?.popup) return void 0;
    const { popup } = popout;
    const cleanupClosed = () => {
      if (!activePopoutRef.current) return;
      const panelId = resolvePopoutSelection(
        getPopoutPanels(api, popout.includeSplit || openedSplitInPopoutRef.current),
        activePopoutRef.current
      );
      activePopoutRef.current = null;
      popupRef.current = null;
      setPopout(null);
      restoreDocked(panelId, popout.restoreSplit || openedSplitInPopoutRef.current);
    };
    const timer = window.setInterval(() => {
      if (popup.closed) {
        cleanupClosed();
      }
    }, POPOUT_POLL_MS);
    const handleMainUnload = () => {
      if (!popup.closed) {
        popup.close();
      }
    };
    popup.addEventListener("beforeunload", cleanupClosed);
    window.addEventListener("beforeunload", handleMainUnload);
    return () => {
      window.clearInterval(timer);
      popup.removeEventListener("beforeunload", cleanupClosed);
      window.removeEventListener("beforeunload", handleMainUnload);
      popout.cache.sheet.flush();
    };
  }, [popout]);
  if (!popout?.container) return null;
  const panels = getPopoutPanels(api, popout.includeSplit || openedSplitInPopoutRef.current);
  const visiblePanel = resolvePopoutSelection(panels, selectedPanel);
  const dockBack = () => {
    const targetPanelId = resolvePopoutSelection(panels, activePopoutRef.current);
    activePopoutRef.current = null;
    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.close();
    }
    popupRef.current = null;
    setPopout(null);
    restoreDocked(targetPanelId, popout.restoreSplit || openedSplitInPopoutRef.current);
  };
  const selectPanel = (panelId) => {
    const panel = panels.find((item) => item.id === panelId);
    if (!panel) {
      console.error("Cannot select unavailable Storybook panel:", panelId);
      return;
    }
    activePopoutRef.current = panelId;
    setSelectedPanel(panelId);
    popout.popup.document.title = `${panel.label} \u2014 Storybook`;
  };
  return createPortal(
    /* @__PURE__ */ jsx(CacheProvider, { value: popout.cache, children: /* @__PURE__ */ jsxs("div", { style: panelRootStyle, children: [
      /* @__PURE__ */ jsx(
        SplitContextMenu,
        {
          targetDocument: popout.popup.document,
          onOpenSplit: () => {
            activePopoutRef.current = PANEL_ID;
            openedSplitInPopoutRef.current = true;
            setSelectedPanel(PANEL_ID);
            popout.popup.document.title = `${PANEL_TITLE} \u2014 Storybook`;
          },
          onDockBack: (panelId) => {
            activePopoutRef.current = panelId;
            dockBack();
          }
        }
      ),
      panels.length > 0 ? /* @__PURE__ */ jsx(PopoutTabs, { panels, selectedPanel: visiblePanel, onSelect: selectPanel, onDockBack: dockBack }) : /* @__PURE__ */ jsxs("div", { style: popoutNoticeStyle, children: [
        "No panels are available.",
        /* @__PURE__ */ jsx(Button, { padding: "small", variant: "ghost", ariaLabel: "Dock back", onClick: dockBack, children: "\u2199" })
      ] })
    ] }) }),
    popout.container
  );
}
function SplitViewPanel({ active, isPopout = false, onRequestClose }) {
  const api = useStorybookApi();
  const [split, setSplit] = useState(readSavedSplit);
  const panels = useMemo(() => getRegisteredPanels(), []);
  useEffect(() => {
    writeSavedSplit(split);
  }, [split]);
  useEffect(() => {
    const channel = addons.getChannel();
    const handleOpen = (payload) => {
      setSplit((prev) => ({
        ...prev,
        open: payload?.open !== void 0 ? Boolean(payload.open) : true,
        leftId: payload?.leftId || prev.leftId,
        rightId: payload?.rightId || prev.rightId
      }));
    };
    channel.on(OPEN_SPLIT_EVENT, handleOpen);
    return () => {
      channel.off(OPEN_SPLIT_EVENT, handleOpen);
    };
  }, []);
  const leftPanel = panels.find((p) => p.id === split.leftId) || panels[0] || null;
  const rightPanel = panels.find((p) => p.id === split.rightId && p.id !== leftPanel?.id) || panels.find((p) => p.id !== leftPanel?.id) || null;
  const handleClose = () => {
    if (isPopout && onRequestClose) {
      onRequestClose();
      return;
    }
    const next = { ...split, open: false };
    writeSavedSplit(next);
    setSplit(next);
    addons.getChannel().emit(OPEN_SPLIT_EVENT, next);
    if (leftPanel?.id) {
      api.setSelectedPanel(leftPanel.id);
    }
  };
  const startResize = (e) => {
    e.preventDefault();
    const container = e.currentTarget.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const targetWin = container.ownerDocument?.defaultView || window;
    const onMove = (moveEvent) => {
      const pct = (moveEvent.clientX - rect.left) / rect.width * 100;
      const clamped = Math.min(MAX_RATIO, Math.max(MIN_RATIO, Math.round(pct)));
      setSplit((prev) => ({ ...prev, ratio: clamped }));
    };
    const onUp = () => {
      targetWin.removeEventListener("mousemove", onMove);
      targetWin.removeEventListener("mouseup", onUp);
    };
    targetWin.addEventListener("mousemove", onMove);
    targetWin.addEventListener("mouseup", onUp);
  };
  return /* @__PURE__ */ jsxs("div", { style: panelRootStyle, children: [
    /* @__PURE__ */ jsxs("div", { style: toolbarStyle, children: [
      /* @__PURE__ */ jsx(
        "select",
        {
          "aria-label": "Left split panel",
          value: leftPanel?.id || "",
          onChange: (e) => setSplit((prev) => ({ ...prev, leftId: e.target.value })),
          style: toolbarSelectStyle,
          children: panels.map((p) => /* @__PURE__ */ jsx("option", { value: p.id, children: p.label }, p.id))
        }
      ),
      /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          title: "Swap left and right panels",
          onClick: () => setSplit((prev) => ({
            ...prev,
            leftId: prev.rightId,
            rightId: prev.leftId
          })),
          style: toolbarButtonStyle,
          children: "\u21C4"
        }
      ),
      /* @__PURE__ */ jsx(
        "select",
        {
          "aria-label": "Right split panel",
          value: rightPanel?.id || "",
          onChange: (e) => setSplit((prev) => ({ ...prev, rightId: e.target.value })),
          style: toolbarSelectStyle,
          children: panels.map((p) => /* @__PURE__ */ jsx("option", { value: p.id, children: p.label }, p.id))
        }
      ),
      /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          title: isPopout ? "Close popout window" : "Close split view",
          "aria-label": isPopout ? "Close popout window" : "Close split view",
          onClick: handleClose,
          style: {
            ...toolbarButtonStyle,
            marginLeft: "auto"
          },
          children: "\xD7"
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("div", { style: panesRowStyle, children: [
      /* @__PURE__ */ jsx("div", { style: leftPaneStyle(split.ratio), children: leftPanel && /* @__PURE__ */ jsx(
        PaneHost,
        {
          entry: leftPanel.entry,
          active
        },
        `left-${leftPanel.id}`
      ) }),
      /* @__PURE__ */ jsx(
        "div",
        {
          role: "separator",
          "aria-orientation": "vertical",
          title: "Drag to resize split panes",
          onMouseDown: startResize,
          style: dividerStyle
        }
      ),
      /* @__PURE__ */ jsx("div", { style: rightPaneStyle, children: rightPanel && /* @__PURE__ */ jsx(
        PaneHost,
        {
          entry: rightPanel.entry,
          active
        },
        `right-${rightPanel.id}`
      ) })
    ] })
  ] });
}
addons.register(ADDON_ID, () => {
  addons.add(`${ADDON_ID}/context-menu`, {
    type: types.TOOLEXTRA,
    render: () => /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx(SplitContextMenu, {}),
      /* @__PURE__ */ jsx(PopoutManager, {}),
      /* @__PURE__ */ jsx(PanelPopoutButton, {})
    ] })
  });
  addons.add(PANEL_ID, {
    type: types.PANEL,
    title: PANEL_TITLE,
    hidden: () => !readSavedSplit().open,
    render: ({ active }) => active ? /* @__PURE__ */ jsx(SplitViewPanel, { active }) : null
  });
});

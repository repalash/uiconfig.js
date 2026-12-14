import { UiConfigMethods, equalsPrimitive, UiConfigRendererBase, undoCommandTypes } from "uiconfig.js";
import { getOrCall, setValueUndoCommand } from "ts-browser-helpers";
function setControlsDisabled(element, disabled, readOnly) {
  element.classList.toggle("ucp-disabled", disabled);
  element.querySelectorAll("input, select, textarea, button").forEach((el) => {
    const text = el.tagName === "TEXTAREA" || el.tagName === "INPUT" && ["text", "search", ""].includes(el.type);
    if (text) {
      el.disabled = disabled;
      el.readOnly = readOnly;
    } else el.disabled = disabled || readOnly;
  });
}
const uiConfigPanelStyles = (
  /* css */
  `
.ucp {
    --ucp-font: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    --ucp-font-size: 11px;
    --ucp-row-height: 24px;
    --ucp-row-gap: 4px;
    --ucp-pad-x: 8px;
    --ucp-label-width: 37%;
    --ucp-radius: 5px;
    --ucp-accent: #0d99ff;
    --ucp-knob: #ffffff;
    --ucp-bg: #ffffff;
    --ucp-fg: #1e1e1e;
    --ucp-label: #757575;
    --ucp-line: #e6e6e6;
    --ucp-input-bg: #f5f5f5;
    --ucp-input-bg-hover: #ededed;
    --ucp-input-bg-focus: #ffffff;
    --ucp-button-hover: #ebebeb;
    --ucp-button-active: #e3e3e3;
    --ucp-groove: #d9d9d9;
    --ucp-check-border: rgba(0, 0, 0, 0.5);
    --ucp-monitor-fg: #757575;
    --ucp-menu-shadow: 0 0 0 1px var(--ucp-line), 0 6px 20px rgba(0, 0, 0, 0.14);
    --ucp-shadow: 0 0 0 1px rgba(0, 0, 0, 0.06), 0 2px 10px rgba(0, 0, 0, 0.08);
    color-scheme: light;
    box-sizing: border-box;
    font: 400 var(--ucp-font-size)/1.25 var(--ucp-font);
    letter-spacing: 0.005em;
    color: var(--ucp-fg);
    background: var(--ucp-bg);
    border-radius: 8px;
    box-shadow: var(--ucp-shadow);
    -webkit-font-smoothing: antialiased;
}
.ucp.ucp-dark {
    --ucp-bg: #2c2c2c;
    --ucp-fg: #ffffff;
    --ucp-label: #b3b3b3;
    --ucp-line: #444444;
    --ucp-input-bg: #383838;
    --ucp-input-bg-hover: #404040;
    --ucp-input-bg-focus: #2c2c2c;
    --ucp-button-hover: #444444;
    --ucp-button-active: #4d4d4d;
    --ucp-groove: #555555;
    --ucp-check-border: rgba(255, 255, 255, 0.5);
    --ucp-monitor-fg: #b3b3b3;
    --ucp-menu-shadow: 0 0 0 1px var(--ucp-line), 0 6px 20px rgba(0, 0, 0, 0.4);
    --ucp-shadow: 0 0 0 1px rgba(0, 0, 0, 0.4), 0 2px 10px rgba(0, 0, 0, 0.3);
    color-scheme: dark;
}
.ucp *, .ucp *::before, .ucp *::after { box-sizing: border-box; }
.ucp [hidden] { display: none !important; }
.ucp :focus-visible { outline: 2px solid var(--ucp-accent); outline-offset: -1px; }

/* folders: a thin line above, the title on the left after a small chevron */
.ucp-folder { border-top: 1px solid var(--ucp-line); }
.ucp > .ucp-folder:first-child, .ucp-panel { border-top: 0; }
.ucp-head { position: relative; display: flex; align-items: center; }
.ucp-head-button {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 0; height: 36px; padding: 0 8px 0 30px;
    font: inherit; font-weight: 600; color: inherit; text-align: left; background: transparent; border: 0; cursor: pointer;
    position: relative; border-radius: var(--ucp-radius);
}
.ucp-head-button > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ucp-head-button::before {
    content: ""; position: absolute; left: 12px; top: 50%; width: 5px; height: 5px; margin-top: -4px;
    border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; opacity: 0.45;
    transform: rotate(-45deg); transition: transform 0.1s;
}
.ucp-head-button[aria-expanded="true"]::before { transform: translateY(1px) rotate(45deg); }
.ucp-head-button:hover::before { opacity: 0.9; }
.ucp-body { padding: 5px var(--ucp-pad-x) 6px; display: flex; flex-direction: column; gap: var(--ucp-row-gap); }
/* nested folders (in a folder, not in a panel): no line, a smaller, lighter title, no extra padding */
.ucp-folder:not(.ucp-panel) .ucp-folder { border-top: 0; margin-left: 4px; }
.ucp-folder:not(.ucp-panel) .ucp-folder > .ucp-head > .ucp-head-button { height: 28px; font-weight: 500; color: var(--ucp-label); }
.ucp-folder:not(.ucp-panel) .ucp-folder > .ucp-body { padding: 4px 0 0; }
/* the panel: the top-level title, like the title bar of a Tweakpane pane; its folders are full-width sections */
.ucp-panel > .ucp-head > .ucp-head-button { height: 44px; padding-left: 16px; }
.ucp-panel > .ucp-head > .ucp-head-button::before { display: none; }
.ucp-panel > .ucp-body { padding: 0 0 8px; }
.ucp-panel > .ucp-body > .ucp-folder + :not(.ucp-folder) { margin-top: 4px; }

/* the menu button of a folder header and its menu */
.ucp-menu-button {
    flex: none; width: 24px; height: 24px; margin-right: 4px; padding: 0; font: inherit; font-size: 14px; line-height: 1;
    color: var(--ucp-label); background: transparent; border: 0; border-radius: var(--ucp-radius); cursor: pointer;
}
.ucp-menu-button:hover, .ucp-menu-button[aria-expanded="true"] { background: var(--ucp-button-hover); color: var(--ucp-fg); }
.ucp-menu {
    position: absolute; right: 4px; top: calc(100% - 4px); z-index: 10; min-width: 140px; padding: 4px;
    display: flex; flex-direction: column; background: var(--ucp-bg); border-radius: 8px; box-shadow: var(--ucp-menu-shadow);
}
.ucp-menu-item {
    display: block; width: 100%; padding: 7px 10px; font: inherit; color: inherit; text-align: left; white-space: nowrap;
    background: transparent; border: 0; border-radius: var(--ucp-radius); cursor: pointer;
}
.ucp-menu-item:hover, .ucp-menu-item:focus-visible { background: var(--ucp-button-hover); outline: none; }
.ucp-menu-item:disabled { opacity: 0.5; cursor: default; }

/* tabs: a bar of buttons over the folders */
.ucp-tabs { display: flex; flex-direction: column; gap: var(--ucp-row-gap); }
.ucp-tabbar { display: flex; gap: 2px; padding: 2px; background: var(--ucp-input-bg); border-radius: var(--ucp-radius); }
.ucp-tab {
    flex: 1; min-width: 0; height: 22px; padding: 0 6px; font: inherit; font-weight: 500; color: var(--ucp-label);
    background: transparent; border: 0; border-radius: 4px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ucp-tab[aria-selected="true"] { color: var(--ucp-fg); background: var(--ucp-bg); box-shadow: 0 0 0 1px var(--ucp-line); }
.ucp-tabpanel { display: flex; flex-direction: column; gap: var(--ucp-row-gap); }

/* rows: the label on the left, the control on the right */
.ucp-row { display: flex; align-items: center; min-height: var(--ucp-row-height); padding: 0 8px; }
.ucp-label {
    flex: 0 0 var(--ucp-label-width); min-width: 0; padding: 0 8px 0 4px; color: var(--ucp-label); line-height: 1.25;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; user-select: none; -webkit-user-select: none;
}
.ucp-scrub { cursor: ew-resize; }
.ucp-control { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; }
.ucp-row-top { align-items: flex-start; }
.ucp-row-top > .ucp-label { padding-top: 6px; }

/* fields: 24px, a grey fill, a line on hover, the accent on focus */
.ucp-input, .ucp-select, .ucp-textarea {
    width: 100%; min-width: 0; height: var(--ucp-row-height); padding: 0 8px; margin: 0;
    font: inherit; color: var(--ucp-fg); background: var(--ucp-input-bg); border: 0; border-radius: var(--ucp-radius); outline: none;
}
.ucp-textarea { height: auto; padding: 5px 8px; resize: vertical; line-height: 1.4; }
.ucp-input:hover, .ucp-select:hover, .ucp-textarea:hover { box-shadow: inset 0 0 0 1px var(--ucp-line); }
.ucp-input:focus, .ucp-select:focus, .ucp-textarea:focus { background: var(--ucp-input-bg-focus); box-shadow: inset 0 0 0 1px var(--ucp-accent); }
.ucp-input:read-only:not(:focus), .ucp-textarea:read-only:not(:focus) { box-shadow: none; }
.ucp-select {
    appearance: none; -webkit-appearance: none; padding-right: 20px; cursor: pointer;
    background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%);
    background-position: calc(100% - 11px) 50%, calc(100% - 7px) 50%; background-size: 4px 4px; background-repeat: no-repeat;
}
.ucp-number { flex: 1; }
.ucp-vec { display: flex; gap: 4px; flex: 1; min-width: 0; }
.ucp-vec > .ucp-input { flex: 1; padding: 0 6px; }

/* slider: a thin track, the filled part in the accent, a small white knob */
.ucp-slider { flex: 1.6; min-width: 0; height: var(--ucp-row-height); margin: 0; background: transparent; appearance: none; -webkit-appearance: none; cursor: pointer; --ucp-fill: 0%; }
.ucp-slider::-webkit-slider-runnable-track { height: 2px; border-radius: 1px; background: linear-gradient(to right, var(--ucp-accent) var(--ucp-fill), var(--ucp-groove) var(--ucp-fill)); }
.ucp-slider::-moz-range-track { height: 2px; border-radius: 1px; background: linear-gradient(to right, var(--ucp-accent) var(--ucp-fill), var(--ucp-groove) var(--ucp-fill)); }
.ucp-slider::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; margin-top: -5px; border: 0; border-radius: 50%; background: var(--ucp-knob); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.25); }
.ucp-slider::-moz-range-thumb { width: 12px; height: 12px; border: 0; border-radius: 50%; background: var(--ucp-knob); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.25); }
.ucp-slider:hover::-webkit-slider-thumb, .ucp-slider:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 1px var(--ucp-accent), 0 1px 3px rgba(0, 0, 0, 0.25); }
.ucp-slider:focus-visible { outline: none; }
.ucp-slider + .ucp-input { flex: 1; }

/* checkbox: a 14px square, filled with the accent when on; toggle: a small switch */
.ucp-check {
    appearance: none; -webkit-appearance: none; flex: none; width: 14px; height: 14px; margin: 0 0 0 1px; border-radius: 3px;
    background: transparent; box-shadow: inset 0 0 0 1px var(--ucp-check-border); cursor: pointer; display: grid; place-content: center;
}
.ucp-check:checked { background: var(--ucp-accent); box-shadow: none; }
.ucp-check:checked::after {
    content: ""; width: 7px; height: 4px; margin-top: -2px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg);
}
.ucp-check:focus-visible { outline: 2px solid var(--ucp-accent); outline-offset: 1px; }
.ucp-toggle { width: 26px; height: 14px; border-radius: 7px; background: var(--ucp-groove); box-shadow: none; display: block; position: relative; }
.ucp-toggle::after { content: ""; position: absolute; left: 2px; top: 2px; width: 10px; height: 10px; border-radius: 50%; background: var(--ucp-knob); transition: left 0.1s; }
.ucp-toggle:checked { background: var(--ucp-accent); }
.ucp-toggle:checked::after { left: 14px; top: 2px; width: 10px; height: 10px; margin: 0; border: 0; transform: none; }

/* buttons: outlined, 24px */
.ucp-button {
    width: 100%; height: var(--ucp-row-height); padding: 0 8px; font: inherit; font-weight: 500; color: var(--ucp-fg);
    background: transparent; border: 0; border-radius: var(--ucp-radius); box-shadow: inset 0 0 0 1px var(--ucp-line); cursor: pointer;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ucp-button:hover { background: var(--ucp-button-hover); }
.ucp-button:active { background: var(--ucp-button-active); }
.ucp-button[aria-busy="true"] { cursor: progress; opacity: 0.6; }

/* colour: a swatch over the native picker, and the hex code */
.ucp-swatch { position: relative; flex: none; width: var(--ucp-row-height); height: var(--ucp-row-height); border-radius: var(--ucp-radius); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.1); overflow: hidden; }
.ucp-swatch > input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; padding: 0; }
.ucp-swatch:focus-within { outline: 2px solid var(--ucp-accent); outline-offset: 1px; }

.ucp-monitor { flex: 1; min-width: 0; min-height: var(--ucp-row-height); padding: 5px 8px; color: var(--ucp-monitor-fg); background: var(--ucp-input-bg); border-radius: var(--ucp-radius); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ucp-separator { height: 1px; margin: 2px 0; background: var(--ucp-line); border: 0; }
.ucp-image { display: block; width: 100%; max-height: 96px; object-fit: contain; border-radius: var(--ucp-radius); background: var(--ucp-input-bg); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.1); }
.ucp-image-empty { height: 48px; display: grid; place-content: center; color: var(--ucp-label); }

.ucp-disabled { opacity: 0.5; }
.ucp-disabled .ucp-scrub { cursor: default; }
`
);
const isColorLike = (v) => !!v && typeof v === "object" && !!v.isColor;
const isVectorLike = (v) => !!v && typeof v === "object" && (Array.isArray(v) ? v.length > 0 && v.length <= 4 && v.every((n) => typeof n === "number") : typeof v.x === "number" && typeof v.y === "number");
function labelOf(c) {
  const label = getOrCall(c.label, c);
  if (label !== void 0 && label !== null && label !== "") return String(label);
  const key = UiConfigMethods.GetBinding(c)[1];
  return key === "" || key === void 0 ? "" : String(key).replace(/([a-z])([A-Z])/g, "$1 $2");
}
function hasTag(c, tag) {
  const tags = c.tags;
  return Array.isArray(tags) ? tags.includes(tag) : tags === tag;
}
function colorText(v) {
  if (isColorLike(v)) return "#" + v.getHexString();
  if (typeof v === "number") return "#" + (v & 16777215).toString(16).padStart(6, "0");
  return v === void 0 || v === null ? "" : String(v);
}
function fmt(v) {
  return typeof v === "number" ? String(+v.toPrecision(12)) : v === void 0 || v === null ? "" : String(v);
}
function fmtStep(v, step) {
  if (typeof v !== "number" || !step || !isFinite(v)) return fmt(v);
  const decimals = Math.min(10, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
  return v.toFixed(decimals);
}
function valueText(v) {
  if (v === void 0 || v === null) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(+v.toPrecision(4));
  if (isColorLike(v)) return colorText(v);
  if (typeof v === "object" && isVectorLike(v)) {
    const parts = Array.isArray(v) ? v : ["x", "y", "z", "w"].filter((a) => typeof v[a] === "number").map((a) => v[a]);
    return parts.map(valueText).join(", ");
  }
  return String(v);
}
function isIntegerName(name) {
  return /segment|count|sides|detail|points|tubular|radial|steps/i.test(name);
}
function h(doc, tag, className) {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  return el;
}
function openMenu(anchor, host, items, onClose) {
  const doc = anchor.ownerDocument;
  const menu = h(doc, "div", "ucp-menu");
  menu.setAttribute("role", "menu");
  if (anchor.id) menu.setAttribute("aria-labelledby", anchor.id);
  const buttons = items.map((item) => {
    const b = h(doc, "button", "ucp-menu-item");
    b.type = "button";
    b.setAttribute("role", "menuitem");
    b.tabIndex = -1;
    b.textContent = item.label;
    b.disabled = !!item.disabled;
    b.addEventListener("click", () => {
      close();
      item.run();
    });
    menu.appendChild(b);
    return b;
  });
  const enabled = () => buttons.filter((b) => !b.disabled);
  const move = (d) => {
    const list = enabled();
    if (!list.length) return;
    const i = list.indexOf(doc.activeElement);
    const next = d === "first" ? 0 : d === "last" ? list.length - 1 : (i + d + list.length) % list.length;
    list[next].focus();
  };
  const onKey = (e) => {
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "Home") move("first");
    else if (e.key === "End") move("last");
    else if (e.key === "Escape") {
      close();
      anchor.focus();
    } else if (e.key === "Tab") {
      close();
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  const onDown = (e) => {
    const t = e.target;
    if (!menu.contains(t) && !anchor.contains(t)) close();
  };
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    menu.remove();
    anchor.setAttribute("aria-expanded", "false");
    doc.removeEventListener("pointerdown", onDown, true);
    onClose?.();
  };
  menu.addEventListener("keydown", onKey);
  doc.addEventListener("pointerdown", onDown, true);
  host.appendChild(menu);
  anchor.setAttribute("aria-expanded", "true");
  move("first");
  return close;
}
const CONTEXT_MENU_TAG = "context-menu";
const INLINE_TAG = "inline";
const isMenuButton = (c) => c.type === "button" && hasTag(c, CONTEXT_MENU_TAG) && !hasTag(c, INLINE_TAG);
const tabsOf = /* @__PURE__ */ new WeakMap();
const folderView = (ctx) => {
  const tabs = ctx.parentView && tabsOf.get(ctx.parentView);
  if (tabs) return tabPanelView(ctx, tabs);
  const doc = ctx.panel.element.ownerDocument;
  const c = ctx.config;
  const isPanel = ctx.type === "panel";
  const el = h(doc, "div", isPanel ? "ucp-folder ucp-panel" : "ucp-folder");
  const head = h(doc, "div", "ucp-head");
  const button = h(doc, "button", "ucp-head-button");
  button.type = "button";
  button.id = ctx.id + "-head";
  const title = h(doc, "span");
  title.textContent = ctx.label();
  button.appendChild(title);
  const body = h(doc, "div", "ucp-body");
  body.id = ctx.id + "-body";
  body.setAttribute("role", "group");
  body.setAttribute("aria-labelledby", button.id);
  button.setAttribute("aria-controls", body.id);
  head.appendChild(button);
  el.append(head, body);
  const show = (open) => {
    button.setAttribute("aria-expanded", String(open));
    body.hidden = !open;
    ctx.setOpen(open);
  };
  let expanded = !!(getOrCall(c.expanded) ?? isPanel);
  show(expanded);
  button.addEventListener("click", () => {
    show(!ctx.isOpen());
    c.onExpand?.(c);
  });
  let menuItems = [];
  let menuButton;
  let closeMenu;
  let disabled = false;
  const setMenu = (items) => {
    menuItems = items;
    const any = items.some((i) => !getOrCall(i.hidden));
    if (!any && !menuButton) return;
    if (!menuButton) {
      menuButton = h(doc, "button", "ucp-menu-button");
      menuButton.type = "button";
      menuButton.id = ctx.id + "-menu";
      menuButton.textContent = "⋮";
      menuButton.setAttribute("aria-haspopup", "menu");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Actions: " + ctx.label());
      menuButton.addEventListener("click", toggleMenu);
      menuButton.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" && !closeMenu) {
          e.preventDefault();
          toggleMenu();
        }
      });
      head.appendChild(menuButton);
    }
    menuButton.hidden = !any;
  };
  const toggleMenu = () => {
    if (closeMenu) return closeMenu();
    const items = menuItems.filter((i) => !getOrCall(i.hidden)).map((i) => ({
      label: labelOf(i),
      disabled: disabled || !!getOrCall(i.disabled) || !!getOrCall(i.readOnly),
      run: () => void ctx.click(void 0, i)
    }));
    closeMenu = openMenu(menuButton, head, items, () => closeMenu = void 0);
  };
  return {
    element: el,
    body,
    update() {
      if (typeof c.expanded === "function") {
        const e = !!c.expanded();
        if (e !== expanded) show(expanded = e);
      }
      if (!ctx.isOpen()) setMenu(ctx.children().filter(isMenuButton));
    },
    filterChildren(all) {
      const items = [];
      const rest = [];
      for (const ch of all) (isMenuButton(ch) ? items : rest).push(ch);
      setMenu(items);
      return rest;
    },
    setLabel(label) {
      title.textContent = label;
      menuButton?.setAttribute("aria-label", "Actions: " + label);
    },
    setDisabled(d) {
      disabled = d;
    },
    dispose() {
      closeMenu?.();
    }
  };
};
function tabPanelView(ctx, tabs) {
  const el = h(ctx.panel.element.ownerDocument, "div", "ucp-tabpanel");
  el.id = ctx.id;
  el.setAttribute("role", "tabpanel");
  el.hidden = true;
  tabs.register(ctx.config, el, ctx.setOpen);
  return { element: el, body: el, dispose: () => tabs.unregister(ctx.config) };
}
const tabsView = (ctx) => {
  const doc = ctx.panel.element.ownerDocument;
  const el = h(doc, "div", "ucp-tabs");
  const bar = h(doc, "div", "ucp-tabbar");
  bar.setAttribute("role", "tablist");
  bar.setAttribute("aria-label", ctx.label());
  const body = h(doc, "div");
  el.append(bar, body);
  const panels = /* @__PURE__ */ new Map();
  let tabs = [];
  let active;
  const select = (config, focus = false) => {
    active = config;
    for (const t of tabs) {
      const on = t.config === active;
      t.button.setAttribute("aria-selected", String(on));
      t.button.tabIndex = on ? 0 : -1;
      if (on && focus) t.button.focus();
    }
    for (const [c, p] of panels) {
      p.el.hidden = c !== active;
      p.setOpen(c === active);
    }
  };
  bar.addEventListener("keydown", (e) => {
    const i = tabs.findIndex((t) => t.config === active);
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d || i < 0) return;
    e.preventDefault();
    select(tabs[(i + d + tabs.length) % tabs.length].config, true);
  });
  const view = {
    element: el,
    body,
    childrenChanged(children) {
      bar.replaceChildren();
      tabs = children.map((config) => {
        const button = h(doc, "button", "ucp-tab");
        button.type = "button";
        button.setAttribute("role", "tab");
        const label = labelOf(config);
        button.textContent = label;
        const panel = panels.get(config);
        if (panel) {
          button.id = panel.el.id + "-tab";
          button.setAttribute("aria-controls", panel.el.id);
          panel.el.setAttribute("aria-labelledby", button.id);
        }
        button.addEventListener("click", () => select(config));
        bar.appendChild(button);
        return { config, button, label };
      });
      select(active && children.includes(active) ? active : children[0]);
    },
    update() {
      for (const t of tabs) {
        const label = labelOf(t.config);
        if (label !== t.label) t.button.textContent = t.label = label;
      }
    },
    setLabel(label) {
      bar.setAttribute("aria-label", label);
    }
  };
  tabsOf.set(view, {
    register(config, panel, setOpen) {
      panels.set(config, { el: panel, setOpen });
    },
    unregister(config) {
      panels.delete(config);
    }
  });
  ctx.setOpen(true);
  return view;
};
function labelled(ctx) {
  const { row, label, control } = ctx.row();
  label.textContent = ctx.label();
  return { row, label, control, setLabel: (l) => label.textContent = l };
}
function textField(ctx, id = ctx.id) {
  const input = h(ctx.panel.element.ownerDocument, "input", "ucp-input");
  input.type = "text";
  input.id = id;
  input.spellcheck = false;
  input.autocomplete = "off";
  return input;
}
const isFocused = (el) => el.ownerDocument.activeElement === el;
function isInteger(c, label) {
  const step = getOrCall(c.stepSize);
  if (typeof step === "number" && step >= 1 && Number.isInteger(step)) return true;
  return isIntegerName(String(getOrCall(c.property)?.[1] ?? label));
}
function numberKeys(input, step, get, set, show) {
  input.inputMode = "decimal";
  input.addEventListener("change", () => {
    const n = parseFloat(input.value);
    if (isFinite(n)) set(n, true);
    show();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const cur = parseFloat(input.value);
    const base = isFinite(cur) ? cur : get();
    set(base + (e.key === "ArrowUp" ? 1 : -1) * step() * (e.shiftKey ? 10 : 1), true);
    show();
  });
  input.addEventListener("blur", show);
}
function scrub(handle, ctx, get, perPixel, set) {
  handle.classList.add("ucp-scrub");
  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || ctx.isDisabled()) return;
    e.preventDefault();
    handle.setPointerCapture?.(e.pointerId);
    const x0 = e.clientX;
    const v0 = get();
    const step = perPixel(v0);
    let moved = false;
    let last = v0;
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - x0) < 2) return;
      moved = true;
      last = v0 + (ev.clientX - x0) * step * (ev.shiftKey ? 10 : 1);
      set(last, false);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      if (moved) set(last, true);
      else handle.ownerDocument.getElementById(handle.htmlFor)?.focus();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  });
}
const inputView = (ctx) => {
  const { row, control, setLabel } = labelled(ctx);
  const input = textField(ctx);
  if (ctx.config.placeholder) input.placeholder = ctx.config.placeholder;
  return textLike(ctx, row, control, input, setLabel);
};
const textareaView = (ctx) => {
  const { row, control, setLabel } = labelled(ctx);
  row.classList.add("ucp-row-top");
  const input = h(ctx.panel.element.ownerDocument, "textarea", "ucp-textarea");
  input.id = ctx.id;
  input.rows = ctx.config.rows ?? 3;
  if (ctx.config.placeholder) input.placeholder = ctx.config.placeholder;
  return textLike(ctx, row, control, input, setLabel);
};
function textLike(ctx, row, control, input, setLabel) {
  control.appendChild(input);
  input.addEventListener("input", () => {
    if (getOrCall(ctx.config.liveUpdate)) void ctx.set(input.value, false);
  });
  input.addEventListener("change", () => void ctx.set(input.value, true));
  let shown = {};
  const update = (force) => {
    const v = ctx.value();
    if (v === shown || !force && isFocused(input)) return;
    shown = v;
    input.value = v === void 0 || v === null ? "" : String(v);
  };
  input.addEventListener("blur", () => update(true));
  return { element: row, update, setLabel };
}
const numberView = (ctx) => numberLike(ctx, false);
const sliderView = (ctx) => numberLike(ctx, true);
function numberLike(ctx, slider) {
  const c = ctx.config;
  const { row, label, control, setLabel } = labelled(ctx);
  const input = textField(ctx);
  input.classList.add("ucp-number");
  const bounds = () => UiConfigMethods.GetBounds(c, !slider);
  const int = isInteger(c, ctx.label());
  const clamp = (n) => {
    const { min, max } = bounds();
    return Math.min(max, Math.max(min, int ? Math.round(n) : n));
  };
  const get = () => +ctx.value() || 0;
  let shown = {};
  let range;
  const update = (force) => {
    const v = ctx.value();
    if (v === shown) return;
    if (range) {
      const { min, max, step } = bounds();
      range.min = String(min);
      range.max = String(max);
      range.step = String(step);
      range.value = String(v);
      range.style.setProperty("--ucp-fill", (max > min ? Math.min(100, Math.max(0, (v - min) / (max - min) * 100)) : 0) + "%");
    }
    if (!force && isFocused(input)) return;
    shown = v;
    input.value = fmtStep(v, int ? 1 : getOrCall(c.stepSize) || (slider ? bounds().step : void 0));
  };
  const set = (n, last) => {
    void ctx.set(clamp(n), last);
    shown = {};
    update(true);
  };
  if (slider) {
    range = h(ctx.panel.element.ownerDocument, "input", "ucp-slider");
    range.type = "range";
    range.setAttribute("aria-label", ctx.label());
    range.addEventListener("input", () => set(+range.value, false));
    range.addEventListener("change", () => set(+range.value, true));
    control.appendChild(range);
  }
  control.appendChild(input);
  numberKeys(input, () => int ? Math.max(1, getOrCall(c.stepSize) || 1) : bounds().step, get, set, () => {
    shown = {};
    update(true);
  });
  scrub(label, ctx, get, (v) => {
    if (int) return 0.25;
    const step = getOrCall(c.stepSize);
    if (step) return step;
    const { min, max } = bounds();
    return Math.min(Math.max(1e-3, Math.abs(v) * 0.01 || 0.01), isFinite(max - min) ? (max - min) / 100 : Infinity);
  }, set);
  return {
    element: row,
    update,
    setLabel(l) {
      setLabel(l);
      range?.setAttribute("aria-label", l);
    }
  };
}
const checkboxView = (ctx) => {
  const { row, control, setLabel } = labelled(ctx);
  const input = h(ctx.panel.element.ownerDocument, "input", ctx.type === "toggle" ? "ucp-check ucp-toggle" : "ucp-check");
  input.type = "checkbox";
  input.id = ctx.id;
  if (ctx.type === "toggle") input.setAttribute("role", "switch");
  input.addEventListener("change", () => void ctx.set(input.checked));
  control.appendChild(input);
  let shown;
  return {
    element: row,
    setLabel,
    update() {
      const v = !!ctx.value();
      if (v !== shown) input.checked = shown = v;
    }
  };
};
const dropdownView = (ctx) => {
  const doc = ctx.panel.element.ownerDocument;
  const { row, control, setLabel } = labelled(ctx);
  const select = h(doc, "select", "ucp-select");
  select.id = ctx.id;
  control.appendChild(select);
  let optionConfigs = [];
  let values = [];
  let shown = -2;
  select.addEventListener("change", () => void ctx.set(values[+select.value]));
  return {
    element: row,
    setLabel,
    update() {
      const children = ctx.children();
      if (children.length !== optionConfigs.length || children.some((o, i2) => o !== optionConfigs[i2])) {
        optionConfigs = children;
        values = children.map((o) => o.value ?? getOrCall(o.label, o));
        select.replaceChildren(...children.map((o, i2) => Object.assign(doc.createElement("option"), { value: String(i2), textContent: String(getOrCall(o.label, o) ?? o.value) })));
        shown = -2;
      }
      const v = ctx.value();
      const i = values.findIndex((o) => o === v || equalsPrimitive(o, v));
      if (i !== shown) select.value = String(shown = i);
    }
  };
};
const colorView = (ctx) => {
  const doc = ctx.panel.element.ownerDocument;
  const { row, control, setLabel } = labelled(ctx);
  const swatch = h(doc, "span", "ucp-swatch");
  const picker = h(doc, "input");
  picker.type = "color";
  picker.setAttribute("aria-label", ctx.label() + " picker");
  swatch.appendChild(picker);
  const hex = textField(ctx);
  control.append(swatch, hex);
  const make = (css) => {
    const cur = ctx.value();
    if (isColorLike(cur)) return cur.clone().set(css);
    if (typeof cur === "number") return parseInt(css.slice(1), 16);
    return css;
  };
  picker.addEventListener("input", () => void ctx.set(make(picker.value), false));
  picker.addEventListener("change", () => void ctx.set(make(picker.value), true));
  hex.addEventListener("change", () => {
    let t = hex.value.trim();
    if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t)) {
      if (t[0] !== "#") t = "#" + t;
      if (t.length === 4) t = "#" + t[1] + t[1] + t[2] + t[2] + t[3] + t[3];
      void ctx.set(make(t));
    } else if (t && typeof ctx.value() !== "number") void ctx.set(make(t));
    shown = void 0;
    update(true);
  });
  let shown;
  const update = (force) => {
    const v = colorText(ctx.value());
    if (v === shown) return;
    swatch.style.background = v;
    if (/^#[0-9a-f]{6}$/i.test(v)) picker.value = v.toLowerCase();
    if (!force && isFocused(hex)) return;
    shown = v;
    hex.value = v;
  };
  return {
    element: row,
    update,
    setLabel(l) {
      setLabel(l);
      picker.setAttribute("aria-label", l + " picker");
    }
  };
};
const AXES = ["x", "y", "z", "w"];
const vecView = (ctx) => {
  const c = ctx.config;
  const doc = ctx.panel.element.ownerDocument;
  const { row, control, setLabel } = labelled(ctx);
  const v0 = ctx.value();
  const isArray = Array.isArray(v0);
  const n = /^vec([234])$/.exec(ctx.type)?.[1];
  const axes = isArray ? v0.map((_, i) => i) : v0 && typeof v0 === "object" ? AXES.filter((a) => typeof v0[a] === "number") : AXES.slice(0, n ? +n : 3);
  const wrap = h(doc, "div", "ucp-vec");
  control.appendChild(wrap);
  const bounds = () => UiConfigMethods.GetBounds(c, true);
  const shown = axes.map(() => ({}));
  const inputs = axes.map((a, i) => {
    const input = textField(ctx, i === 0 ? ctx.id : ctx.id + "-" + a);
    input.setAttribute("aria-label", ctx.label() + " " + (isArray ? a : String(a).toUpperCase()));
    wrap.appendChild(input);
    const set = (value) => {
      const { min, max } = bounds();
      const cur = ctx.value();
      const next = Math.min(max, Math.max(min, value));
      if (!cur || cur[a] === next) return;
      const v = Array.isArray(cur) ? [...cur] : typeof cur.clone === "function" ? cur.clone() : { ...cur };
      v[a] = next;
      void ctx.set(v);
    };
    numberKeys(input, () => bounds().step, () => +ctx.value()?.[a] || 0, set, () => {
      shown[i] = {};
      update(true);
    });
    return input;
  });
  const update = (force) => {
    const v = ctx.value();
    for (let i = 0; i < axes.length; i++) {
      const x = v?.[axes[i]];
      if (x === shown[i] || !force && isFocused(inputs[i])) continue;
      shown[i] = x;
      inputs[i].value = fmtStep(x, bounds().step);
    }
  };
  return {
    element: row,
    update,
    setLabel(l) {
      setLabel(l);
      inputs.forEach((input, i) => input.setAttribute("aria-label", l + " " + (isArray ? axes[i] : String(axes[i]).toUpperCase())));
    }
  };
};
const buttonView = (ctx) => {
  const doc = ctx.panel.element.ownerDocument;
  const row = h(doc, "div", "ucp-row");
  const button = h(doc, "button", "ucp-button");
  button.type = "button";
  button.id = ctx.id;
  button.textContent = ctx.label();
  row.appendChild(button);
  let busy = false;
  let disabled = false;
  button.addEventListener("click", (e) => {
    if (busy) return;
    busy = true;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    ctx.click(e).finally(() => {
      busy = false;
      button.disabled = disabled;
      button.removeAttribute("aria-busy");
    });
  });
  return {
    element: row,
    setLabel: (l) => button.textContent = l,
    setDisabled(d, ro) {
      disabled = d || ro;
      row.classList.toggle("ucp-disabled", d);
      button.disabled = busy || disabled;
    }
  };
};
const monitorView = (ctx) => {
  const { row, control, setLabel } = labelled(ctx);
  const out = h(ctx.panel.element.ownerDocument, "output", "ucp-monitor");
  out.id = ctx.id;
  control.appendChild(out);
  let shown = {};
  return {
    element: row,
    setLabel,
    update() {
      const v = ctx.value();
      if (v === shown && (v === null || typeof v !== "object")) return;
      shown = v;
      const t = valueText(v);
      if (out.textContent !== t) out.textContent = t;
    }
  };
};
const separatorView = (ctx) => {
  const el = h(ctx.panel.element.ownerDocument, "div", "ucp-separator");
  el.setAttribute("role", "separator");
  return { element: el };
};
const imageView = (ctx) => {
  const doc = ctx.panel.element.ownerDocument;
  const { row, control, setLabel } = labelled(ctx);
  row.classList.add("ucp-row-top");
  const slot = h(doc, "div");
  slot.style.flex = "1";
  slot.style.minWidth = "0";
  slot.id = ctx.id;
  slot.setAttribute("role", "img");
  slot.setAttribute("aria-label", ctx.label());
  control.appendChild(slot);
  let shown = {};
  return {
    element: row,
    setLabel(l) {
      setLabel(l);
      slot.setAttribute("aria-label", l);
    },
    update() {
      const v = ctx.value();
      if (v === shown) return;
      shown = v;
      const src = typeof v === "string" ? v : typeof v?.src === "string" && !(v instanceof HTMLImageElement) ? v.src : void 0;
      const drawable = typeof v === "object" && v && (v instanceof HTMLCanvasElement || v instanceof HTMLImageElement || typeof ImageBitmap !== "undefined" && v instanceof ImageBitmap);
      if (src) {
        const img = h(doc, "img", "ucp-image");
        img.alt = "";
        img.src = src;
        slot.replaceChildren(img);
      } else if (drawable) {
        const canvas = h(doc, "canvas", "ucp-image");
        const w = v.naturalWidth || v.width || 1;
        const hgt = v.naturalHeight || v.height || 1;
        const s = Math.min(1, 256 / Math.max(w, hgt));
        canvas.width = Math.max(1, Math.round(w * s));
        canvas.height = Math.max(1, Math.round(hgt * s));
        canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
        slot.replaceChildren(canvas);
      } else {
        const empty = h(doc, "div", "ucp-image ucp-image-empty");
        empty.textContent = "No image";
        slot.replaceChildren(empty);
      }
    }
  };
};
const builtinTypes = {
  folder: folderView,
  panel: folderView,
  tabs: tabsView,
  input: inputView,
  textarea: textareaView,
  number: numberView,
  slider: sliderView,
  checkbox: checkboxView,
  toggle: checkboxView,
  dropdown: dropdownView,
  color: colorView,
  vec: vecView,
  vec2: vecView,
  vec3: vecView,
  vec4: vecView,
  button: buttonView,
  monitor: monitorView,
  separator: separatorView,
  image: imageView
};
const FRAME_EVENTS = ["preFrame", "preRender", "postRender", "postFrame"];
const TYPE_ALIASES = { select: "dropdown", vector: "vec", text: "input", string: "input", boolean: "checkbox" };
const styledDocuments = /* @__PURE__ */ new WeakSet();
let uid = 0;
const _UiConfigPanel = class _UiConfigPanel extends UiConfigRendererBase {
  constructor(options = {}) {
    super(false, new PanelMethods(), options.undoManager ?? false);
    this._roots = [];
    this._nodes = /* @__PURE__ */ new Map();
    this._queue = /* @__PURE__ */ new Map();
    this._frame = null;
    this._timers = /* @__PURE__ */ new Set();
    this._stamp = 1;
    this._disposed = false;
    this.methods.attach(this);
    this.types = { ..._UiConfigPanel.Types };
    this._onError = options.onError;
    const doc = options.container?.ownerDocument ?? document;
    if (_UiConfigPanel.InjectStyles && !styledDocuments.has(doc)) {
      styledDocuments.add(doc);
      const style = doc.createElement("style");
      style.dataset.uiconfigPanel = "";
      style.textContent = uiConfigPanelStyles;
      doc.head.appendChild(style);
    }
    this.element = doc.createElement("div");
    this.element.className = "ucp";
    this.theme = options.theme ?? "light";
    options.container?.appendChild(this.element);
  }
  /** The colours of the panel; the `--ucp-*` CSS variables change them further */
  get theme() {
    return this.element.classList.contains("ucp-dark") ? "dark" : "light";
  }
  set theme(theme) {
    this.element.classList.toggle("ucp-dark", theme === "dark");
  }
  /** Draws a config at the end of the panel (a folder, a panel, or any field). A config can be added more than once. */
  appendChild(config) {
    if (this._disposed || !config) return;
    const node = this._createNode(config);
    this._roots.push(node);
    this.element.appendChild(node.el);
  }
  /** Removes the views of a config that {@link appendChild} added, with everything in them */
  removeChild(config) {
    this._roots = this._roots.filter((n) => {
      if (n.config !== config) return true;
      this._disposeNode(n, true);
      return false;
    });
  }
  /** Runs the queued refreshes now, instead of in the next animation frame (and the frame events that edits wait for) */
  flush() {
    if (this._frame !== null) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(this._frame);
      clearTimeout(this._frame);
      this._frame = null;
    }
    if (this._disposed) return;
    this._dispatchFrame();
    if (!this._queue.size) return;
    const queue = [...this._queue];
    this._queue.clear();
    this._stamp++;
    for (const [config, deep] of queue) this._refreshConfig(config, deep);
  }
  /**
   * Removes the panel: its element, the refresh listeners on the configs, the queued refreshes and timers. The
   * configs keep nothing of the panel.
   */
  dispose() {
    if (this._disposed) return;
    for (const n of this._roots) this._disposeNode(n, false);
    this._roots = [];
    this._dispatchFrame();
    this._disposed = true;
    if (this._frame !== null) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(this._frame);
      clearTimeout(this._frame);
      this._frame = null;
    }
    for (const t of this._timers) clearTimeout(t);
    this._timers.clear();
    this._queue.clear();
    this._nodes.clear();
    this.element.remove();
    this.element.replaceChildren();
    this.undoManager = void 0;
  }
  // region refresh
  /** The listener that this panel adds to `config.uiRefresh` (see `UiConfigRendererBase.addRefreshListener`) */
  _createRefreshListener(config) {
    return (deep = false, mode = "postFrame", delay = 0) => this._queueRefresh(config, !!deep, mode, delay);
  }
  /** `UiConfigRendererBase.addToRefreshQueue` (the base walks `uiRef`, which this panel does not set): this panel's queue */
  addToRefreshQueue(mode, config, deep, delay) {
    this._queueRefresh(config, deep, mode, delay);
  }
  _queueRefresh(config, deep, mode, delay) {
    if (this._disposed) return;
    if (delay > 0) {
      const t = setTimeout(() => {
        this._timers.delete(t);
        this._queueRefresh(config, deep, mode, 0);
      }, delay);
      this._timers.add(t);
      return;
    }
    if (mode === "immediate") {
      this._stamp++;
      this._refreshConfig(config, deep);
      return;
    }
    this._queue.set(config, deep || !!this._queue.get(config));
    this._requestFrame();
  }
  /** The base class refreshes through this (`refreshQueue`): a refresh of the views of a config, not deep */
  _refreshUiConfigObject(config) {
    this._stamp++;
    this._refreshConfig(config, false);
  }
  _requestFrame() {
    if (this._frame !== null || this._disposed) return;
    const run = () => {
      this._frame = null;
      this.flush();
    };
    this._frame = typeof requestAnimationFrame === "function" ? requestAnimationFrame(run) : setTimeout(run, 16);
  }
  _dispatchFrame() {
    for (const type of FRAME_EVENTS) this.dispatchEvent({ type });
  }
  /**
   * uiconfig.js waits for a frame event of the renderer for a `dispatchMode`: the panel asks for a frame then. A
   * disposed panel has no frames: the event is sent at once (an undo step that runs through this panel's methods).
   */
  addEventListener(type, listener) {
    super.addEventListener(type, listener);
    if (!FRAME_EVENTS.includes(type)) return;
    if (this._disposed) this.dispatchEvent({ type });
    else this._requestFrame();
  }
  /**
   * Removes the views of a config that {@link appendChild} added (`UiConfigRendererBase.disposeUiConfig` would clear
   * `uiRef` and `uiRefType` on the config, which this panel never sets)
   */
  disposeUiConfig(config) {
    if (config) this.removeChild(config);
  }
  _refreshConfig(config, deep) {
    const nodes = this._nodes.get(config);
    if (!nodes) return;
    for (const node of nodes) {
      if (this._isBlocked(node)) continue;
      this._refreshNode(node, deep);
    }
  }
  _isBlocked(node) {
    for (let p = node.parent; p; p = p.parent) if (!p.open || p.hidden) return true;
    return false;
  }
  /**
   * Refreshes a node once per round (see {@link Node.stamp}): `hidden`, then label, flags and value, then the children
   * of an open container (re-read and diffed), and deep, or when the flags of the container changed, their views.
   */
  _refreshNode(node, deep, force = false) {
    const s = this._stamp;
    const selfDone = node.stamp === s && !force;
    if (selfDone && (!deep || node.deepStamp === s)) return;
    let flags = false;
    if (!selfDone) {
      node.stamp = s;
      let hidden;
      try {
        hidden = !!getOrCall(node.config.hidden);
      } catch (e) {
        this._error(e, node.config);
        return;
      }
      if (hidden !== node.hidden) {
        node.hidden = hidden;
        if (!hidden && !node.view) {
          this._buildView(node);
          return;
        }
        if (node.view) node.view.element.hidden = hidden;
        if (!hidden) deep = true;
      }
      if (hidden || !node.view) return;
      flags = this._refreshSelf(node, force);
    } else if (node.hidden) return;
    if (!node.view?.body || !node.open || !node.kids) return;
    if (!selfDone) this._syncKids(node);
    if (deep || flags) {
      if (deep) node.deepStamp = s;
      for (const k of node.kids) this._refreshNode(k, deep, force);
    }
  }
  /** The label, flags and value of a view; returns whether disabled or readOnly changed */
  _refreshSelf(node, force) {
    const view = node.view;
    const c = node.config;
    try {
      const label = labelOf(c);
      if (label !== node.label) {
        node.label = label;
        view.setLabel?.(label);
      }
      const disabled = !!getOrCall(c.disabled) || !!node.parent?.disabled;
      const readOnly = !!getOrCall(c.readOnly);
      let changed = false;
      if (disabled !== node.disabled || readOnly !== node.readOnly) {
        node.disabled = disabled;
        node.readOnly = readOnly;
        changed = true;
        if (view.setDisabled) view.setDisabled(disabled, readOnly);
        else if (!view.body) setControlsDisabled(view.element, disabled, readOnly);
      }
      view.update?.(force);
      return changed;
    } catch (e) {
      this._error(e, c);
      return false;
    }
  }
  // endregion
  // region nodes
  _createNode(config, parent) {
    UiConfigMethods.InitUiConfig(config);
    if (parent) UiConfigMethods.SetupPropertyForwarding(config, parent.config);
    const node = {
      config,
      parent,
      parents: parent ? [...parent.parents, parent.config] : [],
      id: "ucp" + ++uid,
      el: this.element.ownerDocument.createComment(""),
      hidden: false,
      disabled: false,
      readOnly: false,
      open: false,
      stamp: this._stamp,
      deepStamp: 0
    };
    let nodes = this._nodes.get(config);
    if (!nodes) {
      nodes = /* @__PURE__ */ new Set();
      this._nodes.set(config, nodes);
      this.addRefreshListener(config);
    }
    nodes.add(node);
    try {
      node.hidden = !!getOrCall(config.hidden);
    } catch (e) {
      this._error(e, config);
    }
    if (!node.hidden) this._buildView(node);
    return node;
  }
  /** Makes the view of a node (the first time it shows), puts it in place of the placeholder, and fills it */
  _buildView(node) {
    const type = this._resolveType(node.config);
    const factory = this.types[type] ?? this.types.input;
    let view;
    try {
      view = factory(this._context(node, type));
    } catch (e) {
      this._error(e, node.config);
      return;
    }
    node.view = view;
    node.el.replaceWith(view.element);
    node.el = view.element;
    node.stamp = this._stamp;
    this._refreshSelf(node, true);
    if (view.body && node.open) this._buildKids(node);
  }
  _buildKids(node) {
    node.kids = [];
    node.kidConfigs = [];
    this._syncKids(node);
  }
  /** Re-reads the children of a container and adds, removes and orders their views by config identity */
  _syncKids(node) {
    const view = node.view;
    let next;
    try {
      next = UiConfigMethods.GetChildren(node.config);
      if (view.filterChildren) next = view.filterChildren(next);
    } catch (e) {
      this._error(e, node.config);
      return;
    }
    const prev = node.kidConfigs;
    if (next.length === prev.length && next.every((c, i) => c === prev[i])) return;
    const pool = /* @__PURE__ */ new Map();
    for (const k of node.kids) {
      const list = pool.get(k.config);
      if (list) list.push(k);
      else pool.set(k.config, [k]);
    }
    const kids = next.map((c) => pool.get(c)?.shift() ?? this._createNode(c, node));
    for (const list of pool.values()) for (const k of list) this._disposeNode(k, true);
    const body = view.body;
    let before = null;
    for (const k of kids) {
      const want = before ? before.nextSibling : body.firstChild;
      if (k.el !== want) body.insertBefore(k.el, want);
      before = k.el;
    }
    node.kids = kids;
    node.kidConfigs = next;
    view.childrenChanged?.(next);
  }
  /** @param detach - remove its element from the page (not needed for the nodes inside a node that is removed) */
  _disposeNode(node, detach) {
    if (node.kids) for (const k of node.kids) this._disposeNode(k, false);
    try {
      node.view?.dispose?.();
    } catch (e) {
      this._error(e, node.config);
    }
    if (detach) node.el.remove();
    const nodes = this._nodes.get(node.config);
    if (nodes) {
      nodes.delete(node);
      if (!nodes.size) {
        this._nodes.delete(node.config);
        this.removeRefreshListener(node.config);
      }
    }
    node.view = void 0;
    node.kids = void 0;
    node.parent = void 0;
  }
  /** Opens or closes the children of a container node: the first open builds them, a later one refreshes them */
  _setOpen(node, open) {
    if (node.open === open) return;
    node.open = open;
    if (!open || !node.view?.body) return;
    if (!node.kids) {
      this._buildKids(node);
      return;
    }
    this._stamp++;
    node.stamp = this._stamp;
    this._syncKids(node);
    for (const k of node.kids) this._refreshNode(k, true);
  }
  /**
   * The type of a config: its `type` (after aliases), `textarea` for an `input` with `rows`, and the type of the value
   * for an `input` or a type that the panel does not know, as `uiconfig.js/dom` does
   */
  _resolveType(c) {
    let t = String(getOrCall(c.type) ?? "input");
    t = TYPE_ALIASES[t] ?? t;
    if (t === "input" && (c.rows ?? 0) > 1) return "textarea";
    if (t !== "input" && this.types[t]) return t;
    const v = UiConfigMethods.GetRawValue(c);
    if (typeof v === "boolean") return "checkbox";
    if (typeof v === "number") return "number";
    if (t === "input" || typeof v === "string") return "input";
    if (isColorLike(v)) return "color";
    if (isVectorLike(v)) return "vec";
    return "monitor";
  }
  _context(node, type) {
    const c = node.config;
    const doc = this.element.ownerDocument;
    return {
      panel: this,
      config: c,
      type,
      parents: node.parents,
      parentView: node.parent?.view,
      id: node.id,
      label: () => node.label ??= labelOf(c),
      value: () => UiConfigMethods.GetRawValue(c),
      set: (value, last = true) => this._set(node, value, last),
      click: (event, child) => this._click(node, event, child),
      isDisabled: () => node.disabled || node.readOnly,
      setOpen: (open) => this._setOpen(node, open),
      isOpen: () => node.open,
      children: () => UiConfigMethods.GetChildren(c),
      row: () => {
        const row = doc.createElement("div");
        row.className = "ucp-row";
        const label = doc.createElement("label");
        label.className = "ucp-label";
        label.htmlFor = node.id;
        const control = doc.createElement("div");
        control.className = "ucp-control";
        row.append(label, control);
        return { row, label, control };
      }
    };
  }
  // endregion
  // region edits
  async _set(node, value, last) {
    const c = node.config;
    try {
      return await this.methods.setValue(c, value, { last }, false, true, node.parents);
    } catch (e) {
      this._error(e, c);
      return false;
    }
  }
  async _click(node, event, child) {
    const c = child ?? node.config;
    const parents = child ? [...node.parents, node.config] : node.parents;
    if (child) UiConfigMethods.InitUiConfig(child);
    try {
      await this.methods.clickButton(c, { args: event ? [event] : [] });
    } catch (e) {
      this._error(e, c);
      return;
    }
    bubbleChange(c, parents, { last: true });
    const folder = parents[parents.length - 1];
    folder?.uiRefresh?.(true, "postFrame");
  }
  _error(e, config) {
    if (this._onError) this._onError(e, config);
    else console.error("uiconfig-panel:", e, config);
  }
  // endregion
};
_UiConfigPanel.Types = { ...builtinTypes };
_UiConfigPanel.InjectStyles = true;
let UiConfigPanel = _UiConfigPanel;
class PanelMethods extends UiConfigMethods {
  constructor() {
    super(null);
  }
  attach(renderer) {
    this._renderer = renderer;
  }
  async setValue(config, value, props, forceOnChange, trackUndo = true, parents) {
    if (!parents) return super.setValue(config, value, props, forceOnChange, trackUndo);
    const renderer = this._renderer;
    return UiConfigMethods.RunAtEvent(config, () => {
      const binding = UiConfigMethods.GetBinding(config);
      const onUndoRedo = parents.length ? () => bubbleChange(config, parents, { last: true, value: UiConfigMethods.GetRawValue(config) }) : void 0;
      const ev = setValueUndoCommand(renderer.undoManager, binding, value, props, config, undoCommandTypes.setValue, trackUndo, this.undoEditingWaitTime, false, onUndoRedo);
      if (!ev.undoable && !forceOnChange) return false;
      UiConfigMethods.DispatchOnChangeSync(config, { ...props, ...ev });
      bubbleChange(config, parents, ev);
      config.uiRefresh?.(false, "postFrame");
      return true;
    }, renderer);
  }
}
function bubbleChange(config, parents, ev) {
  const path = [...parents, config];
  for (let i = path.length - 2; i >= 0; i--) {
    const target = path[i];
    const on = target.onChange;
    if (!on) continue;
    const event = { type: "change", last: ev.last ?? true, config, configPath: path.slice(i), target, value: ev.value, lastValue: ev.lastValue };
    if (typeof on === "function") on.call(target, event);
    else if (Array.isArray(on)) on.flat().forEach((f) => typeof f === "function" && f(event));
  }
}
export {
  CONTEXT_MENU_TAG,
  INLINE_TAG,
  UiConfigPanel,
  builtinTypes,
  buttonView,
  checkboxView,
  colorView,
  dropdownView,
  folderView,
  hasTag,
  imageView,
  inputView,
  isColorLike,
  isVectorLike,
  labelOf,
  monitorView,
  numberView,
  openMenu,
  separatorView,
  setControlsDisabled,
  sliderView,
  tabsView,
  textareaView,
  uiConfigPanelStyles,
  vecView
};
//# sourceMappingURL=index.mjs.map

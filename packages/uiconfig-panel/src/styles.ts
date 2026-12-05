/**
 * The stylesheet of {@link UiConfigPanel}: everything is scoped by the class `ucp` on the panel root, and the colours,
 * sizes and font are CSS custom properties (`--ucp-*`) that an app can set on the panel or on any ancestor.
 *
 * The defaults follow the "clean" Tweakpane theme of threepipe (plugins/tweakpane/src/tpTheme.css, clean and
 * clean-dark): 11px Inter, 24px fields on a grey fill, grey labels, sections split by thin lines, a 2px slider track
 * with the accent fill and a white knob, 14px square checkboxes, outlined buttons.
 */
export const uiConfigPanelStyles = /* css */`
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

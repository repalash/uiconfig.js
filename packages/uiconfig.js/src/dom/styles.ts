/**
 * The stylesheet of {@link UiConfigForm}: added to the page once when the first form is made
 * (`UiConfigForm.InjectStyles`). An app that sets `InjectStyles` to false can add it where it wants (for example in a
 * shadow root), or style the `ucf-` classes itself.
 *
 * The colours are CSS variables that an app can set on the form or on any element around it: `--ucf-fg` (text),
 * `--ucf-dim` (names, values), `--ucf-input` (fields), `--ucf-line` (borders), `--ucf-accent`, `--ucf-bg`,
 * `--ucf-shadow` and `--ucf-hover` (the background, shadow and hover of a bar, a stack and a popover), `--ucf-font`, and
 * `--ucf-popover-z` (the z-index of a popover, 2000). Without them, the variables of a Tweakpane theme on the page
 * (`--tp-*`) apply, else a light look, or a dark one for a bar, a stack and a popover when the system prefers it.
 */
export const uiConfigFormStyles = `
.ucf {
    --ucf-fg-0: #1e1e1e; --ucf-dim-0: #757575; --ucf-input-0: #f2f3f5; --ucf-line-0: #e6e6e6;
    --ucf-bg-0: #ffffff; --ucf-shadow-0: rgba(0, 0, 0, 0.08); --ucf-hover-0: #f5f5f5;
}
/*
 * Without a Tweakpane theme on the page: dark when the system prefers it. Only for the bar, the stack and the popover,
 * which draw their own background (a form takes the background of the page or card that holds it).
 */
@media (prefers-color-scheme: dark) {
    body:not([class*='tpTheme-']) :is(.ucf-bar, .ucf-stack, .ucf-popover) {
        --ucf-bg-0: #2c2c2c; --ucf-shadow-0: rgba(0, 0, 0, 0.3); --ucf-hover-0: #383838;
        --ucf-fg-0: #ffffff; --ucf-dim-0: #b3b3b3; --ucf-input-0: #383838; --ucf-line-0: #444444;
    }
}
/* the colours in use: the --ucf-* variables of the app, else the Tweakpane theme, else the defaults above */
.ucf {
    --ucf-c-fg: var(--ucf-fg, var(--tp-container-foreground-color, var(--ucf-fg-0)));
    --ucf-c-dim: var(--ucf-dim, var(--tp-label-foreground-color, var(--ucf-dim-0)));
    --ucf-c-input: var(--ucf-input, var(--tp-input-background-color, var(--ucf-input-0)));
    --ucf-c-line: var(--ucf-line, var(--tp-container-border-color, var(--ucf-line-0)));
    --ucf-c-accent: var(--ucf-accent, #0d99ff);
    --ucf-c-bg: var(--ucf-bg, var(--tp-base-background-color, var(--ucf-bg-0)));
    --ucf-c-shadow: var(--ucf-shadow, var(--tp-base-shadow-color, var(--ucf-shadow-0)));
    --ucf-c-hover: var(--ucf-hover, var(--tp-button-background-color-hover, var(--ucf-hover-0)));
    color: var(--ucf-c-fg); font: 400 12px/1.2 var(--ucf-font, var(--tp-font-family, Inter, ui-sans-serif, system-ui, sans-serif));
}
.ucf-row { display: flex; align-items: center; gap: 6px; padding: 2px 10px 2px 12px; min-height: 26px; }
.ucf-name { flex: 1; color: var(--ucf-c-dim); user-select: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-transform: capitalize; }
.ucf-row-wide { flex-wrap: wrap; }
.ucf-row-wide .ucf-name { flex-basis: 100%; }
.ucf-row input, .ucf-row select { font: inherit; color: var(--ucf-c-fg); background: var(--ucf-c-input); border: 1px solid transparent; border-radius: 4px; padding: 4px 6px; outline: none; min-width: 0; box-sizing: border-box; }
.ucf-row input[type=number], .ucf-row input[type=text] { width: 74px; }
.ucf-number { font-variant-numeric: tabular-nums; }
.ucf-row input:focus, .ucf-row select:focus { border-color: var(--ucf-c-accent); }
/* a typed number off the step is a valid value of the form */
.ucf-row input:invalid { box-shadow: none; }
.ucf-row input:disabled, .ucf-row select:disabled, .ucf-button:disabled { opacity: .5; }
.ucf-row input[type=checkbox] { width: 14px; height: 14px; accent-color: var(--ucf-c-accent); }
.ucf-row input[type=range] { flex: 1; min-width: 60px; padding: 0; background: none; accent-color: var(--ucf-c-accent); }
.ucf-row input[type=color] { width: 40px; height: 24px; padding: 1px; }
.ucf-row select { max-width: 130px; }
.ucf-vec { display: flex; gap: 4px; width: 100%; align-items: center; }
.ucf-vec-cell { flex: 1; display: flex; align-items: center; min-width: 0; position: relative; }
.ucf-row .ucf-vec-cell input { flex: 1; width: 0; padding-left: 16px; }
/* the name of a component, inside its field: drag it to change the value */
.ucf-axis { position: absolute; left: 0; top: 0; bottom: 0; width: 14px; display: flex; align-items: center; justify-content: center;
    color: var(--ucf-c-dim); font-size: 9px; font-weight: 600; user-select: none; z-index: 1; }
.ucf-axis:hover, .ucf-name[style*=ew-resize]:hover { color: var(--ucf-c-fg); }
/* the unit after a number: a select that looks like a label; a unit with nothing to pick is a label */
.ucf-row select.ucf-unit { flex: none; max-width: 52px; padding: 4px 2px; background: transparent; color: var(--ucf-c-dim); cursor: pointer;
    appearance: none; -webkit-appearance: none; text-align: center; text-align-last: center; }
.ucf-row select.ucf-unit:hover:not(:disabled) { color: var(--ucf-c-fg); background: var(--ucf-c-input); }
.ucf-row select.ucf-unit-fixed { pointer-events: none; }
.ucf-row select.ucf-unit[hidden] { display: none; }
.ucf-folder { margin: 4px 0; border-top: 1px solid var(--ucf-c-line); padding-top: 2px; }
.ucf-folder-head { padding: 6px 12px 2px; font-weight: 600; text-transform: capitalize; }
.ucf-button { display: block; margin: 4px 12px; width: calc(100% - 24px); border: 0; border-radius: 4px; padding: 6px; background: var(--ucf-c-input); color: var(--ucf-c-fg); font: inherit; cursor: pointer; }
.ucf-button:hover { filter: brightness(.96); }
.ucf-monitor { color: var(--ucf-c-dim); }

/* An icon in front of a label (all layouts) */
.ucf-has-icon { display: inline-flex; align-items: center; gap: 6px; }
.ucf-button.ucf-has-icon { justify-content: center; }
.ucf-icon { display: inline-flex; width: 16px; height: 16px; flex-shrink: 0; }
.ucf-icon svg, .ucf-icon img { width: 100%; height: 100%; }
/* a button whose function runs: a spinner in place of the icon */
.ucf-busy::before { content: ''; display: inline-block; vertical-align: middle; width: 10px; height: 10px; margin-right: 6px; flex-shrink: 0;
    border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: ucf-spin .7s linear infinite; }
.ucf-busy.ucf-has-icon::before { margin: 1px; }
.ucf-busy .ucf-icon { display: none; }
@keyframes ucf-spin { to { transform: rotate(360deg); } }

/* bar and stack: a toolbar on the panel colour */
.ucf-bar, .ucf-stack { display: flex; gap: 2px; padding: 4px; box-sizing: border-box; background: var(--ucf-c-bg); border-radius: 8px;
    box-shadow: 0 0 0 1px var(--ucf-c-line), 0 4px 16px var(--ucf-c-shadow); scrollbar-width: none; }
.ucf-bar::-webkit-scrollbar, .ucf-stack::-webkit-scrollbar { display: none; }
.ucf-bar { flex-direction: row; align-items: center; overflow-x: auto; max-width: 100%; }
.ucf-stack { flex-direction: column; align-items: stretch; overflow-y: auto; max-height: 100%; }
.ucf-group { display: flex; gap: 2px; }
.ucf-bar .ucf-group { flex-direction: row; align-items: center; }
.ucf-stack .ucf-group { flex-direction: column; align-items: stretch; }
/* the name of a group: a small heading in a stack, none in a bar (the group's accessible name has it) */
.ucf-group-head { padding: 4px 8px 2px; color: var(--ucf-dim); font-size: 11px; font-weight: 500; user-select: none; }
.ucf-bar .ucf-group-head { display: none; }
/* a line between a group and what is next to it */
.ucf-bar > .ucf-group + *, .ucf-bar > * + .ucf-group { border-left: 1px solid var(--ucf-c-line); padding-left: 4px; margin-left: 2px; }
.ucf-stack > .ucf-group + *, .ucf-stack > * + .ucf-group { border-top: 1px solid var(--ucf-c-line); padding-top: 4px; margin-top: 2px; }
.ucf-bar .ucf-button, .ucf-stack .ucf-button, .ucf-chip { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; width: auto; height: 28px;
    margin: 0; padding: 0 8px; box-sizing: border-box; border-radius: 5px; background: transparent; white-space: nowrap; }
.ucf-stack .ucf-button, .ucf-stack .ucf-chip { justify-content: flex-start; }
/* a long label wraps in a stack (a card is narrow), the row grows */
.ucf-stack .ucf-button, .ucf-stack .ucf-chip { height: auto; min-height: 28px; padding-top: 5px; padding-bottom: 5px; white-space: normal; text-align: left; line-height: 1.3; }
.ucf-stack .ucf-readout .ucf-value { text-align: right; }
.ucf-bar .ucf-button:hover:not(:disabled), .ucf-stack .ucf-button:hover:not(:disabled), .ucf-chip:hover { background: var(--ucf-c-hover); filter: none; }
.ucf-button:focus-visible, .ucf-chip:focus-within { outline: 2px solid var(--ucf-c-accent); outline-offset: -2px; }
.ucf-button:disabled { cursor: default; }
/* a pressed toggle: the accent colour on a light tint of it */
.ucf-toggle[aria-pressed='true'], .ucf-bar .ucf-toggle[aria-pressed='true']:hover:not(:disabled), .ucf-stack .ucf-toggle[aria-pressed='true']:hover:not(:disabled) {
    background: color-mix(in srgb, var(--ucf-c-accent) 16%, transparent); color: var(--ucf-c-accent); }
.ucf-swatch::before { content: ''; display: inline-block; width: 10px; height: 10px; margin-right: 4px; vertical-align: -1px; border-radius: 2px;
    background: var(--ucf-swatch); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .15); }
.ucf-value { color: var(--ucf-c-dim); font-variant-numeric: tabular-nums; }
/* a monitor: the value at the end of the row, no hover (it is not a control) */
.ucf-readout { cursor: default; }
.ucf-readout:hover { background: transparent; }
.ucf-stack .ucf-readout .ucf-value { margin-left: auto; }
.ucf-more[aria-expanded='true'] { background: var(--ucf-c-hover); }
.ucf-chip select { font: inherit; color: var(--ucf-c-fg); background: var(--ucf-c-input); border: 0; border-radius: 4px; padding: 3px 4px; outline: none; max-width: 140px; }
.ucf-chip select:disabled { opacity: .5; }
/* the field of a button in a bar, in a popover, above the page */
.ucf-popover { position: fixed; z-index: var(--ucf-popover-z, 2000); min-width: 220px; padding: 4px 0; background: var(--ucf-c-bg); border-radius: 8px;
    box-shadow: 0 0 0 1px var(--ucf-c-line), 0 4px 16px var(--ucf-c-shadow); }
/* the key of a button at the end of its row in a stack; a bar shows it in the tooltip */
.ucf-key { display: none; margin-left: auto; padding-left: 8px; font: inherit; color: var(--ucf-c-dim); }
.ucf-stack .ucf-key { display: inline; }
/* the key in a tooltip that an app draws (see the tooltip option): <kbd class="ucf-kbd"> */
.ucf-kbd { margin-left: 8px; font: inherit; opacity: .7; }
/* a bar on a narrow screen: the buttons with an icon show the icon only (the label is in the tooltip) */
@media (max-width: 640px) {
    .ucf-bar .ucf-button.ucf-has-icon .ucf-label, .ucf-bar .ucf-chip.ucf-has-icon .ucf-label { display: none; }
    .ucf-bar .ucf-button.ucf-has-icon:not(.ucf-more) { width: 32px; padding: 0; }
}
`

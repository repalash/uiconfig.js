render scale: default, canvas {"rect":[240,36,572,764],"buffer":[572,764]} (noui {"rect":[240,36,572,764],"buffer":[572,764]})

| scenario | variant | frames | frame avg / p95 ms | rAF JS avg / p95 ms | task | script | layout | style | UI self (prof) | UI incl. (prof) | mat. preview (prof) | nodes | listeners | heap MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s1_idle | UI | 300 (0 rendered) | 16.7 / 16.9 | 0.34 / 0.60 | 0.65 | 0.40 | 0.00 | 0.00 | 0.06 | 0.06 | 0.00 | 21708 | 5871 | 30.1 |
| s1_idle | no UI | 300 (0 rendered) | 16.7 / 16.9 | 0.29 / 0.40 | 0.46 | 0.30 | 0.00 | 0.00 | 0.00 | 0.00 | 0.01 | 21419 | 5447 | 29.6 |
| s1_idle | **diff** | | 0.0 | 0.05 | 0.19 | 0.10 | 0.00 | 0.00 | | | | 289 | 424 | 0.4 |
| s2_selectedIdle | UI | 300 (0 rendered) | 16.7 / 16.8 | 0.26 / 0.40 | 0.56 | 0.30 | 0.00 | 0.00 | 0.05 | 0.05 | 0.00 | 22164 | 6085 | 30.9 |
| s2_selectedIdle | no UI | 301 (0 rendered) | 16.7 / 16.9 | 0.20 / 0.40 | 0.35 | 0.21 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 21418 | 5447 | 30.0 |
| s2_selectedIdle | **diff** | | 0.0 | 0.06 | 0.22 | 0.10 | 0.00 | 0.00 | | | | 746 | 638 | 0.8 |
| s3_objAnim | UI | 19 (19 rendered) | 471.1 / 491.9 | 7.30 / 9.50 | 446.28 | 7.02 | 0.35 | 0.10 | 0.75 | 0.90 | 0.00 | 22164 | 6085 | 31.0 |
| s3_objAnim | no UI | 19 (19 rendered) | 478.4 / 533.5 | 6.29 / 8.50 | 453.37 | 6.57 | 0.04 | 0.01 | 0.00 | 0.00 | 0.00 | 21418 | 5447 | 30.1 |
| s3_objAnim | **diff** | | -7.3 | 1.01 | -7.09 | 0.44 | 0.31 | 0.09 | | | | 746 | 638 | 0.9 |
| s4a_matAnim_materialTab | UI | 19 (19 rendered) | 473.4 / 492.5 | 19.25 / 24.30 | 447.76 | 19.34 | 0.07 | 0.07 | 0.72 | 0.75 | 13.80 | 27167 | 7549 | 33.5 |
| s4a_matAnim_materialTab | no UI | 19 (19 rendered) | 466.1 / 509.4 | 4.47 / 5.80 | 441.63 | 4.44 | 0.11 | 0.02 | 0.00 | 0.00 | 0.00 | 21418 | 5447 | 30.3 |
| s4a_matAnim_materialTab | **diff** | | 7.3 | 14.78 | 6.13 | 14.90 | -0.03 | 0.05 | | | | 5749 | 2102 | 3.2 |
| s4b_matAnim_objectTab | UI | 18 (18 rendered) | 459.0 / 486.7 | 7.11 / 9.00 | 433.28 | 7.31 | 0.00 | 0.00 | 0.19 | 0.20 | 3.87 | 27568 | 7610 | 33.7 |
| s4b_matAnim_objectTab | no UI | 20 (20 rendered) | 456.1 / 467.6 | 3.88 / 4.80 | 433.30 | 3.87 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 21418 | 5447 | 30.4 |
| s4b_matAnim_objectTab | **diff** | | 2.9 | 3.23 | -0.02 | 3.44 | 0.00 | 0.00 | | | | 6150 | 2163 | 3.3 |
| s5_camOrbit | UI | 27 (27 rendered) | 329.1 / 358.5 | 4.47 / 6.70 | 316.89 | 4.70 | 0.03 | 0.02 | 0.27 | 0.30 | 0.00 | 27489 | 7513 | 34.1 |
| s5_camOrbit | no UI | 27 (27 rendered) | 326.8 / 358.8 | 4.67 / 7.20 | 314.75 | 4.72 | 0.03 | 0.02 | 0.00 | 0.00 | 0.01 | 21418 | 5447 | 30.9 |
| s5_camOrbit | **diff** | | 2.3 | -0.19 | 2.14 | -0.01 | -0.01 | -0.00 | | | | 6071 | 2066 | 3.1 |
| s6_largePanel_idle | UI | 301 (0 rendered) | 16.7 / 16.8 | 0.19 / 0.30 | 0.43 | 0.23 | 0.00 | 0.00 | 0.03 | 0.03 | 0.00 | 29007 | 7960 | 35.0 |
| s6_largePanel_idle | no UI | 300 (0 rendered) | 16.7 / 16.9 | 0.23 / 0.40 | 0.39 | 0.24 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 21418 | 5447 | 30.7 |
| s6_largePanel_idle | **diff** | | -0.0 | -0.04 | 0.04 | -0.01 | 0.00 | 0.00 | | | | 7589 | 2513 | 4.2 |
| s6_largePanel_objAnim | UI | 20 (20 rendered) | 457.7 / 481.2 | 6.07 / 7.70 | 434.78 | 6.11 | 0.31 | 0.08 | 0.77 | 0.89 | 0.03 | 29007 | 7960 | 35.1 |
| s6_largePanel_objAnim | no UI | 19 (19 rendered) | 469.1 / 496.2 | 6.25 / 9.50 | 444.34 | 6.31 | 0.03 | 0.02 | 0.00 | 0.00 | 0.00 | 21418 | 5447 | 31.0 |
| s6_largePanel_objAnim | **diff** | | -11.5 | -0.18 | -9.56 | -0.20 | 0.28 | 0.07 | | | | 7589 | 2513 | 4.1 |

### Top UI functions (self ms/frame, natives charged to their JS caller)

- s1_idle (302 frames): refreshQueue core.mjs:429 0.007; (anon) tweakpane.js:991 0.007; allItems tweakpane.js:847 0.007; (anon) tweakpane.js:1265 0.006; onTick_ tweakpane.js:2050 0.005; onTick_ tweakpane.js:1975 0.003
- s2_selectedIdle (302 frames): emit tweakpane.js:210 0.011; allItems tweakpane.js:847 0.007; update_ tweakpane.js:5713 0.005; refreshQueue core.mjs:429 0.005; read tweakpane.js:2039 0.003; onRackMonitorUpdate_ tweakpane.js:1093 0.003
- s3_objAnim (18 frames): _fill LayersPanelPlugin.ts:996 0.189; allItems tweakpane.js:847 0.078; _endRender LayersPanelPlugin.ts:916 0.066; setIfChanged LayersPanelPlugin.ts:1295 0.049; read tweakpane.js:2039 0.033; refreshQueue core.mjs:429 0.033
- s4a_matAnim_materialTab (19 frames): (anon) core.mjs:447 0.263; _addToRefreshQueue core.mjs:446 0.106; (anon) tweakpane.js:991 0.061; allItems tweakpane.js:847 0.045; _flattenUiConfig core.mjs:487 0.045; onTick_ tweakpane.js:1975 0.031
- s4b_matAnim_objectTab (19 frames): allItems tweakpane.js:847 0.064; request InspectorPlugin.ts:569 0.029; stringFromUnknown tweakpane.js:2590 0.017; refreshQueue core.mjs:429 0.017; onRackMonitorUpdate_ tweakpane.js:1093 0.015; onValueUpdate_ tweakpane.js:5718 0.015
- s5_camOrbit (26 frames): update_ tweakpane.js:5713 0.165; onTick_ tweakpane.js:1975 0.026; read tweakpane.js:2039 0.022; (anon) tweakpane.js:1265 0.012; refreshQueue core.mjs:429 0.012; onTick_ tweakpane.js:2050 0.011
- s6_largePanel_idle (301 frames): update_ tweakpane.js:5713 0.007; allItems tweakpane.js:847 0.006; find tweakpane.js:1264 0.003; refreshQueue core.mjs:429 0.003; read tweakpane.js:2039 0.003; emit tweakpane.js:210 0.002
- s6_largePanel_objAnim (19 frames): _fill LayersPanelPlugin.ts:996 0.160; (anon) tweakpane.js:991 0.155; allItems tweakpane.js:847 0.052; emit tweakpane.js:210 0.047; LayersPanelPlugin._render LayersPanelPlugin.ts:288 0.046; _endRender LayersPanelPlugin.ts:916 0.046

### Categories (ms/frame, profile pass)

- s1_idle: UI: (idle) 15.52, (program) 0.28, (garbage collector) 0.22, threepipe 0.14, other 0.05, three.js 0.05, tweakpane 0.05, plugin:annotations 0.04, ts-browser-helpers 0.03
  - no UI: (idle) 15.83, (program) 0.21, (garbage collector) 0.19, threepipe 0.14, other 0.05, plugin:annotations 0.04
- s2_selectedIdle: UI: (idle) 15.86, (program) 0.27, threepipe 0.14, three.js 0.05, tweakpane 0.05, plugin:annotations 0.03, ts-browser-helpers 0.03, other 0.01, bench 0.01
  - no UI: (idle) 16.04, (program) 0.18, threepipe 0.11, three.js 0.05, plugin:annotations 0.03, bench 0.02
- s3_objAnim: UI: (program) 491.64, three.js 3.78, threepipe 2.88, editor-ui 0.43, tweakpane 0.22, ts-browser-helpers 0.20, plugin:pipeline 0.18, (garbage collector) 0.16, plugin:annotations 0.14
  - no UI: (program) 441.08, three.js 3.46, threepipe 2.05, plugin:pipeline 0.22, editor-render 0.13, (garbage collector) 0.12
- s4a_matAnim_materialTab: UI: (program) 434.66, three.js 15.60, threepipe 1.66, uiconfig.js 0.41, ts-browser-helpers 0.24, tweakpane 0.23, plugin:webgi-plugins 0.21, plugin:pipeline 0.11, plugin:material 0.09
  - no UI: (program) 429.03, three.js 2.65, threepipe 1.11, plugin:pipeline 0.24, (garbage collector) 0.16, plugin:ui 0.13
- s4b_matAnim_objectTab: UI: (program) 430.03, three.js 6.19, threepipe 1.18, plugin:pipeline 0.19, (garbage collector) 0.17, ts-browser-helpers 0.15, tweakpane 0.13, plugin:ui 0.11, plugin:webgi-plugins 0.06
  - no UI: (program) 428.31, three.js 2.42, threepipe 1.06, plugin:pipeline 0.21, ts-browser-helpers 0.15, (garbage collector) 0.11
- s5_camOrbit: UI: (program) 321.86, three.js 2.42, threepipe 1.34, tweakpane 0.26, ts-browser-helpers 0.11, plugin:pipeline 0.10, (garbage collector) 0.08, (idle) 0.06, plugin:webgi-plugins 0.05
  - no UI: (program) 314.44, three.js 2.55, threepipe 1.06, ts-browser-helpers 0.25, (idle) 0.18, plugin:pipeline 0.16
- s6_largePanel_idle: UI: (idle) 16.03, (program) 0.22, threepipe 0.11, three.js 0.05, tweakpane 0.03, plugin:annotations 0.02, ts-browser-helpers 0.01, bench 0.01, (garbage collector) 0.01
  - no UI: (idle) 16.03, (program) 0.18, threepipe 0.12, three.js 0.07, plugin:annotations 0.03, ts-browser-helpers 0.02
- s6_largePanel_objAnim: UI: (program) 429.10, three.js 2.93, threepipe 2.31, editor-ui 0.42, tweakpane 0.33, plugin:pipeline 0.32, (garbage collector) 0.23, (idle) 0.14, ts-browser-helpers 0.11
  - no UI: (program) 431.38, three.js 2.83, threepipe 1.95, plugin:pipeline 0.23, ts-browser-helpers 0.13, (garbage collector) 0.12

### Mode switch (ms): sync setSelectedMode / to 2nd frame / CDP task
| mode | 1st sync | 1st to frame 2 | 1st task | 2nd sync | 2nd to frame 2 | 2nd task |
|---|---|---|---|---|---|---|
| Viewer | 0.5 | 23 | 9 | 0.7 | 40 | 61 |
| Interaction | 0.9 | 30 | 14 | 1.2 | 29 | 12 |
| Buffers | 1.0 | 30 | 6 | 0.8 | 30 | 7 |
| Post-processing | 0.5 | 30 | 12 | 0.7 | 29 | 9 |
| Export | 1.0 | 29 | 11 | 1.5 | 28 | 17 |
| Configurator | 0.5 | 30 | 8 | 0.7 | 30 | 10 |
| Animation | 0.4 | 30 | 5 | 0.6 | 30 | 6 |
| Extras | 0.6 | 31 | 13 | 0.5 | 30 | 8 |
| Debug | 0.8 | 92 | 90 | 0.8 | 30 | 6 |

### Select / deselect (avg of 20 objects per round, ms) and memory growth since before round 1
| variant | round | select sync | select to frame 1 | select task | select script | deselect sync | deselect task | Δ nodes | Δ listeners | Δ heap MB |
|---|---|---|---|---|---|---|---|---|---|---|
| UI (frame, inspector) | 1 | 20.2 | 43 | 947 | 29.6 | 11.1 | 958 | 7200 | 2340 | 4.8 |
| UI (frame, inspector) | 2 | 18.5 | 27 | 1100 | 16.0 | 11.4 | 879 | 14380 | 4680 | 8.7 |
| UI (frame, inspector) | 3 | 21.0 | 30 | 1074 | 17.1 | 11.8 | 894 | 21560 | 7020 | 12.7 |
| no UI | 1 | 0.4 | 6 | 1205 | 12.9 | 0.5 | 1127 | 0 | 0 | 0.3 |
| no UI | 2 | 0.4 | 6 | 1250 | 13.1 | 0.5 | 1134 | 0 | 0 | 0.5 |
| no UI | 3 | 0.5 | 5 | 1229 | 11.5 | 0.5 | 1131 | 0 | 0 | 0.3 |
| classic layout (PickingPlugin UI) | 1 | 1.6 | 100 | 1769 | 112.5 | 2.0 | 1491 | 68900 | 22520 | 40.4 |
| classic layout (PickingPlugin UI) | 2 | 1.5 | 115 | 1749 | 125.6 | 1.2 | 1477 | 137780 | 45040 | 77.8 |
| classic layout (PickingPlugin UI) | 3 | 1.5 | 170 | 1801 | 178.1 | 1.1 | 1472 | 206660 | 67560 | 114.2 |

select helmet (ui): {"sync":17.799999999813735,"toFrame1":261.79999999981374,"toFrame2":741.3999999994412}  (noui): {"sync":1.599999999627471,"toFrame1":14.5,"toFrame2":470.59999999962747}
panels: {"selected":{"modeSettings":false,"inspector":true,"inspectorTab":"object","inspectorNodes":326,"docNodes":12659},"materialTab":{"modeSettings":false,"inspector":true,"inspectorTab":"material","inspectorNodes":3044,"docNodes":15377},"expand":{"clicks":26,"folders":158,"expanded":41,"inputs":1093,"nodes":9186},"largePanel":{"modeSettings":false,"inspector":true,"inspectorTab":"object","inspectorNodes":326,"docNodes":12659}}
removeUi: {"removed":["InspectorPlugin","LayersPanelPlugin","TweakpaneEditorPlugin","TweakpaneUi"],"before":{"rect":[240,36,572,764],"buffer":[572,764]},"after":{"rect":[240,36,572,764],"buffer":[572,764]},"leftover":{"helmetUiRefresh":"undefined","materialUiRefresh":"undefined","sceneUiRefresh":"undefined","tpContainer":false,"tpNodes":0,"modeButtonsBarLeftInBody":true,"pickingSelectionUi":true,"docNodes":2309}}
errors: {"ui":[],"noui":[],"classic":[]}
idle waits (ms): {"ui":["10810","19697","12068","11167","9127","15482","10642"],"noui":["9888","18650","11589","10377","8883","19915","10925"]}

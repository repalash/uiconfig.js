// uiconfig.js/number: what the renderers share for numeric inputs (number, slider, vector): typed expressions with
// units, the units and the unit each type is shown in, and the endless drag on a handle.
export {
    numberUnits,
    NumberUnitPreferences,
    findNumberUnit,
    convertNumberUnit,
    type NumberUnit,
    type FoundNumberUnit,
} from './units'
export {
    NumberExpression,
    evaluateNumberExpression,
    type NumberExpressionUnits,
} from './expression'
export {startPointerDrag, type PointerDragOptions} from './pointerLock'
export {attachNumberDrag, stepDecimals, roundDecimals, suitableNumberStep, type NumberDragOptions} from './numberDrag'
export {numberFieldUnit, numberKeyStep, numberDragStep, type NumberFieldUnit, type NumberUnitChoice} from './field'

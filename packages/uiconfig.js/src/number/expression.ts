import jsep from 'jsep'
import {findNumberUnit, numberUnits} from './units'

/** The units of a field, for {@link evaluateNumberExpression} */
export interface NumberExpressionUnits {
    /** The unit that the typed value is in when it has none: the unit the field shows (see `NumberUnitPreferences`) */
    unit?: string
    /** The type of the unit, when its id is in more than one type */
    unitType?: string
}

/** The constants a typed value can use */
const constants: Record<string, number> = {
    // eslint-disable-next-line @typescript-eslint/naming-convention
    pi: Math.PI, PI: Math.PI, π: Math.PI, tau: 2 * Math.PI, τ: 2 * Math.PI, e: Math.E, E: Math.E,
    // eslint-disable-next-line @typescript-eslint/naming-convention
    phi: (1 + Math.sqrt(5)) / 2, inf: Infinity, Infinity,
}

/** The functions a typed value can use (all numeric) */
const functions: Record<string, (...args: number[]) => number> = {
    abs: Math.abs, sign: Math.sign, min: Math.min, max: Math.max, clamp: (v, a, b) => Math.min(Math.max(v, a), b),
    floor: Math.floor, ceil: Math.ceil, round: Math.round, trunc: Math.trunc, fract: v => v - Math.floor(v),
    sqrt: Math.sqrt, cbrt: Math.cbrt, pow: Math.pow, exp: Math.exp, log: Math.log, ln: Math.log, log2: Math.log2,
    log10: Math.log10, hypot: Math.hypot, mod: (a, b) => (a % b + b) % b,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    radians: v => v * Math.PI / 180, degrees: v => v * 180 / Math.PI, lerp: (a, b, t) => a + (b - a) * t,
}

/** The abbreviations after a number: `2k` is 2000. `m` is a million only in a field without a distance unit. */
// eslint-disable-next-line @typescript-eslint/naming-convention
const ABBREVIATIONS: Record<string, number> = {k: 1e3, K: 1e3, M: 1e6, m: 1e6, b: 1e9, B: 1e9}

/** A binary operator of jsep that a typed value can use */
function binary(operator: string, a: number, b: number): number {
    switch (operator) {
    case '+': return a + b
    case '-': return a - b
    case '*': return a * b
    case '/': return a / b
    case '%': return a % b
    case '**': return a ** b
    default: throw new Error(`unknown operator ${operator}`)
    }
}

const UNIT_CALL = '__unit'
/**
 * jsep keeps no trace of parentheses, so they become calls of this name: the evaluator can then tell `-2**2` (a power
 * before the minus: -4) from `(-2)**2` (4).
 */
const GROUP_CALL = '__group'
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Rewrites the number suffixes of a typed value into calls jsep can parse: `2.5cm` becomes `__unit(2.5,"cm")`, `2k`
 * becomes `(2*1000)`, and units side by side add up: `1m 20cm` is `1m + 20cm`. Units of other types than the field's
 * are left as they are (and fail to parse).
 */
function rewriteSuffixes(text: string, units: NumberExpressionUnits): string {
    const own = findNumberUnit(units.unit, units.unitType)
    const unitTexts = new Map<string, string>() // typed text -> unit id
    if (own) for (const [id, unit] of Object.entries(numberUnits[own.type]))
        for (const t of [id, unit.symbol, ...unit.aliases ?? []]) if (!unitTexts.has(t)) unitTexts.set(t, id)
    const abbreviations = Object.keys(ABBREVIATIONS).filter(a => !unitTexts.has(a))
    const suffixes = [...unitTexts.keys(), ...abbreviations].sort((a, b) => b.length - a.length).map(escapeRegExp)
    if (!suffixes.length) return text
    // a number that is not the end of a name (log2), then a suffix that is not the start of a longer name (2cos is not
    // 2c + os)
    const re = new RegExp(`(?<![\\p{L}\\d_$.])(\\d*\\.?\\d+(?:e[+-]?\\d+)?)\\s*(${suffixes.join('|')})(?![\\p{L}_$])`, 'gu')
    const replace = (_: string, num: string, suffix: string) => {
        const id = unitTexts.get(suffix)
        return id !== undefined ? `${UNIT_CALL}(${num},${JSON.stringify(id)})` : `(${num}*${ABBREVIATIONS[suffix]})`
    }
    // again while it changes: in `1m20cm` the 20 follows a letter until the 1m is rewritten
    let out = text
    for (let prev = ''; prev !== out;) {
        prev = out
        out = out.replace(re, replace)
    }
    // the arguments of a unit call have no parentheses
    return out.replace(new RegExp(`(${UNIT_CALL}\\([^()]*\\))\\s*(?=${UNIT_CALL}\\()`, 'g'), '$1+')
}

/** A number with a unit, as {@link rewriteSuffixes} writes it */
function isUnitCall(node: jsep.Expression): node is jsep.CallExpression {
    const callee = (node as jsep.CallExpression).callee
    return node.type === 'CallExpression' && callee.type === 'Identifier' && (callee as jsep.Identifier).name === UNIT_CALL
}

/** Converts a number with a unit to the field's unit; `sign` is the sign typed before the number */
function evaluateUnitCall(node: jsep.CallExpression, units: NumberExpressionUnits, sign = 1): number {
    const args = node.arguments
    if (args.length !== 2 || args[1].type !== 'Literal') throw new Error('unknown unit')
    const value = sign * evaluateNode(args[0], units)
    const id = (args[1] as jsep.Literal).value
    const own = findNumberUnit(units.unit, units.unitType)
    const from = own && typeof id === 'string' ? findNumberUnit(id, own.type) : undefined
    if (!own || !from) throw new Error(`unknown unit ${id}`)
    return own.unit.fromBase(from.unit.toBase(value))
}

/** Evaluates a node of jsep's tree: only numbers, the constants, the functions and arithmetic */
function evaluateNode(node: jsep.Expression, units: NumberExpressionUnits): number {
    switch (node.type) {
    case 'Literal': {
        const value = (node as jsep.Literal).value
        if (typeof value !== 'number') throw new Error('not a number')
        return value
    }
    case 'Identifier': {
        const name = (node as jsep.Identifier).name
        const c = NumberExpression.Constants
        if (!Object.prototype.hasOwnProperty.call(c, name) || typeof c[name] !== 'number') throw new Error(`unknown name ${name}`)
        return c[name]
    }
    case 'UnaryExpression': {
        const {operator, argument} = node as jsep.UnaryExpression
        if (operator !== '-' && operator !== '+') throw new Error(`unknown operator ${operator}`)
        const sign = operator === '-' ? -1 : 1
        // the sign of a number with a unit is part of the number: -40F is converted as -40, not as 40 then negated (a
        // conversion with an offset, as for temperatures, gives another value)
        if (isUnitCall(argument)) return evaluateUnitCall(argument, units, sign)
        return sign * evaluateNode(argument, units)
    }
    case 'BinaryExpression': {
        const {operator, left, right} = node as jsep.BinaryExpression
        // jsep binds a sign before a power (-2**2 is (-2)**2): the power goes first, as in maths
        if (operator === '**' && left.type === 'UnaryExpression') {
            const unary = left as jsep.UnaryExpression
            return evaluateNode({...unary, argument: {...node, left: unary.argument}} as jsep.UnaryExpression, units)
        }
        return binary(operator, evaluateNode(left, units), evaluateNode(right, units))
    }
    case 'CallExpression': {
        const {callee, arguments: args} = node as jsep.CallExpression
        if (callee.type !== 'Identifier') throw new Error('unknown function')
        const name = (callee as jsep.Identifier).name
        if (name === GROUP_CALL) {
            if (args.length !== 1) throw new Error('not a number')
            return evaluateNode(args[0], units)
        }
        if (name === UNIT_CALL) return evaluateUnitCall(node as jsep.CallExpression, units)
        const f = NumberExpression.Functions
        if (!Object.prototype.hasOwnProperty.call(f, name) || typeof f[name] !== 'function') throw new Error(`unknown function ${name}`)
        return f[name](...args.map(a => evaluateNode(a, units)))
    }
    default:
        throw new Error(`not allowed: ${node.type}`)
    }
}

/**
 * Evaluates a value typed in a number field: arithmetic (`+ - * / % **`, `^` is a power), parentheses, the constants
 * ({@link NumberExpression.Constants}) and the functions ({@link NumberExpression.Functions}), `1e3`, the abbreviations
 * `2k`, `3M`, `1b`, and units of the field's type: `2.5cm` or `1m 20cm` in a distance field, `45deg` or `45°` in an angle
 * field. Nothing else can be reached (no properties, no globals). Parsed with jsep.
 *
 * A number with a decimal comma alone is a decimal: `1,5` is 1.5.
 *
 * `^` and `**` are powers, done before a sign (`-2^2` is -4) and from the right (`2^3^2` is 2^9). jsep's own settings are
 * used: a change to them (`jsep.addBinaryOp`) changes what parses here as well.
 *
 * Replace {@link NumberExpression.Evaluate} to use another evaluator in every renderer.
 * @param text - the typed text
 * @param units - the unit the field shows, for values without a unit and for the unit conversion
 * @returns the value in `units.unit`, or undefined when the text is not a valid value
 */
export function evaluateNumberExpression(text: string, units: NumberExpressionUnits = {}): number | undefined {
    let trimmed = text.trim()
    if (!trimmed) return undefined
    // a number with a decimal comma, as typed in many locales: 1,5 is 1.5 (a comma elsewhere separates arguments)
    if (/^[+-]?\d+,\d+$/.test(trimmed)) trimmed = trimmed.replace(',', '.')
    const plain = Number(trimmed)
    if (Number.isFinite(plain) && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(trimmed)) return plain
    try {
        const source = rewriteSuffixes(trimmed.replace(/\^/g, '**').replace(/×/g, '*').replace(/÷/g, '/'), units)
            // a parenthesis that does not call a function: a group
            .replace(/(?<![\p{L}\d_$]\s*)\(/gu, GROUP_CALL + '(')
        const value = evaluateNode(jsep(source), units)
        return Number.isNaN(value) ? undefined : value
    } catch {
        return undefined
    }
}

/**
 * What the renderers use for the values typed in numeric fields. Change it for every renderer: add to
 * {@link Constants} and {@link Functions}, or replace {@link Evaluate} (for example with mathjs).
 */
export class NumberExpression {
    /** Evaluates a typed value: {@link evaluateNumberExpression} by default */
    static Evaluate: (text: string, units?: NumberExpressionUnits) => number | undefined = evaluateNumberExpression
    /** The constants a typed value can use (`pi`, `tau`, `e`, ...) */
    static Constants = constants
    /** The functions a typed value can use (`sqrt`, `sin`, `clamp`, `lerp`, ...); all take and give numbers */
    static Functions = functions
}

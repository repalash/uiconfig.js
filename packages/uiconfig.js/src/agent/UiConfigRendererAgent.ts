import {getOrCall, IEvent, JSUndoManager, JSUndoManagerCommand} from 'ts-browser-helpers'
import {UiConfigRendererBase} from '../UiConfigRendererBase'
import {UiConfigMethods} from '../UiConfigMethods'
import {ChangeArgs, UiObjectConfig, UiRefreshListener} from '../types'
import {SetValueCommand, undoCommandTypes} from '../undo_commands'

/** An undo step as the agent reads it: a set-value step of uiconfig, or any other command */
type Step = Partial<SetValueCommand> & {label?: string}
/**
 * The type of the agent's set-value steps: the set-value preset, after the folder handlers of the path the step was
 * made in are restored (also when the person undoes it through the shared undo manager)
 */
export const agentSetValueType = 'UiConfigAgent_set'

/** A `parentOnChange` */
type ChangeHandler = (...args: ChangeArgs) => void

/** A helper of {@link UiConfigRendererAgent}, as an agent reads about it ({@link UiConfigRendererAgent.help}) */
export interface AgentHelperDoc {
    name: string
    signature: string
    description: string
}

/**
 * The helpers that an agent's scripts call, written once: {@link UiConfigRendererAgent.help} prints them, and an app
 * can put the same text in its tool descriptions.
 */
export const agentHelperDocs: AgentHelperDoc[] = [
    {name: 'outline', signature: 'outline(path?: string, depth = 1): string', description: 'The settings under a folder (all roots without a path), one per line: path · label: value (type, bounds, unit). Folders deeper than depth show only their size.'},
    {name: 'find', signature: 'find(query: string, limit = 20): string', description: 'The settings whose label or path contains every word of the query, as outline lines; hidden ones (a folder the app does not show now) last, marked hidden. A setting at two paths says "same as" the first.'},
    {name: 'get', signature: 'get(path: string): any', description: 'The value of a setting (a copy).'},
    {name: 'set', signature: 'set(path: string, value: any) | set({[path]: value}): Promise<string[]>', description: 'Changes settings as the panel does: change handlers run, undo records it, a value outside the bounds is kept at the nearest one. A color takes "#rrggbb", a vector [x, y, z], a dropdown an option\'s label or value. One result line per setting.'},
    {name: 'press', signature: 'press(path: string): Promise<void>', description: 'Presses a button.'},
    {name: 'info', signature: 'info(path: string): object', description: 'All about one setting: path, label, type, value, bounds, step, unit, options, readOnly, hidden.'},
    {name: 'changes', signature: 'changes(limit = 8): string', description: 'What changed since the last seen(): each setting from → to, by the agent or the person; many changes as counts per folder and the undo steps.'},
    {name: 'seen', signature: 'seen(): void', description: 'Marks the current values as known (called at each turn): changes() then reports only what changes after.'},
    {name: 'history', signature: 'history(limit = 10): string', description: 'The last undo steps, newest last: what changed, from → to, by whom; undone steps marked.'},
    {name: 'undo', signature: 'undo(n = 1) / redo(n = 1): Promise<string[]>', description: 'Undoes or redoes steps, the person\'s and the agent\'s alike; one line per step.'},
    {name: 'help', signature: 'help(name?: string): string', description: 'This list, or one helper.'},
]

interface Node {
    path: string
    config: UiObjectConfig
    /** The folders that hold it, the outermost first */
    parents: UiObjectConfig[]
}

/** A tool, as an MCP server or an MCP App lists it ({@link UiConfigRendererAgent.tools}) */
export interface AgentTool {
    name: string
    description: string
    inputSchema: {type: 'object', properties: Record<string, unknown>, required?: string[]}
}

/** A block of a tool's result: text, or an image (base64), as MCP has them; a helper may return them as they are */
export type AgentContent = {type: 'text', text: string} | {type: 'image', data: string, mimeType: string}

/** What a person decided about a script ({@link UiConfigRendererAgent.approveScript}) */
export interface AgentScriptDecision {
    run: boolean
    /** For the agent: why not, or what to do instead */
    note?: string
    /** The script as the person edited it: this one runs, and the agent is told */
    code?: string
}

/** A tool's result, as MCP has it ({@link UiConfigRendererAgent.callTool}) */
export interface AgentToolResult {
    content: AgentContent[]
    isError?: boolean
}

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item'

/** A value as short text: numbers to 4 significant digits, colors as #rrggbb, vectors as [x, y, z] */
export function agentValueText(v: any): string {
    if (v === undefined) return '—'
    if (v === null) return 'null'
    if (typeof v === 'number') return Number.isFinite(v) ? String(Number(v.toPrecision(4))) : String(v)
    if (typeof v === 'string') return JSON.stringify(v.length > 80 ? v.slice(0, 80) + '…' : v)
    if (typeof v === 'boolean') return String(v)
    if (typeof v === 'function') return '(function)'
    if (typeof v.getHexString === 'function') return '#' + v.getHexString()
    if (typeof v.x === 'number' && typeof v.y === 'number') return '[' + ['x', 'y', 'z', 'w'].filter(k => typeof v[k] === 'number').map(k => agentValueText(v[k])).join(', ') + ']'
    if (v.isTexture || v.isMaterial || v.isObject3D) return `(${v.type ?? 'object'}${v.name ? ' ' + JSON.stringify(v.name) : ''})`
    try {
        const s = JSON.stringify(v)
        return s.length > 80 ? s.slice(0, 80) + '…' : s
    } catch {
        return '(object)'
    }
}

/** The numbers of a vector or a color: x, y (z, w) of a vector, r, g, b of a color, the items of a tuple of numbers */
function vectorAxes(v: any): (string | number)[] | undefined {
    if (Array.isArray(v)) return v.length && v.every(x => typeof x === 'number') ? v.map((_, i) => i) : undefined
    if (typeof v.x === 'number' && typeof v.y === 'number') return ['x', 'y', 'z', 'w'].filter(a => typeof v[a] === 'number')
    if (typeof v.r === 'number' && typeof v.g === 'number' && typeof v.b === 'number') return ['r', 'g', 'b']
    return undefined
}

/**
 * A config's identity for what the agent saw: its uuid (InitUiConfig gives one; children made by a function can be new
 * objects each time with the same uuid, as the refresh queue of uiconfig.js matches them), else the object
 */
type ConfigKey = string | UiObjectConfig
const keyOf = (c: UiObjectConfig): ConfigKey => c.uuid ?? c

/** The kind of a setting, with the aliases the panels take (uiconfig.js/dom): `select` is a dropdown, `vector` a vec */
const kindOf = (c: UiObjectConfig) => {
    const t = String(c.type ?? '')
    return t === 'select' ? 'dropdown' : t === 'vector' ? 'vec' : t
}
const VECTOR_KINDS = ['vec', 'vec2', 'vec3', 'vec4']

/** The steps an undo step holds: a script's step its steps, any other step itself */
const stepsIn = (s: Step): Step[] => Array.isArray((s as any)?.steps) ? (s as any).steps : [s]

/** A setting changed since the agent saw it: its path, the value it saw (or the first undo step's), the value now */
interface Changed {path: string, from?: string, to: string, by?: string}

/** A value as the agent last saw it: its short text, and a key of all of it, to find a change the text does not show */
interface SeenValue {text: string, key: string}

const objectIds = new WeakMap<object, number>()
let lastObjectId = 0
const objectId = (o: object) => {
    let id = objectIds.get(o)
    if (id === undefined) objectIds.set(o, id = ++lastObjectId)
    return `(object ${id})`
}

/** All of a value as text, to compare: numbers in full, long strings whole, an object that is not plain data by identity */
function agentValueKey(v: any): string {
    if (v === undefined || v === null || typeof v === 'boolean') return String(v)
    if (typeof v === 'number') return Object.is(v, -0) ? '0' : String(v)
    if (typeof v === 'string') return JSON.stringify(v)
    if (typeof v === 'function') return objectId(v)
    const axes = vectorAxes(v)
    if (axes) return '[' + axes.map(a => String(v[a])).join(', ') + ']'
    if (v.isTexture || v.isMaterial || v.isObject3D) return typeof v.uuid === 'string' ? `(${v.type ?? 'object'} ${v.uuid})` : objectId(v)
    try {
        return JSON.stringify(v) ?? objectId(v)
    } catch {
        return objectId(v)
    }
}

const seenValue = (v: any): SeenValue => ({text: agentValueText(v), key: agentValueKey(v)})

/** A helper of the app: its doc and its function */
interface AppHelper {doc: AgentHelperDoc, fn: AgentHelperFn}
/** A helper's function: any arguments, any result (an image block shows as an image) */
export type AgentHelperFn = (...args: any[]) => unknown

const isImage = (v: any): v is AgentContent => !!v && v.type === 'image' && typeof v.data === 'string'

const jsonText = (v: unknown) => {
    if (typeof v === 'string') return v
    try {
        return JSON.stringify(v, null, 1) ?? String(v)
    } catch {
        return String(v)
    }
}

/** A helper's or a script's result as content: its image blocks as images, the rest as text */
function resultContent(value: unknown): AgentContent[] {
    const list: unknown[] = Array.isArray(value) ? value : [value]
    const images = list.filter(isImage)
    const rest = list.filter(v => !isImage(v) && v !== undefined)
    const text = !rest.length ? '' : jsonText(Array.isArray(value) ? rest : rest[0])
    const out: AgentContent[] = text || !images.length ? [{type: 'text', text: text || 'done'}] : []
    return [...out, ...images]
}

/**
 * A uiconfig renderer for an AI agent: it draws no UI, and gives the agent helpers that read and change the settings as
 * a panel does (`outline`, `find`, `get`, `set`, `press`, `history`, `undo`, …, {@link agentHelperDocs}). An app adds
 * its own ({@link addHelper}: a render, an export), and gives them to the agent as tools ({@link tools},
 * {@link callTool}): one tool that calls a helper, or, with {@link codeMode}, one that runs a script with the helpers
 * in scope.
 * A change goes through {@link UiConfigMethods}, so change handlers run and the undo manager records it: pass the
 * undo manager of the app (the one its panels use) so the person and the agent share one history.
 *
 * Settings are addressed by paths of label slugs, `Diamond/dispersion`. The renderer keeps no copy of the tree:
 * every call reads the live configs. Its one piece of state is what the agent last saw ({@link seen}): refreshes of
 * the configs mark them, and {@link changes} reports their values against what the agent saw.
 *
 * ```ts
 * const agent = new UiConfigRendererAgent(viewer.getPlugin(UndoManagerPlugin)?.undoManager)
 * agent.appendChild(viewer.uiConfig)
 * agent.outline()                              // the top-level folders
 * await agent.set('diamond/dispersion', 0.04)  // undoable, change handlers run
 * ```
 */
export class UiConfigRendererAgent extends UiConfigRendererBase {
    readonly roots: UiObjectConfig[] = []
    /**
     * Whether the agent may run scripts ({@link run}, the `script` tool): JavaScript in the app, with the helpers as `h`
     * and the {@link scope}. Off by default: an app turns it on where an agent may run any code in it. Off, the agent
     * calls one helper at a time (the `call` tool).
     */
    codeMode = false
    /** What a script sees next to `h`, with {@link codeMode}: `{viewer, THREE}`, for example */
    scope: Record<string, unknown> = {}
    /**
     * With {@link codeMode}: asked before each script runs, with the script and the agent's reason for it. Return true
     * to run it, false to refuse, or a decision: refused with a note for the agent, or run as the person edited it.
     * An app shows the script to the person here (Run, Refuse with a note, Allow for this session, as the Blender
     * add-on of agent-socket does). Unset, scripts run without asking.
     */
    approveScript?: (script: {code: string, why: string}) => boolean | AgentScriptDecision | Promise<boolean | AgentScriptDecision>
    /** The names of the two tools ({@link tools}) */
    toolNames = {call: 'ui_call', script: 'ui_script'}
    private _appHelpers = new Map<string, AppHelper>()
    private _baseline = new Map<ConfigKey, SeenValue>()
    private _marked = new Set<ConfigKey>()
    private _agentSteps = new WeakSet<object>()
    // the props of the agent's set-value steps and the args of its presses: an undo step keeps them, so the agent knows
    // its own steps from the person's, also when the person changes something while the agent waits
    private _agentProps = new WeakSet<object>()
    // the path (folders and config) each set() step was made in: its undo runs the handlers of those folders
    private _stepChains = new WeakMap<object, UiObjectConfig[]>()
    // the undo steps done at seen(): a step done since is new (or replaced one, an edit that merged into it), a step
    // not done any more was undone
    private _seenSteps = new Set<object>()
    // scripts and tool calls, one at a time; the steps of the script that runs
    private _queue: Promise<unknown> = Promise.resolve()
    private _scriptSteps?: Set<object>
    // the parentOnChange that the agent gives the children of each folder, and the ones it gave (see _walk)
    private _parentHandlers = new WeakMap<UiObjectConfig, ChangeHandler>()
    private _ownParentHandlers = new WeakSet<ChangeHandler>()
    private _frameQueued = false

    constructor(undoManager?: JSUndoManager | false, methods?: UiConfigMethods) {
        // no frames of its own: a change that waits for a frame event (dispatchMode) gets one (see addEventListener)
        super(false, methods, undoManager ?? new JSUndoManager({bindHotKeys: false, limit: 1000, debug: false}))
        this._seenSteps = this._doneSteps()
    }

    get undoManager(): JSUndoManager | undefined {
        return super.undoManager
    }

    /**
     * The undo manager; the agent adds its undo presets only where it has none. An undo manager that a panel shares
     * keeps the panel's presets: the person's undo of a change then waits for the panel's frames, as without the agent.
     */
    set undoManager(value: JSUndoManager | undefined) {
        const kept = value ? {...value.presets} : undefined
        super.undoManager = value
        if (value && kept) Object.assign(value.presets, kept)
        if (value) value.presets[agentSetValueType] = (c: any) => {
            // the set-value preset of the manager (the panel's, when one shares it), at the time of the undo
            const base = () => value.presets[undoCommandTypes.setValue](c) as {undo: () => unknown, redo: () => unknown}
            return {
                undo: () => { this._rebind(c); return base().undo() },
                redo: () => { this._rebind(c); return base().redo() },
            }
        }
        // the steps already in another history are not changes (undefined while the base constructor sets it)
        if (this._seenSteps) this._seenSteps = this._doneSteps()
    }

    /**
     * The agent has no frames: a listener of a frame event (uiconfig.js waits for one for a `dispatchMode`, also in the
     * undo presets) gets the frame events soon after, once for the listeners added until then. A change that waits for
     * more than one (a button whose action then dispatches its change) gets one for each.
     */
    addEventListener(type: 'preFrame' | 'preRender' | 'postRender' | 'postFrame', listener: (event: IEvent<'preFrame' | 'preRender' | 'postRender' | 'postFrame'>) => void) {
        super.addEventListener(type, listener)
        if (this._frameQueued) return
        this._frameQueued = true
        queueMicrotask(() => {
            this._frameQueued = false
            for (const t of ['preFrame', 'preRender', 'postRender', 'postFrame'] as const) this.dispatchEvent({type: t})
        })
    }

    appendChild(config?: UiObjectConfig) {
        if (config && !this.roots.includes(config)) this.roots.push(config)
    }

    removeChild(config: UiObjectConfig) {
        const i = this.roots.indexOf(config)
        if (i < 0) return
        this.roots.splice(i, 1)
        this.disposeUiConfig(config)
    }

    /**
     * The agent draws nothing: it detaches itself from the config and the settings in it (its refresh listeners, the
     * folder handlers it gave), and leaves `uiRef`, which belongs to another renderer that draws the config.
     */
    disposeUiConfig(config?: UiObjectConfig) {
        const seen = new Set<UiObjectConfig>()
        const detach = (c: UiObjectConfig | undefined) => {
            if (!c || seen.has(c)) return
            seen.add(c)
            this.removeRefreshListener(c)
            if (c.parentOnChange && this._ownParentHandlers.has(c.parentOnChange)) c.parentOnChange = undefined
            this._baseline.delete(keyOf(c))
            this._marked.delete(keyOf(c))
            if (this._isFolder(c)) UiConfigMethods.GetChildren(c).forEach(detach)
        }
        detach(config)
    }

    // ---- helpers and tools ----

    /** Adds a helper of the app (a render, an export…): `help()` lists it, `call` and scripts reach it as `h.<name>` */
    addHelper(doc: AgentHelperDoc, fn: AgentHelperFn) {
        if (agentHelperDocs.some(d => d.name === doc.name)) throw new Error(`"${doc.name}" is a built-in helper`)
        this._appHelpers.set(doc.name, {doc, fn})
    }

    removeHelper(name: string) {
        this._appHelpers.delete(name)
    }

    /** Every helper's doc: the built-in ones, then the app's */
    get helperDocs(): AgentHelperDoc[] {
        return [...agentHelperDocs, ...[...this._appHelpers.values()].map(h => h.doc)]
    }

    /** The helpers as functions, as a script gets them (`h`) */
    get helpers(): Record<string, AgentHelperFn> {
        const h: Record<string, AgentHelperFn> = {}
        for (const d of agentHelperDocs) h[d.name] = (this as any)[d.name].bind(this)
        h.redo = this.redo.bind(this)
        for (const [name, {fn}] of this._appHelpers) h[name] = fn
        return h
    }

    /** Calls one helper by its name */
    async call(name: string, args: unknown[] = []): Promise<unknown> {
        const fn = this.helpers[name]
        if (!fn) throw new Error(`no helper "${name}": ${Object.keys(this.helpers).join(', ')}`)
        return fn(...args)
    }

    /**
     * Runs a script (the body of an async function) with the helpers as `h` and the {@link scope}; needs
     * {@link codeMode}, and the person's yes when {@link approveScript} is set. The settings it changes through the
     * helpers are one undo step ("script: <why>"): its set() and press() steps, and the steps app helpers record with
     * {@link recordStep}. A change the person makes in a panel while the script waits stays the person's own step, where it
     * happened: the script is then one step for each part before and after it (an undo takes each change back to the
     * value it changed), and changes a script makes directly on objects are not in the undo history. Scripts and tool
     * calls run one at a time, in the order they came: the steps of a script are those recorded while it runs.
     */
    async run(code: string, why = ''): Promise<unknown> {
        if (!this.codeMode) throw new Error('scripts are off here (codeMode): call the helpers one at a time')
        // the person's yes before the queue: a script that waits for it does not hold up other calls
        const approved = await this._approve(code, why)
        return this._serial(async() => this._run(approved))
    }

    /** The person's decision on a script ({@link approveScript}): the code to run, or an error with their note */
    private async _approve(code: string, why: string) {
        if (!this.approveScript) return {code, why, edited: false}
        const d = await this.approveScript({code, why})
        const decision: AgentScriptDecision = typeof d === 'boolean' ? {run: d} : d
        if (!decision.run) throw new Error('Not run: the person refused the script' + (decision.note ? ': ' + decision.note : '.'))
        const ran = typeof decision.code === 'string' ? decision.code : code
        return {code: ran, why, edited: ran !== code}
    }

    /** Runs one after the other: a script or a tool call waits for the one before (each groups only its own steps) */
    private async _serial<T>(fn: () => Promise<T>): Promise<T> {
        const next = this._queue.then(fn)
        this._queue = next.catch(() => undefined)
        return next
    }

    private async _run({code, why, edited}: {code: string, why: string, edited: boolean}): Promise<unknown> {
        const names = Object.keys(this.scope).filter(k => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'h')
        // eslint-disable-next-line @typescript-eslint/no-implied-eval
        const fn = new Function('h', ...names, `"use strict"; return (async () => {\n${code}\n})()`) as (...a: unknown[]) => Promise<unknown>
        const steps = new Set<object>()
        this._scriptSteps = steps
        try {
            const value = await fn(this.helpers, ...names.map(k => this.scope[k]))
            // the note before the result's own items: resultContent() finds images at the top level of the result
            return edited ? [`The person edited the script before it ran; what ran:\n${code}`, ...Array.isArray(value) ? value : [value]] : value
        } finally {
            this._scriptSteps = undefined
            this._groupSteps(steps, 'script' + (why ? ': ' + why : ''))
        }
    }

    /**
     * A script's undo steps (`own`: those it recorded, found by identity, so a full history that drops its oldest steps
     * does not move them) as one step, so one undo takes the whole script back. A step of the person between two of them
     * (in a panel, while the script waited for a helper) stays where it is, and parts the script.
     */
    private _groupSteps(own: Set<object>, label: string) {
        const um = this.undoManager
        if (!um || own.size < 2) return
        // the runs of the script's steps among the steps done, in the order of the history (an undo takes back each
        // change from the value it changed)
        const runs: {at: number, steps: any[]}[] = []
        let run: {at: number, steps: any[]} | undefined
        for (let i = 0; i <= um.sp; i++) {
            const st = um.stack[i]
            if (!own.has(st)) { run = undefined; continue }
            if (!run) runs.push(run = {at: i, steps: []})
            run.steps.push(st)
        }
        if (!runs.some(r => r.steps.length > 1)) return // none, or each step alone already
        const resolve = (c: any) => (c.type ? um.presets[c.type](c) : c) as {undo: () => unknown, redo: () => unknown}
        // one after the other, as the script ran them: a step waits for the one before (an async action that makes an
        // object, then the settings of that object)
        const replay = async(list: any[], undo: boolean) => {
            for (const c of list) {
                this._rebind(c)
                const r = resolve(c)
                await (undo ? r.undo() : r.redo())
            }
        }
        // the last run first, so the places of the runs before it stay
        for (let i = runs.length - 1; i >= 0; i--) {
            const {at, steps} = runs[i]
            if (steps.length < 2) continue
            const part = runs.length > 1 ? `, part ${i + 1} of ${runs.length}` : ''
            const group = {
                label: `${label}${part} (${steps.length} changes)`,
                // the steps it holds: who reads the history (changes(), undo()) knows the settings it changes
                steps,
                undo: async() => replay([...steps].reverse(), true),
                redo: async() => replay(steps, false),
            }
            this._agentSteps.add(group)
            um.stack.splice(at, steps.length, group)
            um.sp -= steps.length - 1
        }
    }

    /** The tools to give the agent: `ui_script` with {@link codeMode}, else `ui_call` ({@link toolNames}) */
    tools(): AgentTool[] {
        const docs = this.helperDocs.map(d => '- ' + d.signature + ': ' + d.description).join('\n')
        if (this.codeMode) {
            const scope = Object.keys(this.scope)
            return [{
                name: this.toolNames.script,
                description: 'Run JavaScript in the app: the body of an async function. `h` has the helpers' +
                    (scope.length ? `, and ${scope.join(', ')} are in scope` : '') + '. Return a value to see it ' +
                    '(an image block {type: "image", data, mimeType} shows as an image). Each result starts with what changed ' +
                    'since your last call. Helpers:\n' + docs,
                inputSchema: {type: 'object', properties: {
                    code: {type: 'string', description: 'the script'},
                    why: {type: 'string', description: 'what it does, in a line, for the person' + (this.approveScript ? ', who approves it before it runs' : '')},
                }, required: ['code']},
            }]
        }
        return [{
            name: this.toolNames.call,
            description: 'Call one helper of the app\'s settings, with its arguments in order. Each result starts with what ' +
                'changed since your last call. Helpers:\n' + docs,
            inputSchema: {type: 'object', properties: {
                helper: {type: 'string', enum: Object.keys(this.helpers)},
                args: {type: 'array', description: 'the arguments, in order'},
            }, required: ['helper']},
        }]
    }

    /**
     * Answers a call of one of {@link tools}: what changed since the last call (then {@link seen}), and the result as
     * text, with the image blocks the result holds as images.
     */
    async callTool(name: string, args: Record<string, any> = {}): Promise<AgentToolResult> {
        // a script waits for the person's yes before the queue (see run)
        const isScript = name === this.toolNames.script && this.codeMode
        let approved: Awaited<ReturnType<UiConfigRendererAgent['_approve']>> | Error | undefined
        if (isScript) approved = await this._approve(String(args.code ?? ''), String(args.why ?? '')).catch((e: any) => e instanceof Error ? e : new Error(String(e)))
        return this._serial(async() => this._callTool(name, args, approved))
    }

    private async _callTool(name: string, args: Record<string, any>, approved?: Awaited<ReturnType<UiConfigRendererAgent['_approve']>> | Error): Promise<AgentToolResult> {
        const changed = this.changes()
        this.seen()
        const head: AgentContent[] = changed.startsWith('No changes') ? [] : [{type: 'text', text: changed}]
        try {
            let value: unknown
            if (approved instanceof Error) throw approved
            if (approved) value = await this._run(approved)
            else if (name === this.toolNames.call) value = await this.call(String(args.helper ?? ''), Array.isArray(args.args) ? args.args : args.args === undefined ? [] : [args.args])
            else throw new Error(`no tool "${name}"`)
            // what the agent did, it knows; what the person changed while it ran (a render that waits, a script that
            // waits for the person's yes), or the script changed directly on objects, it is told before it is seen
            const during = this._changed().filter(c => c.by !== 'agent')
            this.seen()
            const tail: AgentContent[] = during.length ? [{type: 'text', text: this._changesText(during, 8, 'while it ran')}] : []
            return {content: [...head, ...resultContent(value), ...tail]}
        } catch (e: any) {
            return {content: [...head, {type: 'text', text: String(e?.message ?? e)}], isError: true}
        }
    }

    // ---- the tree ----

    /** Visits the configs depth first (hidden ones only with `hidden`); `visit` returns false to skip the children */
    private _walk(visit: (n: Node, depth: number) => boolean | void, hidden = false) {
        const go = (configs: UiObjectConfig[], parents: UiObjectConfig[], prefix: string, depth: number) => {
            const parent = parents[parents.length - 1]
            const used = new Set<string>()
            for (const c of configs) {
                if (!c) continue
                // the folder handlers (parentOnChange) are set by the changes (set, press) for the path they use: a
                // config at two places runs the handlers of the folder it was changed in, also on undo
                if (parent) UiConfigMethods.SetupPropertyForwarding(c, parent)
                // a config with children and no type is a folder; InitUiConfig would make it an input
                if (c.type === undefined && c.children !== undefined) c.type = 'folder'
                UiConfigMethods.InitUiConfig(c)
                this.addRefreshListener(c)
                // the path of each sibling, hidden or not: the paths that outline() gives are those that get() reads
                let seg = slug(UiConfigMethods.GetLabel(c))
                for (let i = 2; used.has(seg); i++) seg = seg.replace(/-\d+$/, '') + '-' + i
                used.add(seg)
                if (!hidden && getOrCall(c.hidden, c)) continue
                const path = prefix + seg
                if (visit({path, config: c, parents}, depth) === false) continue
                if (this._isFolder(c)) go(UiConfigMethods.GetChildren(c), [...parents, c], path + '/', depth + 1)
            }
        }
        go(this.roots, [], '', 0)
    }

    private _isFolder(c: UiObjectConfig) {
        return c.type === 'folder' || c.type === 'panel' || c.type === undefined && c.children !== undefined
    }

    /**
     * A setting the panels show disabled: read-only or disabled itself, or in a disabled folder (as uiconfig.js/dom and
     * Tweakpane disable what is in a disabled folder)
     */
    private _readOnly(n: Node) {
        const c = n.config
        // a monitor is a readout in every panel (Tweakpane's monitor blade, uiconfig.js/dom's readout)
        return c.type === 'monitor' || !!(getOrCall(c.readOnly, c) || getOrCall(c.disabled, c)) || n.parents.some(f => !!getOrCall(f.disabled, f))
    }

    /**
     * Points the folder handlers along a path (the root's folder down to the config) at the folders of that path, so a
     * change runs onChange of the folders that hold it, as in a panel (Tweakpane sets the same handler on the children
     * it draws). A handler another renderer set is kept.
     */
    private _bindChain(chain: UiObjectConfig[]) {
        // the root of the path is in no folder: a handler the agent gave it before (in a folder it left) goes
        const root = chain[0]
        if (root?.parentOnChange && this._ownParentHandlers.has(root.parentOnChange)) root.parentOnChange = undefined
        for (let i = 1; i < chain.length; i++) {
            const c = chain[i]
            if (!c.parentOnChange || this._ownParentHandlers.has(c.parentOnChange)) c.parentOnChange = this._parentHandler(chain[i - 1])
        }
    }

    /**
     * Before an undo or redo of the agent's step: the folders of the path it was made in, while they still hold it; the
     * folders that hold it now when it moved since
     */
    private _rebind(step: any) {
        const chain = step?.props ? this._stepChains.get(step.props) : undefined
        if (!chain) return
        const holds = (folder: UiObjectConfig, c: UiObjectConfig) => UiConfigMethods.GetChildren(folder).some(x => x === c || !!c.uuid && x.uuid === c.uuid)
        const isRoot = (c: UiObjectConfig) => this.roots.some(r => r === c || !!c.uuid && r.uuid === c.uuid)
        let at = chain
        // the path still holds: its root is still one of the roots, and each folder still holds the next
        for (let i = 0; i < chain.length; i++) {
            if (i === 0 ? isRoot(chain[0]) : holds(chain[i - 1], chain[i])) continue
            // moved since: the folders that hold it now (the first place in the tree), or none when it left the tree
            const c = chain[chain.length - 1]
            const found: UiObjectConfig[][] = []
            this._walk((n) => {
                if (found.length) return false
                if (n.config === c || !!c.uuid && n.config.uuid === c.uuid) found.push([...n.parents, n.config])
            }, true)
            if (!found.length) return
            at = found[0]
            break
        }
        this._bindChain(at)
    }

    /** The `parentOnChange` of the children of a folder: the change event goes to the folder's handlers */
    private _parentHandler(folder: UiObjectConfig) {
        let handler = this._parentHandlers.get(folder)
        if (!handler) {
            handler = (ev, ...args) => UiConfigMethods.DispatchOnChangeSync(folder, {...ev}, ...args)
            this._parentHandlers.set(folder, handler)
            this._ownParentHandlers.add(handler)
        }
        return handler
    }

    private _node(path: string): Node {
        const want = path.replace(/^\/+|\/+$/g, '')
        let found: Node | undefined
        this._walk((n) => {
            if (found) return false
            if (n.path === want) { found = n; return false }
            return want.startsWith(n.path + '/')
        }, true)
        if (!found) throw new Error(`no setting at "${path}": outline() or find() list the paths`)
        return found
    }

    private _read(c: UiObjectConfig) {
        return this.methods.getValue(c as UiObjectConfig<any>, undefined)
    }

    private _line(n: Node, aliases?: Map<string, string>): string {
        const c = n.config, type = String(c.type ?? 'folder'), label = UiConfigMethods.GetLabel(c)
        if (this._isFolder(c)) return `${n.path}/ · ${label} (${type}, ${UiConfigMethods.GetChildren(c).length})`
        if (type === 'button') return `${n.path} · ${label} (button)`
        const seen = seenValue(this._read(c))
        this._baseline.set(keyOf(c), seen)
        const value = seen.text
        const extra: string[] = [type]
        const kind = kindOf(c)
        if (['slider', 'number', ...VECTOR_KINDS].includes(kind) && c.bounds !== undefined) {
            const {min, max} = UiConfigMethods.GetBounds(c, type !== 'slider')
            extra.push(`${agentValueText(min)}…${agentValueText(max)}`)
        }
        const unit = getOrCall(c.unit, c)
        if (unit) extra.push(String(unit))
        if (kind === 'dropdown') extra.push('options: ' + this._options(c).map(o => o.label).join(' | '))
        if (this._readOnly(n)) extra.push('read-only')
        if (this._hidden(n)) extra.push('hidden')
        const alias = aliases?.get(n.path)
        if (alias) extra.push('same as ' + alias)
        return `${n.path} · ${label}: ${value} (${extra.join(', ')})`
    }

    /** Hidden in the panels: itself or a folder that holds it (as an app hides the folders of another mode) */
    private _hidden(n: Node) {
        return [...n.parents, n.config].some(c => !!getOrCall(c.hidden, c))
    }

    /**
     * The paths of the settings bound to the same property as one before them in the tree (a plugin's setting that the
     * viewer's settings show too, maybe the same config at two places), each with the path of the first
     */
    private _aliases() {
        const first = new WeakMap<object, Map<string, string>>(), out = new Map<string, string>()
        this._walk((n) => {
            const c = n.config
            if (this._isFolder(c) || c.type === 'button') return
            const [target, key] = UiConfigMethods.GetBinding(c)
            if (!target || typeof target !== 'object') return
            let keys = first.get(target)
            if (!keys) first.set(target, keys = new Map())
            const at = keys.get(String(key))
            if (at === undefined) keys.set(String(key), n.path)
            else if (at !== n.path) out.set(n.path, at)
        }, true)
        return out
    }

    private _options(c: UiObjectConfig) {
        return UiConfigMethods.GetChildren(c).map(o => ({label: UiConfigMethods.GetLabel(o), value: o.value ?? UiConfigMethods.GetLabel(o)}))
    }

    // ---- the helpers ----

    outline(path = '', depth = 1): string {
        const lines: string[] = [], aliases = this._aliases()
        if (!path) this._walk((n, d) => { lines.push('  '.repeat(d) + this._line(n, aliases)); return d < depth - 1 })
        else {
            const top = this._node(path)
            lines.push(this._line(top, aliases))
            const base = top.path.split('/').length
            this._walk((n) => {
                if (n.path === top.path) return true
                if (!n.path.startsWith(top.path + '/')) return top.path.startsWith(n.path + '/')
                const d = n.path.split('/').length - base
                lines.push('  '.repeat(d) + this._line(n, aliases))
                return d < depth
            })
        }
        return lines.join('\n') || '(nothing to show)'
    }

    find(query: string, limit = 20): string {
        const q = query.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean)
        const found: {n: Node, rank: number}[] = []
        // hidden settings too (an app hides the folders of another mode), after the shown ones and marked: set() works
        // on them as on the others
        this._walk((n) => {
            const label = UiConfigMethods.GetLabel(n.config).toLowerCase()
            if (!words.every(w => (n.path + ' ' + label).includes(w))) return
            // the label itself first, then labels that start with the query, then the rest, each in tree order
            found.push({n, rank: (this._hidden(n) ? 3 : 0) + (label === q ? 0 : label.startsWith(q) ? 1 : 2)})
        }, true)
        found.sort((a, b) => a.rank - b.rank)
        const aliases = this._aliases()
        const lines = found.slice(0, limit).map(f => this._line(f.n, aliases))
        const more = found.length - lines.length
        return (lines.join('\n') || `(nothing matches "${query}")`) + (more > 0 ? `\n(and ${more} more)` : '')
    }

    get(path: string): any {
        const n = this._node(path)
        const v = this._read(n.config)
        this._baseline.set(keyOf(n.config), seenValue(v))
        return v
    }

    info(path: string): Record<string, unknown> {
        const n = this._node(path), c = n.config, type = String(c.type ?? 'folder')
        const out: Record<string, unknown> = {path: n.path, label: UiConfigMethods.GetLabel(c), type}
        if (!this._isFolder(c) && type !== 'button') {
            out.value = agentValueText(this.get(path))
            const kind = kindOf(c)
            if (['slider', 'number', ...VECTOR_KINDS].includes(kind)) Object.assign(out, UiConfigMethods.GetBounds(c, kind !== 'slider'))
            if (kind === 'dropdown') out.options = this._options(c)
        } else if (this._isFolder(c)) out.children = UiConfigMethods.GetChildren(c).length
        out.unit = getOrCall(c.unit, c)
        out.readOnly = this._readOnly(n)
        out.hidden = !!getOrCall(c.hidden, c)
        return out
    }

    async set(pathOrValues: string | Record<string, any>, value?: any): Promise<string[]> {
        const writes = typeof pathOrValues === 'string' ? {[pathOrValues]: value} : pathOrValues
        const out: string[] = []
        for (const [path, v] of Object.entries(writes)) {
            try {
                const n = this._node(path), {config: c, path: p} = n
                if (this._isFolder(c)) throw new Error('a folder: outline() lists its settings')
                if (c.type === 'button') throw new Error('a button: press() it')
                if (this._readOnly(n)) throw new Error('read-only')
                const before = this._read(c)
                const given = this._convert(c, before, v)
                const next = this._clamp(c, given)
                const props = {last: true}
                this._agentProps.add(props)
                const chain = [...n.parents, c]
                this._bindChain(chain)
                this._stepChains.set(props, chain)
                await this.methods.setValue(c as UiObjectConfig<any>, next, props)
                const um = this.undoManager
                if (um) for (let i = um.sp; i >= 0 && i > um.sp - 20; i--) {
                    const st = um.stack[i] as any
                    if (st?.props !== props) continue
                    // its undo restores the folder handlers of this path first, whoever undoes it
                    if (st.type === undoCommandTypes.setValue) st.type = agentSetValueType
                    this._scriptSteps?.add(st)
                    break
                }
                // the panels that show it draw the new value, as after an undo (SetValue runs the change handlers only).
                // No arguments: the defaults (not deep, postFrame) are the same in every renderer, and older renderers
                // (webgi v0's Tweakpane) take the mode first, uiRefresh(mode, deep), where `false` broke the refresh
                c.uiRefresh?.()
                const seen = seenValue(this._read(c))
                this._baseline.set(keyOf(c), seen)
                const now = seen.text
                const clamped = next !== given ? ` (${agentValueText(given)} is outside ${this._boundsText(c)})` : ''
                out.push(`${p}: ${agentValueText(before)} → ${now}${clamped}`)
            } catch (e: any) {
                out.push(`${path}: not set (${e?.message ?? e})`)
            }
        }
        return out
    }

    async press(path: string): Promise<void> {
        const n = this._node(path)
        if (n.config.type !== 'button') throw new Error(`${path}: not a button (set() changes a setting)`)
        this._bindChain([...n.parents, n.config])
        // as set(): what the panel shows disabled, the agent cannot press
        if (this._readOnly(n)) throw new Error(`${path}: read-only (disabled)`)
        // the step it records (an undoable action) keeps these args: the agent's, as in set()
        const args: unknown[] = []
        this._agentProps.add(args)
        const um = this.undoManager, before = new Set(um?.stack)
        await this.methods.clickButton(n.config, {args})
        if (!um) return
        // the step that keeps these args is the agent's (a person's press of the same button meanwhile has its own
        // args); a button that sends no args (sendArgs: false) gives no args to tell them apart: its new steps
        const added = um.stack.filter(st => !before.has(st) && (st as Step)?.uid === n.config)
        const own = added.filter(st => (st as any).args === args)
        for (const st of own.length ? own : added) {
            this._agentSteps.add(st)
            this._scriptSteps?.add(st)
        }
    }

    changes(limit = 8): string {
        return this._changesText(this._changed(), limit)
    }

    /** The settings changed since seen(), from what the agent saw */
    private _changed() {
        const changed: Changed[] = []
        // refreshed configs, and the configs of the undo steps since seen() (a panel may change a value without a refresh)
        const byConfig = this._stepsSinceSeen()
        const marked = new Set([...this._marked, ...byConfig.keys()])
        if (marked.size) {
            this._walk((n) => {
                const k = keyOf(n.config)
                if (!marked.has(k) || this._isFolder(n.config) || n.config.type === 'button') return
                // the value the agent saw, else the first undo step's: a refresh alone says only "maybe changed"
                const step = byConfig.get(k)
                const from = this._baseline.get(k) ?? step?.from
                const to = seenValue(this._read(n.config))
                if (from === undefined || from.key === to.key) return
                // a change the short text does not show (1 and 1.00001): all of both, when that is short
                const full = from.text === to.text && from.key.length + to.key.length <= 200
                changed.push({path: n.path, from: full ? from.key : from.text, to: full ? to.key : to.text, by: step?.by})
            }, true)
        }
        return changed
    }

    private _changesText(changed: Changed[], limit = 8, when = 'since your last turn') {
        if (!changed.length) return `No changes ${when}.`
        if (changed.length <= limit) {
            return `Changed ${when}:\n` + changed.map(c => `- ${c.path}: ${c.from ?? '?'} → ${c.to}${c.by ? ` (by ${c.by})` : ''}`).join('\n')
        }
        const groups = new Map<string, number>()
        for (const c of changed) {
            const g = c.path.split('/')[0]
            groups.set(g, (groups.get(g) ?? 0) + 1)
        }
        const steps = this._stepLabels()
        return `${changed.length} settings changed ${when}: ` + [...groups].map(([g, n]) => `${g} ${n}`).join(', ') +
            (steps.length ? `\nSteps: ${steps.join('; ')}` : '') + '\noutline() or get() read what you need.'
    }

    seen(): void {
        const marked = new Set([...this._marked, ...this._stepsSinceSeen().keys()])
        if (marked.size) this._walk((n) => {
            const k = keyOf(n.config)
            if (marked.has(k) && this._baseline.has(k)) this._baseline.set(k, seenValue(this._read(n.config)))
        }, true)
        this._marked.clear()
        this._seenSteps = this._doneSteps()
    }

    history(limit = 10): string {
        const um = this.undoManager
        if (!um || !um.stack.length) return 'No undo steps.'
        const paths = this._pathsOf()
        const from = Math.max(0, um.stack.length - limit)
        return (um.stack.slice(from) as Step[]).map((s, i) => {
            const k = from + i
            return `#${k} ${this._stepText(s, paths)}${k > um.sp ? ' (undone)' : ''}`
        }).join('\n')
    }

    async undo(n = 1): Promise<string[]> {
        return this._undoRedo(n, true)
    }

    async redo(n = 1): Promise<string[]> {
        return this._undoRedo(n, false)
    }

    /** Undoes or redoes n steps; the agent then knows their values (its baseline), and gets one line per step */
    private async _undoRedo(n: number, undo: boolean): Promise<string[]> {
        const um = this.undoManager
        if (!um) return []
        const paths = this._pathsOf(), steps: Step[] = []
        // a manager that runs its commands in order (settled(), ts-browser-helpers 0.25): through it, so the agent's
        // steps and the person's run one after the other
        const queued = typeof (um as {settled?: unknown}).settled === 'function'
        if (queued) await (um as unknown as {settled: () => Promise<void>}).settled()
        for (let i = 0; i < n; i++) {
            if (undo ? !um.canUndo() : !um.canRedo()) break
            const s = (undo ? um.stack[um.sp] : um.stack[um.sp + 1]) as Step
            steps.push(s)
            this._rebind(s)
            if (queued) {
                if (undo) um.undo(); else um.redo()
                await (um as unknown as {settled: () => Promise<void>}).settled()
                continue
            }
            // an older manager: as its undo() and redo() do, which drop the promise of the step; the agent waits for
            // each step (an async action, a script's step) before the next, and before it answers
            if (undo) um.sp--; else um.sp++
            const cmd = um._rc(s as JSUndoManagerCommand)
            await (undo ? cmd.undo() : cmd.redo())
        }
        await new Promise(r => setTimeout(r, 0)) // the undo presets set the value asynchronously
        // what the agent undid or redid, it knows: not a change of the person's
        for (const st of steps.flatMap(stepsIn)) if (st.uid) this._baseline.set(keyOf(st.uid), seenValue(this._read(st.uid)))
        return steps.map(s => (undo ? 'undid ' : 'redid ') + this._stepText(s, paths))
    }

    help(name?: string): string {
        const docs = name ? this.helperDocs.filter(d => d.name === name) : this.helperDocs
        return docs.map(d => `${d.signature}\n  ${d.description}`).join('\n') || `no helper "${name}"`
    }

    // ---- internals ----

    /** A value as the setting takes it: of the current value's type; an object value (a color, a vector) on a copy */
    private _convert(c: UiObjectConfig, current: any, v: any) {
        if (kindOf(c) === 'dropdown') {
            // only its options, as the panels offer them
            const options = this._options(c)
            const option = options.find(o => o.label === v || o.value === v)
            if (!option) throw new Error(`not an option: ${agentValueText(v)}; options: ${options.map(o => o.label).join(' | ')}`)
            return option.value
        }
        if (typeof current === 'boolean' && typeof v !== 'boolean') throw new Error(`a true/false setting, not ${agentValueText(v)}`)
        if (c.type === 'color' && typeof current === 'number' && typeof v === 'string') {
            // a color as a number (0xrrggbb), as the color field of uiconfig.js/dom keeps it
            const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim())
            if (!m) throw new Error(`a color "#rrggbb", not ${agentValueText(v)}`)
            const hex = m[1].length === 3 ? m[1].replace(/./g, ch => ch + ch) : m[1]
            return parseInt(hex, 16)
        }
        if (typeof current === 'number' && typeof v === 'number' && !Number.isFinite(v)) throw new Error(`a number setting, not ${agentValueText(v)}`)
        if (typeof current === 'number' && typeof v !== 'number') {
            const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
            if (!Number.isFinite(n)) throw new Error(`a number setting, not ${agentValueText(v)}`)
            return n
        }
        if (typeof current === 'string' && typeof v !== 'string' && kindOf(c) !== 'dropdown') throw new Error(`a text setting, not ${agentValueText(v)}`)
        const axes = current && typeof current === 'object' ? vectorAxes(current) : undefined
        if (axes) return this._vector(current, axes, v)
        if (current && typeof current === 'object' && typeof current.clone === 'function' && !(v && v.constructor === current.constructor)) {
            const copy = current.clone()
            if (typeof v === 'string' && typeof copy.set === 'function') copy.set(v)
            else if (Array.isArray(v) && typeof copy.fromArray === 'function') copy.fromArray(v)
            else if (v && typeof v === 'object') Object.assign(copy, v)
            else throw new Error(`a ${current.constructor?.name ?? 'object'} value: give "#rrggbb", [x, y, z] or an object`)
            return copy
        }
        return v
    }

    /**
     * A vector or a color as the setting takes it, on a copy: "#rrggbb" (a color), all its numbers in an array, or some of
     * them in an object ({y: 2}). Any other length, a component it does not have or a value that is not a number is refused.
     */
    private _vector(current: any, axes: (string | number)[], v: any) {
        const names = axes.map(String).join(', ')
        const num = (x: any, a: string | number) => {
            const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN
            if (!Number.isFinite(n)) throw new Error(`${a} is not a number: ${agentValueText(x)}`)
            return n
        }
        const isArray = Array.isArray(v)
        if (!isArray && v && typeof v === 'object' && v.constructor === current.constructor && v.constructor !== Object) {
            // a value of its own class (a Vector3 from a script): taken as it is, when its numbers are numbers; a plain
            // object ({y: 4}) is a change of some components, below
            for (const a of axes) num(v[a], a)
            return v
        }
        const copy: any = Array.isArray(current) ? [...current] : typeof current.clone === 'function' ? current.clone() : {...current}
        if (typeof v === 'string' && !Array.isArray(current) && typeof copy.set === 'function') {
            copy.set(v)
            for (const a of axes) num(copy[a], a)
            return copy
        }
        if (isArray) {
            if (v.length !== axes.length) throw new Error(`${axes.length} numbers [${names}], not ${v.length}: ${agentValueText(v)}`)
            axes.forEach((a, i) => { copy[a] = num(v[i], a) })
            return copy
        }
        if (!v || typeof v !== 'object') throw new Error(`[${names}] as numbers${copy.set && !Array.isArray(current) ? ', or "#rrggbb"' : ''}, not ${agentValueText(v)}`)
        for (const k of Object.keys(v)) {
            const a = axes.find(x => String(x) === k)
            if (a === undefined) throw new Error(`no component ${k}; it has ${names}`)
            copy[a] = num(v[k], a)
        }
        return copy
    }

    /**
     * A value kept in the bounds of the setting, as the fields of the panels keep a typed one: a number (a slider is 0 to 1
     * without bounds), or each component of a vector. The same value when it is inside them.
     */
    private _clamp(c: UiObjectConfig, v: any) {
        if (kindOf(c) === 'dropdown') return v
        const {min, max} = UiConfigMethods.GetBounds(c, c.type !== 'slider')
        const clamp = (n: number) => Math.min(max, Math.max(min, n))
        if (typeof v === 'number') return clamp(v)
        if (!v || typeof v !== 'object' || !VECTOR_KINDS.includes(kindOf(c))) return v
        const axes: (string | number)[] = Array.isArray(v) ? v.map((_: any, i: number) => i) : ['x', 'y', 'z', 'w'].filter(a => typeof v[a] === 'number')
        if (axes.every(a => clamp(v[a]) === v[a])) return v
        // on a copy: the value given can be the agent's own (an array) or one _convert made
        const out: any = Array.isArray(v) ? [...v] : typeof v.clone === 'function' ? v.clone() : {...v}
        for (const a of axes) out[a] = clamp(out[a])
        return out
    }

    private _boundsText(c: UiObjectConfig) {
        const {min, max} = UiConfigMethods.GetBounds(c, c.type !== 'slider')
        return `${agentValueText(min)}…${agentValueText(max)}`
    }

    /**
     * Records an undo step of an app helper as the agent's: it shows as the agent's in history() and changes(), and is
     * in the undo step of the script that called the helper. A step recorded on the undo manager directly is the person's.
     */
    recordStep(command: {label?: string, undo: () => unknown, redo: () => unknown} | Record<string, any>) {
        const um = this.undoManager
        if (!um) return
        this._agentSteps.add(command)
        this._scriptSteps?.add(command)
        um.record(command as any)
    }

    /** Whether the agent made an undo step: a set() or press() of it, or a script's step */
    private _isAgent(s: any) {
        return !!s && (this._agentSteps.has(s) || !!s.props && this._agentProps.has(s.props) || !!s.args && this._agentProps.has(s.args))
    }

    private _pathsOf() {
        const paths = new Map<ConfigKey, string>()
        this._walk((n) => { paths.set(keyOf(n.config), n.path) }, true)
        return paths
    }

    private _stepText(s: Step | undefined, paths: Map<ConfigKey, string>) {
        const by = s && this._isAgent(s) ? 'agent' : 'person'
        if (s && 'val' in s && s.uid) return `${paths.get(keyOf(s.uid)) ?? UiConfigMethods.GetLabel(s.uid)}: ${agentValueText(s.lastVal)} → ${agentValueText(s.val)} (by ${by})`
        return `${s?.label ?? (s?.uid ? UiConfigMethods.GetLabel(s.uid) : s?.type) ?? 'step'} (by ${by})`
    }

    /** The undo steps since seen(): the new ones, and the one it saw last when an edit replaced it since (a merge) */
    private _stepsSince() {
        const done = this._doneSteps()
        return {
            // in the order they were done
            done: [...done].filter(st => !this._seenSteps.has(st)) as Step[],
            // the last one first, as they were undone
            undone: [...this._seenSteps].filter(st => !done.has(st)).reverse() as Step[],
        }
    }

    /** The undo steps done now: those up to the stack pointer */
    private _doneSteps() {
        const um = this.undoManager
        return new Set<object>(um ? um.stack.slice(0, um.sp + 1) : [])
    }

    /** The configs of the undo steps since seen(): who changed each last, and its value before the first step */
    private _stepsSinceSeen() {
        const steps = new Map<ConfigKey, {by: string, from?: SeenValue}>()
        const {done, undone} = this._stepsSince()
        // an undone step: its value was the one it set (the agent's own undo() marks what it undid seen)
        // a script's step: the steps it holds, the last one first when undone
        for (const group of undone) for (const s of [...stepsIn(group)].reverse()) {
            if (!s?.uid) continue
            const first = steps.get(keyOf(s.uid))
            steps.set(keyOf(s.uid), {by: 'person', from: first ? first.from : 'val' in s ? seenValue(s.val) : undefined})
        }
        for (const group of done) for (const s of stepsIn(group)) {
            if (!s?.uid) continue
            const first = steps.get(keyOf(s.uid))
            steps.set(keyOf(s.uid), {by: this._isAgent(group) ? 'agent' : 'person', from: first ? first.from : 'lastVal' in s ? seenValue(s.lastVal) : undefined})
        }
        return steps
    }

    private _stepLabels() {
        if (!this.undoManager) return []
        const paths = this._pathsOf()
        const {done, undone} = this._stepsSince()
        return [...undone.map(s => 'undid ' + this._stepText(s, paths)), ...done.map(s => this._stepText(s, paths))].slice(-5)
    }

    /** A refresh of a config marks it (and its settings, for a deep refresh) as maybe changed */
    protected _createRefreshListener(config: UiObjectConfig): UiRefreshListener {
        return (deep = false) => {
            this._marked.add(keyOf(config))
            if (deep && this._isFolder(config)) {
                const mark = (c: UiObjectConfig) => { this._marked.add(keyOf(c)); if (this._isFolder(c)) UiConfigMethods.GetChildren(c).forEach(mark) }
                UiConfigMethods.GetChildren(config).forEach(mark)
            }
        }
    }

    protected _refreshUiConfigObject(): void {
        // nothing is drawn: refreshes only mark (see _createRefreshListener)
    }
}

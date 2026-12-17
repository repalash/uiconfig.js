import type {UiConfigRendererAgent} from './UiConfigRendererAgent'

/** A tool as agent-socket's SDK (`@agent-socket/sdk`) registers it */
export interface AgentSocketTool {
    method?: string
    path: string
    description: string
    // agent-socket's field name
    // eslint-disable-next-line @typescript-eslint/naming-convention
    input_schema?: unknown
    handler: (call: {body?: string}) => unknown
}

/**
 * The agent renderer's tools ({@link UiConfigRendererAgent.tools}) as agent-socket tools, to give any agent a link to
 * the app (agent-socket's relay, https://github.com/blitzdotdev/agent-socket):
 *
 * ```ts
 * import {connect} from '@agent-socket/sdk'
 * let session
 * const {agentsMd, tools} = agentSocketTools(agent, {completeTask: (id, r) => session.completeTask(id, r)})
 * session = await connect({baseUrl: 'https://agentsocket.dev', appId: 'my-app', agentsMd, tools})
 * const link = await session.mintAgentToken({label: 'my-app'})   // paste link.url into the agent
 * ```
 *
 * A reply is in MCP's tool-result shape, `{content: [{type: 'text', text}, {type: 'image', data, mimeType}]}`, which
 * agent-socket gives to the agent as it is: the text as text and the images as images (an older relay or SDK passes it
 * on as JSON).
 * A call that takes longer than `waitMs` (a person approving a script) answers `202` and finishes with `completeTask`.
 * The tool list is read now: call it again and send `update_tools` when `codeMode` or the helpers change.
 */
export function agentSocketTools(agent: UiConfigRendererAgent, options: {
    completeTask?: (taskId: string, result: {status?: number, body?: unknown}) => unknown
    waitMs?: number
} = {}): {agentsMd: string, tools: AgentSocketTool[]} {
    const waitMs = options.waitMs ?? 25000
    const tools = agent.tools().map((t): AgentSocketTool => ({
        method: 'POST',
        path: '/' + t.name,
        description: t.description,
        // eslint-disable-next-line @typescript-eslint/naming-convention
        input_schema: t.inputSchema,
        handler: async({body}) => {
            let args: Record<string, unknown>
            try {
                args = body ? JSON.parse(body) : {}
            } catch {
                return {status: 400, body: {error: 'the body is JSON: ' + JSON.stringify(Object.keys(t.inputSchema.properties))}}
            }
            const reply = agent.callTool(t.name, args).then(r => ({
                status: r.isError ? 422 : 200,
                // MCP's tool-result shape: agent-socket gives it to the agent as it is (text as text, images as images)
                body: {content: r.content.length ? r.content : [{type: 'text' as const, text: 'Done.'}]},
            }))
            if (!options.completeTask) return reply
            let timer: ReturnType<typeof setTimeout> | undefined
            const late = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), waitMs) })
            const first = await Promise.race([reply, late])
            clearTimeout(timer)
            if (first) return first
            const taskId = 'ui-' + Math.random().toString(36).slice(2, 12)
            void reply.then(r => options.completeTask!(taskId, r), (e: any) => options.completeTask!(taskId, {status: 500, body: {error: String(e?.message ?? e)}}))
            return {status: 202, taskId}
        },
    }))
    const agentsMd = '# The app\'s settings\n\nCall the tools below with a JSON body. Each reply starts with what changed ' +
        'since your last call.\n\n' + agent.tools().map(t => `## POST /${t.name}\n\n${t.description}`).join('\n\n')
    return {agentsMd, tools}
}

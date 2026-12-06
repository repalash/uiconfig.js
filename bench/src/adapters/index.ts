export interface Mounted { dispose(): void }
export type Adapter = (container: HTMLElement, config: any) => Mounted | Promise<Mounted>
export const adapters: Record<string, () => Promise<Adapter>> = {
    tweakpane: () => import('./tweakpane').then(m => m.mount),
    blueprint: () => import('./blueprint').then(m => m.mount),
    dom: () => import('./dom').then(m => m.mount),
    react: () => import('./react').then(m => m.mount),
    shadcn: () => import('./shadcn').then(m => m.mount),
    // baselines: one shared binding layer (baselines/core.ts), only the drawing differs
    'base-signals': () => import('../baselines/signals').then(m => m.mountSignals),
    'base-lit': () => import('../baselines/lit').then(m => m.mountLit),
    'base-solid': () => import('../baselines/solid/Panel').then(m => m.mountSolid),
    'base-react': () => import('../baselines/reactStore').then(m => m.mountReactStore),
    'base-react-bp6': () => import('../baselines/reactBp6').then(m => m.mountReactBp6),
    'base-react-bp6-light': () => import('../baselines/reactBp6').then(m => m.mountReactBp6Light),
}

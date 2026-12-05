export interface Mounted { dispose(): void }
export type Adapter = (container: HTMLElement, config: any) => Mounted | Promise<Mounted>
export const adapters: Record<string, () => Promise<Adapter>> = {
    tweakpane: () => import('./tweakpane').then(m => m.mount),
    blueprint: () => import('./blueprint').then(m => m.mount),
    dom: () => import('./dom').then(m => m.mount),
    react: () => import('./react').then(m => m.mount),
    shadcn: () => import('./shadcn').then(m => m.mount),
}

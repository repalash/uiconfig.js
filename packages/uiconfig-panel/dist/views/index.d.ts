import { ViewFactory } from '../types.js';
export * from './containers.js';
export * from './fields.js';
export { isColorLike, isVectorLike, labelOf, hasTag } from './util.js';
/** The types that every {@link UiConfigPanel} draws (see `UiConfigPanel.Types`) */
export declare const builtinTypes: Record<string, ViewFactory>;

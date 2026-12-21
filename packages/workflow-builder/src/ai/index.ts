/**
 * @kraftwizard/workflow-builder/ai — what a host needs around the editor's
 * model callback: its types, a deterministic fake model for
 * tests, demos and playgrounds, the redacted account of a failed run that
 * the inspector sends, so a host can check or log exactly what leaves, and
 * `prepareImport`, which reads a model's or a person's JSON as the editor's
 * import does, with no React, so a server can run it.
 *
 * @module
 */
export { createFakeModel } from './fake';
export type { FakeModel } from './fake';
export { explainContext, shapeOf, scrub } from './explain';
export type { ExplainContext, Explanation } from './explain';
export type { ModelAdapter, ModelRequest, ModelResponse } from './types';
export { prepareImport } from '../editor/prepareImport';
export type { Prepared } from '../editor/prepareImport';

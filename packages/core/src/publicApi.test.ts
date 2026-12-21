import { describe, it, expect } from 'vitest';
import * as core from './index';

/**
 * What core exports (ARCH-06). Every export is a semver commitment, and these
 * were dead, duplicate or the renderer's own plumbing: the computed-field
 * registry nothing consulted (registering had no effect), a deprecated
 * registration shim, aliases of the registry, raw contexts and executors.
 * The full list is `api-report.md`, which CI checks.
 */
describe('the public API (ARCH-06)', () => {
  it.each([
    'registerComputedField',
    'unregisterComputedField',
    'getComputedFieldConfig',
    'registerComponent',
    'fieldTypeRegistry',
    'getComponent',
    'hasComponent',
    'KraftFormContext',
    'RenderModeContext',
    'FieldRenderer',
    'executeAction',
    'executeDebouncedAction',
    'builtInActions',
    'globalActionRegistry',
    'computeFieldValue',
    'isFieldVisible',
    'getConditionalProps',
  ])('does not export %s', (name) => {
    expect(name in core).toBe(false);
  });

  it('keeps what forms are built with', () => {
    for (const name of ['KraftForm', 'KraftFormProvider', 'registerFieldType', 'registerValidator', 'registerAction', 'validateSchema', 'migrateSchema']) {
      expect(name in core, name).toBe(true);
    }
  });
});

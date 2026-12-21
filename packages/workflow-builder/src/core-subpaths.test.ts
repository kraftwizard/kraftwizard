// @vitest-environment node
/** Every workflow-core entry resolves to its sources in this package's tests, as the examples' tests need. */
import { describe, expect, it } from 'vitest';

describe('workflow-core entries in tests', () => {
  it('imports each one from its sources', async () => {
    // Regression: only the main entry, /runtime and /ops were aliased; the others failed with ENOTDIR.
    expect(typeof (await import('@kraftwizard/workflow-core/postgres')).postgresAdapters).toBe('function');
    expect(typeof (await import('@kraftwizard/workflow-core/webhooks')).expressWebhook).toBe('function');
    expect(typeof (await import('@kraftwizard/workflow-core/steps')).pinnedFetch).toBe('function');
    expect(typeof (await import('@kraftwizard/workflow-core/testing')).createTestRuntime).toBe('function');
    expect(typeof (await import('@kraftwizard/workflow-core/partners')).routedPartner).toBe('function');
  });
});

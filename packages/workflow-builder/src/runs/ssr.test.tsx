// @vitest-environment node
/**
 * Server rendering (G-37): the run inspector renders on a server, where its
 * side panel (loaded lazily) isn't there yet, without React's warnings.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { RunInspector } from './RunInspector';
import { makeRuns, type TestRuns } from './test-records';

let runs: TestRuns;
beforeAll(async () => {
  runs = await makeRuns();
});

describe('server rendering of the run inspector (G-37)', () => {
  it('renders the run, with a placeholder for the side panel, and no warnings', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const html = renderToString(createElement(RunInspector, { run: runs.failed, definition: runs.definition }));
      expect(html).toContain('kw-root');
      expect(html).toContain(runs.failed.id);
      // No Suspense boundary the client would have to render again: renderToString can't wait for one.
      expect(html).not.toContain('<!--$!-->');
      expect(error.mock.calls.map((c) => String(c[0]))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});

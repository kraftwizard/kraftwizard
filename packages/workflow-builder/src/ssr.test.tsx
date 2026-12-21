// @vitest-environment node
/**
 * Server rendering (G-37): on a server, with no `document`, the editor and
 * the run list render without React's layout-effect warnings.
 */
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { RunList, WorkflowBuilder } from './index';
import { leadRouting } from './test/fixtures';

describe('server rendering (G-37)', () => {
  it('renders the editor and the run list without layout-effect warnings', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(renderToString(createElement(WorkflowBuilder, { definition: leadRouting(), chrome: 'full', onSave: async () => undefined }))).toContain('kw-root');
      expect(renderToString(createElement(RunList, { load: async () => ({ runs: [], next: null }) }))).toContain('kw-root');
      expect(error.mock.calls.map((c) => String(c[0])).filter((m) => /useLayoutEffect/.test(m))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});

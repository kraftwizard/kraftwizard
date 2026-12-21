// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { PreviewPanel } from './PreviewPanel';

/**
 * The PDF exporter is a separate chunk, loaded on the first click. When that
 * load failed — the network dropped, a deploy replaced the chunk — the
 * rejection went unhandled and the button did nothing (BLD-19).
 *
 * The preview's own Export PDF, apart from the toolbar's
 * (pdfExportLoad.test.tsx): one failing load per file, because the test
 * runner remembers a module that failed to load and a second load of it in
 * the same file could hang rather than fail again (GitHub CI, Node 22).
 */

vi.mock('../utils/pdfExport', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const schema: FormSchema = {
  id: 'f',
  version: '1',
  fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }],
};

describe('a PDF exporter that cannot be loaded', () => {
  it('is reported by the preview', async () => {
    render(<PreviewPanel schema={schema} onClose={() => {}} />);
    await act(
      async () => void fireEvent.click(screen.getByRole('button', { name: /export pdf/i }))
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load the pdf exporter/i);
  });
});

// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { PreviewPanel } from './PreviewPanel';

/**
 * The PDF exporter is a separate chunk, loaded on the first click. When that
 * load failed — the network dropped, a deploy replaced the chunk — the
 * rejection went unhandled and the button did nothing (BLD-19).
 *
 * The failing load is a hoisted `vi.mock`, set before anything is imported:
 * swapping the module per test with `vi.doMock` and `vi.resetModules` could
 * miss under load (a full `npm test` on a busy machine), and the export then
 * ran the real exporter. A load that works is in pdfExportPreview.test.tsx.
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
  it('is reported by the toolbar', async () => {
    render(<FormBuilder />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Export PDF' })));
    expect(await screen.findByText(/could not load the pdf exporter/i)).toBeInTheDocument();
  });

  it('is reported by the preview', async () => {
    render(<PreviewPanel schema={schema} onClose={() => {}} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: /export pdf/i })));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load the pdf exporter/i);
  });
});

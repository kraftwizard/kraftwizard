// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';
import { PreviewPanel } from './PreviewPanel';

/**
 * The PDF exporter is a separate chunk, loaded on the first click. When that
 * load failed — the network dropped, a deploy replaced the chunk — the
 * rejection went unhandled and the button did nothing (BLD-19).
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.doUnmock('../utils/pdfExport');
  vi.resetModules();
});

const failToLoad = () =>
  vi.doMock('../utils/pdfExport', () => {
    throw new TypeError('Failed to fetch dynamically imported module');
  });

const schema: FormSchema = {
  id: 'f',
  version: '1',
  fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }],
};

describe('a PDF exporter that cannot be loaded', () => {
  it('is reported by the toolbar', async () => {
    failToLoad();
    render(<FormBuilder />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Export PDF' })));
    expect(await screen.findByText(/could not load the pdf exporter/i)).toBeInTheDocument();
  });

  it('is reported by the preview', async () => {
    failToLoad();
    render(<PreviewPanel schema={schema} onClose={() => {}} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: /export pdf/i })));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load the pdf exporter/i);
  });
});

describe('the preview’s export', () => {
  it('prints what was entered', async () => {
    const download = vi.fn();
    vi.doMock('../utils/pdfExport', () => ({ downloadFormAsPDF: download }));
    render(<PreviewPanel schema={schema} onClose={() => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Ada' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: /export pdf/i })));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(schema, expect.objectContaining({ values: { name: 'Ada' } }))
    );
  });
});

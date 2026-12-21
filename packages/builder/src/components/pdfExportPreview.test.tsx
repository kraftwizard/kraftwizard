// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import type { FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { PreviewPanel } from './PreviewPanel';

/**
 * The preview's Export PDF prints what was entered, not the empty form. The
 * exporter is a hoisted `vi.mock`, set before anything is imported, so the
 * click can never reach the real one (see pdfExportLoad.test.tsx).
 */

const { download } = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock('../utils/pdfExport', () => ({ downloadFormAsPDF: download }));

beforeAll(() => registerAllComponents());
afterEach(cleanup);

const schema: FormSchema = {
  id: 'f',
  version: '1',
  fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }],
};

describe('the preview’s export', () => {
  it('prints what was entered', async () => {
    render(<PreviewPanel schema={schema} onClose={() => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Ada' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: /export pdf/i })));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(schema, expect.objectContaining({ values: { name: 'Ada' } }))
    );
  });
});

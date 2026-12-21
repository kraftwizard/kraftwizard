// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from '../FormBuilder';

/**
 * The PDF exporter is a separate chunk, loaded on the first click. When that
 * load failed — the network dropped, a deploy replaced the chunk — the
 * rejection went unhandled and the button did nothing (BLD-19).
 *
 * The failing load is a hoisted `vi.mock`, set before anything is imported:
 * swapping the module per test with `vi.doMock` and `vi.resetModules` could
 * miss under load (a full `npm test` on a busy machine), and the export then
 * ran the real exporter. One failing load per file: the test runner remembers
 * a module that failed to load, and a second load of it in the same file
 * could hang rather than fail again (GitHub CI, Node 22), so the preview's
 * case is in pdfExportLoadPreview.test.tsx and a load that works is in
 * pdfExportPreview.test.tsx.
 */

vi.mock('../utils/pdfExport', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

beforeAll(() => registerAllComponents());
afterEach(cleanup);

describe('a PDF exporter that cannot be loaded', () => {
  it('is reported by the toolbar', async () => {
    render(<FormBuilder />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Export PDF' })));
    expect(await screen.findByText(/could not load the pdf exporter/i)).toBeInTheDocument();
  });
});

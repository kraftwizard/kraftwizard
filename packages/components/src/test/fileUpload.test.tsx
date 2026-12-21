import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents, toFormData, type FileInfo } from '../index';

/**
 * Files, as a form submits them (FLD-15).
 *
 * A file's value holds the browser's File, which `JSON.stringify` writes as
 * `{}` — the obvious `fetch(url, { body: JSON.stringify(values) })` dropped
 * every file — and nothing shipped to send them. `maxSize: "5MB"` was read
 * as `Number("5MB")`, NaN, so no file was ever too large.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fileOf = (name: string, bytes: number, type = 'application/pdf') =>
  new File([new Uint8Array(bytes)], name, { type });

describe('the file field', () => {
  it('reads a size limit written with its unit', async () => {
    const onSubmit = vi.fn();
    const schema: FormSchema = {
      id: 'f',
      version: '1',
      fields: [
        { id: 'cv', name: 'cv', type: 'file', props: { label: 'CV', maxSize: '5 KB' } },
        { id: 'go', type: 'button', props: { label: 'Send', buttonType: 'submit' } },
      ],
    };
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
    const input = screen.getByLabelText(/CV/) as HTMLInputElement;
    await act(async () => void fireEvent.change(input, { target: { files: [fileOf('big.pdf', 6 * 1024)] } }));
    expect(screen.getByText(/big\.pdf: larger than 5\.0 KB/)).toBeTruthy();

    await act(async () => void fireEvent.change(input, { target: { files: [fileOf('small.pdf', 1024)] } }));
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send' })));
    expect(onSubmit.mock.calls[0][0].cv).toHaveLength(1);
  });
});

describe('toFormData', () => {
  it('sends the files themselves, next to the other values', () => {
    const cv = fileOf('cv.pdf', 10);
    const scan = fileOf('scan.png', 20, 'image/png');
    const info = (file: File): FileInfo => ({ name: file.name, size: file.size, type: file.type, file });
    const data = toFormData({
      name: 'Ada',
      age: 36,
      consent: true,
      cv: [info(cv)],
      budget: { min: 1, max: 2 },
      lines: [{ doc: [info(scan)], note: 'x' }],
      nothing: null,
    });

    expect(data.get('name')).toBe('Ada');
    expect(data.get('age')).toBe('36');
    expect(data.get('consent')).toBe('true');
    expect(data.getAll('cv')).toEqual([cv]);
    expect(data.get('budget')).toBe('{"min":1,"max":2}');
    // Files inside a repeater's items go under their item path; the items
    // themselves travel as JSON with the files' details.
    expect(data.getAll('lines.0.doc')).toEqual([scan]);
    expect(JSON.parse(String(data.get('lines')))).toEqual([{ doc: [{ name: 'scan.png', size: 20, type: 'image/png' }], note: 'x' }]);
    expect(data.has('nothing')).toBe(false);
  });
});

describe('a file field whose value is not a list (QA-04 fuzzing)', () => {
  it.each([null, 'cv.pdf', 0])('renders with %j and stops', (start) => {
    // A value that was not a list made a new empty list on every render,
    // which re-ran the preview effect, which re-rendered: the page froze.
    // React's update-depth warning is turned into a failure, so this fails
    // instead of hanging the runner.
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      if (String(args[0]).includes('Maximum update depth')) throw new Error('render loop');
    });
    render(
      <KraftForm
        schema={{ id: 'f', version: '1', fields: [{ id: 'cv', name: 'cv', type: 'file', props: { label: 'CV', showPreview: true } }] }}
        initialValues={{ cv: start }}
      />
    );
    expect(screen.getByText('CV')).toBeTruthy();
  });
});

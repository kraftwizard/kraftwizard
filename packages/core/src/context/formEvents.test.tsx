// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm } from '../components';
import { registerFieldType } from '../registry';
import { useKraftFormContext, type FormHandle } from './KraftFormContext';
import { getFieldKey } from '../utils/fieldKey';
import type { FieldComponentProps, FormStepInfo } from '../types';
import type { FormSchema } from '../types/schema';

/**
 * The events a form gives its host about a respondent's progress, tested in
 * core with stub fields: focus caught at the form's root, steps reported by
 * whatever wizard the host uses, unfinished responses debounced and flushed.
 */

function Text({ field, value, onChange }: FieldComponentProps) {
  return (
    <div data-kwf-field={getFieldKey(field)}>
      <label>
        {String(field.props?.label)}
        <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      </label>
      {/* A popup this field opened, portalled as the form's are. */}
      {field.props?.popup ? (
        <div data-kwf-portal="">
          <button type="button">{`${String(field.props.label)} option`}</button>
        </div>
      ) : null}
    </div>
  );
}

const step = (index: number): FormStepInfo => ({ wizard: 'w', index, id: `s${index}`, label: `Step ${index}` });

/** Stands in for a host's own wizard: reports moves through the context. */
function Mover() {
  const { reportStepChange } = useKraftFormContext();
  return (
    <>
      <button type="button" onClick={() => reportStepChange(step(0), step(2))}>
        Forward
      </button>
      <button type="button" onClick={() => reportStepChange(step(2), step(1))}>
        Back
      </button>
    </>
  );
}

beforeAll(() => registerFieldType({ type: 'evText', component: Text, label: 'Text', defaultValue: '' }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const schema = (settings: FormSchema['settings'] = {}): FormSchema => ({
  id: 'f',
  version: '1',
  settings,
  fields: [
    { id: 'a', name: 'alpha', type: 'evText', props: { label: 'Alpha', popup: true } },
    { id: 'b', name: 'beta', type: 'evText', props: { label: 'Beta' } },
  ],
});

describe('fields entered and left', () => {
  it('reports each field once, and keeps it while focus is in its popup', () => {
    const events: string[] = [];
    render(
      <KraftForm
        schema={schema()}
        handlers={{ onFieldFocus: (k) => events.push(`focus ${k}`), onFieldBlur: (k) => events.push(`blur ${k}`) }}
      />
    );
    act(() => screen.getByLabelText('Alpha').focus());
    act(() => screen.getByRole('button', { name: 'Alpha option' }).focus());
    act(() => screen.getByLabelText('Alpha').focus());
    act(() => screen.getByLabelText('Beta').focus());
    act(() => screen.getByLabelText('Beta').blur());
    expect(events).toEqual(['focus alpha', 'blur alpha', 'focus beta', 'blur beta']);
  });

  it('does nothing without handlers', () => {
    render(<KraftForm schema={schema()} />);
    expect(() => act(() => screen.getByLabelText('Alpha').focus())).not.toThrow();
  });
});

describe('steps', () => {
  it('reports a move, and keeps the furthest step for an unfinished response', () => {
    vi.useFakeTimers();
    const onStepChange = vi.fn();
    const onPartial = vi.fn();
    render(
      <KraftForm schema={schema({ partialSubmissions: true })} handlers={{ onStepChange, onPartial }} partialDebounceMs={100}>
        <Mover />
      </KraftForm>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Forward' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onStepChange.mock.calls).toEqual([
      [step(0), step(2)],
      [step(2), step(1)],
    ]);
    act(() => void vi.advanceTimersByTime(100));
    expect(onPartial).toHaveBeenCalledTimes(1);
    expect(onPartial.mock.calls[0][0]).toMatchObject({ currentStep: step(1), furthestStep: step(2) });
  });
});

describe('unfinished responses', () => {
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('waits for the respondent to pause, then reports once', () => {
    vi.useFakeTimers();
    const onPartial = vi.fn();
    render(<KraftForm schema={schema({ partialSubmissions: true })} handlers={{ onPartial }} partialDebounceMs={500} />);
    type('Alpha', 'a');
    act(() => void vi.advanceTimersByTime(300));
    type('Alpha', 'ab');
    act(() => void vi.advanceTimersByTime(300));
    expect(onPartial).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(200));
    expect(onPartial).toHaveBeenCalledTimes(1);
    expect(onPartial.mock.calls[0][0].values).toEqual({ alpha: 'ab', beta: '' });
  });

  it('waits two seconds by default', () => {
    vi.useFakeTimers();
    const onPartial = vi.fn();
    render(<KraftForm schema={schema({ partialSubmissions: true })} handlers={{ onPartial }} />);
    type('Alpha', 'a');
    act(() => void vi.advanceTimersByTime(1999));
    expect(onPartial).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onPartial).toHaveBeenCalledTimes(1);
  });

  it('reports a pending response when the page is hidden, or the form goes away', () => {
    vi.useFakeTimers();
    const onPartial = vi.fn();
    const { unmount } = render(<KraftForm schema={schema({ partialSubmissions: true })} handlers={{ onPartial }} partialDebounceMs={60_000} />);
    type('Alpha', 'a');
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(onPartial).not.toHaveBeenCalled();
    visibility.mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(onPartial).toHaveBeenCalledTimes(1);
    // Nothing pending now: hiding again sends nothing more.
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(onPartial).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
    type('Beta', 'b');
    unmount();
    expect(onPartial).toHaveBeenCalledTimes(2);
  });

  it('reports nothing after a submit, while the form is clean, or when the form doesn’t keep partials', async () => {
    vi.useFakeTimers();
    const onPartial = vi.fn();
    const form = createRef<FormHandle>();
    const { unmount } = render(
      <KraftForm schema={schema({ partialSubmissions: true })} formRef={form} handlers={{ onPartial }} partialDebounceMs={100} />
    );
    // Loaded by code: the form is still clean.
    act(() => form.current!.reset({ alpha: 'loaded' }));
    act(() => void vi.advanceTimersByTime(200));
    expect(onPartial).not.toHaveBeenCalled();

    type('Alpha', 'typed');
    await act(async () => {
      await form.current!.submit();
    });
    act(() => void vi.advanceTimersByTime(200));
    type('Alpha', 'after');
    act(() => void vi.advanceTimersByTime(200));
    expect(onPartial).not.toHaveBeenCalled();
    unmount();

    render(<KraftForm schema={schema()} handlers={{ onPartial }} partialDebounceMs={100} />);
    type('Alpha', 'a');
    act(() => void vi.advanceTimersByTime(200));
    expect(onPartial).not.toHaveBeenCalled();
  });

  it('reports nothing without a handler', () => {
    vi.useFakeTimers();
    render(<KraftForm schema={schema({ partialSubmissions: true })} partialDebounceMs={100} />);
    expect(() => {
      type('Alpha', 'a');
      act(() => void vi.advanceTimersByTime(200));
    }).not.toThrow();
  });
});

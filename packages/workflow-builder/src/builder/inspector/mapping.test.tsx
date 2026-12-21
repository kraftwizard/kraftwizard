/**
 * Data mapping by dragging (G-38): a value in the variable picker dragged
 * onto a setting inserts its `{{ }}` there, with Insert variable as the
 * keyboard way; and `code` settings coloured by a highlighter that loads with
 * the first one.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createStepRegistry, type StepManifest, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps } from '../types';
import { leadRouting } from '../../test/fixtures';
import { VAR_MIME } from '../context';

afterEach(cleanup);

/** A lazily loaded dialog's first load, given time on a busy machine. */
const LOAD = { timeout: 5000 };

const SAMPLE = { name: 'Ada', email: 'ada@acme.com', company: 'Acme' };

function setup(props: Partial<WorkflowBuilderProps> = {}) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} sampleInput={SAMPLE} {...props} />);
  const insp = () => within(screen.getByRole('complementary', { name: 'Step settings' }));
  const node = (id: string) => ref.current!.getDefinition().nodes.find((n) => n.id === id)!;
  const picker = async () => {
    fireEvent.click(insp().getByRole('button', { name: 'Insert variable' }));
    return screen.findByRole('dialog', { name: 'Insert variable' }, LOAD);
  };
  return { ref, insp, node, picker, ...utils };
}

/** A drag's data, as the browser hands it from `dragstart` to `drop`. */
function transfer() {
  const data = new Map<string, string>();
  return {
    data,
    get types() {
      return [...data.keys()];
    },
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    effectAllowed: 'all',
    dropEffect: 'none',
  };
}

describe('the variable picker from the keyboard', () => {
  it('goes from the search to the chips and between them with the arrow keys, which every browser sends', async () => {
    const { ref, picker } = setup();
    act(() => ref.current!.select('email'));
    const dialog = await picker();
    const search = within(dialog).getByRole('textbox', { name: 'Search variables' });
    await waitFor(() => expect(document.activeElement).toBe(search));
    const chips = within(dialog).getAllByRole('button').filter((b) => b.classList.contains('kwwb-var-chip'));
    // Regression: only Tab reached them, and Safari's Tab skips buttons.
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(chips[0]);
    fireEvent.keyDown(chips[0], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(chips[1]);
    fireEvent.keyDown(chips[1], { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(chips[0]);
    fireEvent.keyDown(chips[0], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(search);
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(search);
  });
});

describe('drag a variable onto a setting (G-38)', () => {
  it('carries the variable’s {{ }} from the picker, which says it can be dragged', async () => {
    const { ref, picker } = setup();
    act(() => ref.current!.select('email'));
    const dialog = await picker();
    expect(within(dialog).getByText(/drag it onto a setting/)).toBeTruthy();
    const chip = within(dialog).getByRole('button', { name: '{{form.company}}' });
    expect(chip.getAttribute('draggable')).toBe('true');
    const dt = transfer();
    fireEvent.dragStart(chip, { dataTransfer: dt });
    expect(dt.getData(VAR_MIME)).toBe('{{form.company}}');
    expect(dt.getData('text/plain')).toBe('{{form.company}}');
    expect(dt.effectAllowed).toBe('copy');
  });

  it('inserts it at the end of a field dropped on, and at the caret of the field last typed in', async () => {
    const { ref, insp, node, picker } = setup();
    act(() => ref.current!.select('email'));
    const dialog = await picker();
    const chip = within(dialog).getByRole('button', { name: '{{form.company}}' });
    const subject = insp().getByRole('combobox', { name: 'Subject' }) as HTMLInputElement;

    let dt = transfer();
    fireEvent.dragStart(chip, { dataTransfer: dt });
    // The field accepts it: dragover's default is prevented.
    expect(fireEvent.dragOver(subject, { dataTransfer: dt })).toBe(false);
    fireEvent.drop(subject, { dataTransfer: dt });
    expect(node('email').settings.subject).toBe('Thanks, {{form.name}}{{form.company}}');
    // The picker stays open for the next one.
    expect(screen.getByRole('dialog', { name: 'Insert variable' })).toBeTruthy();

    const body = insp().getByRole('combobox', { name: 'Message' }) as HTMLTextAreaElement;
    fireEvent.focus(body);
    body.setSelectionRange(0, 0);
    dt = transfer();
    fireEvent.dragStart(within(screen.getByRole('dialog', { name: 'Insert variable' })).getByRole('button', { name: '{{form.name}}' }), { dataTransfer: dt });
    fireEvent.drop(body, { dataTransfer: dt });
    expect(node('email').settings.body).toBe('{{form.name}}We’ll be in touch.');
    // One undo step each.
    act(() => ref.current!.undo());
    expect(node('email').settings.body).toBe('We’ll be in touch.');
  });

  it('works on condition rows, and ignores other drags and read-only fields', async () => {
    const { ref, insp, node, picker, unmount } = setup();
    act(() => ref.current!.select('check'));
    await picker();
    const left = insp().getByRole('combobox', { name: 'Condition 1: value to check' }) as HTMLInputElement;
    let dt = transfer();
    dt.setData(VAR_MIME, '{{form.email}}');
    fireEvent.drop(left, { dataTransfer: dt });
    expect((node('check').settings.conditions as Array<{ left: string }>)[0].left).toBe('{{form.company}}{{form.email}}');

    // Text dragged from elsewhere is the browser's to drop as it does.
    dt = transfer();
    dt.setData('text/plain', 'hello');
    expect(fireEvent.dragOver(left, { dataTransfer: dt })).toBe(true);
    unmount();

    const ro = setup({ readOnly: true });
    act(() => ro.ref.current!.select('email'));
    const subject = ro.insp().getByRole('combobox', { name: 'Subject' });
    dt = transfer();
    dt.setData(VAR_MIME, '{{form.email}}');
    expect(fireEvent.dragOver(subject, { dataTransfer: dt })).toBe(true);
    fireEvent.drop(subject, { dataTransfer: dt });
    expect(ro.node('email').settings.subject).toBe('Thanks, {{form.name}}');
  });

  it('opens the picker beside the inspector, so the settings stay in view to drop on', async () => {
    const { ref, picker, container } = setup();
    const root = container.querySelector('.kwwb') as HTMLElement;
    const insp = container.querySelector('.kwwb-insp') as HTMLElement;
    // jsdom has no layout: give the editor and its inspector a size.
    root.getBoundingClientRect = () => ({ left: 0, right: 1400, top: 0, bottom: 800, width: 1400, height: 800, x: 0, y: 0, toJSON: () => null });
    insp.getBoundingClientRect = () => ({ left: 1040, right: 1400, top: 0, bottom: 800, width: 360, height: 800, x: 1040, y: 0, toJSON: () => null });
    act(() => ref.current!.select('email'));
    const dialog = await picker();
    expect(dialog.style.right).toBe('368px');
  });
});

describe('code settings (G-38)', () => {
  /** A step with code settings, as Run code has: a JSON input that takes templates, and a function that doesn't. */
  const CODE: StepManifest = {
    type: 'acme.code',
    version: 1,
    label: 'Run code',
    group: 'Utilities',
    icon: 'code',
    ports: [{ id: 'out', label: '' }],
    settings: [
      { id: 'c-input', name: 'input', type: 'code', props: { label: 'Input', rows: 3 } },
      { id: 'c-code', name: 'code', type: 'code', template: false, props: { label: 'Code', rows: 6 } },
    ],
  } as StepManifest;
  const registry = createStepRegistry([CODE]);
  const withCode = (): WorkflowDefinition => {
    const d = leadRouting();
    d.nodes.push({ id: 'calc', type: 'acme.code', name: 'Work out the score', settings: { input: '{ "company": "{{form.company}}" }', code: 'return { score: input.company ? 10 : 0 };' }, x: 150, y: 390 });
    d.edges.push({ id: 'e4', from: 'tag', to: 'calc' });
    return d;
  };

  it('colours code and templates once the highlighter loads, over the field that keeps the text', async () => {
    const { ref, insp, container } = setup({ definition: withCode(), registry });
    act(() => ref.current!.select('calc'));
    const code = insp().getByRole('textbox', { name: /^Code/ }) as HTMLTextAreaElement;
    const input = insp().getByRole('combobox', { name: 'Input' }) as HTMLTextAreaElement;
    await waitFor(() => expect(container.querySelectorAll('pre.kwwb-code-hl')).toHaveLength(2));
    const [inputHl, codeHl] = [...container.querySelectorAll<HTMLElement>('pre.kwwb-code-hl')];
    expect(inputHl.getAttribute('aria-hidden')).toBe('true');
    expect(inputHl.textContent).toBe(input.value);
    expect(inputHl.querySelector('.kw-hl-t')?.textContent).toBe('{{form.company}}');
    expect(inputHl.querySelector('.kw-hl-k')?.textContent).toBe('"company"');
    expect(codeHl.textContent).toBe(code.value);
    expect(codeHl.querySelector('.kw-hl-kw')?.textContent).toBe('return');
    // The textarea's own text goes transparent only while the copy is there.
    expect(code.hasAttribute('data-kw-hl')).toBe(true);
    fireEvent.change(code, { target: { value: '' } });
    await waitFor(() => expect(code.hasAttribute('data-kw-hl')).toBe(false));
    expect(ref.current!.getDefinition().nodes.find((n) => n.id === 'calc')!.settings.code).toBe('');
  });

  it('keeps a code setting that takes no templates plain: no {{ }} suggestions, and the picker doesn’t insert into it', async () => {
    const { ref, insp, node, picker } = setup({ definition: withCode(), registry });
    act(() => ref.current!.select('calc'));
    const code = insp().getByRole('textbox', { name: /^Code/ }) as HTMLTextAreaElement;
    expect(code.getAttribute('aria-autocomplete')).toBeNull();
    fireEvent.change(code, { target: { value: 'return {{', selectionStart: 9 } });
    expect(insp().queryByRole('listbox')).toBeNull();
    fireEvent.focus(code);
    const dialog = await picker();
    fireEvent.click(within(dialog).getByRole('button', { name: '{{form.company}}' }));
    expect(node('calc').settings.code).toBe('return {{');
    // It went into the template field instead.
    expect(node('calc').settings.input).toContain('{{form.company}}');
    const dt = transfer();
    dt.setData(VAR_MIME, '{{form.email}}');
    expect(fireEvent.dragOver(code, { dataTransfer: dt })).toBe(true);
  });
});

describe('mistakes in a template, as you type (MAP-08)', () => {
  it('underlines each one where it starts and says where it is, without hiding the field’s text', async () => {
    const { ref, insp, container } = setup();
    act(() => ref.current!.select('email'));
    const subject = insp().getByRole('combobox', { name: /^Subject/ }) as HTMLInputElement;
    fireEvent.change(subject, { target: { value: 'Hi {{form.name | nope}} and {{form.' } });
    const marks = await waitFor(() => {
      const pre = container.querySelector<HTMLElement>('pre.kwwb-marks');
      if (!pre) throw new Error('no underlines yet');
      return pre;
    }, LOAD);
    expect(marks.getAttribute('aria-hidden')).toBe('true');
    expect(marks.textContent).toBe(subject.value);
    expect(marks.querySelector('mark')).toBeTruthy();
    // The field keeps showing its own text: only code fields hand it to the copy.
    expect(subject.hasAttribute('data-kw-hl')).toBe(false);
    const line = insp().getByText(/\(line 1, column \d+\)/);
    expect(line.closest('.kwwb-mapline')?.id).toBe(subject.getAttribute('aria-describedby')?.split(' ').pop());
    fireEvent.change(subject, { target: { value: 'Hi {{form.name}}' } });
    await waitFor(() => expect(container.querySelector('pre.kwwb-marks')).toBeNull());
  });
});

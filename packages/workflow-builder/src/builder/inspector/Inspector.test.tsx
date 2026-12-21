import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { WorkflowBuilder } from '../WorkflowBuilder';
import type { WorkflowBuilderHandle, WorkflowBuilderProps } from '../types';
import { leadRouting } from '../../test/fixtures';
import { createStepRegistry } from '@kraftwizard/workflow-core';
import { conditionsToExpression, expressionToConditions, maskPaths, previewData, scopeFor, tokenAt, varsFor } from './data';
import { summaryOf } from '../steps';

const SAMPLE = { name: 'Ada', email: 'ada@acme.com', company: 'Acme', phone: '555-0100' };

const withSlack = (): WorkflowDefinition => {
  const d = leadRouting();
  d.nodes.push({ id: 'slack', type: 'slack.message', name: 'Tell sales', settings: { channel: '', message: 'New lead {{form.name}}' }, x: -150, y: 390 });
  d.edges.push({ id: 'e4', from: 'email', to: 'slack' });
  return d;
};

function setup(props: Partial<WorkflowBuilderProps> = {}) {
  const ref = createRef<WorkflowBuilderHandle>();
  const utils = render(<WorkflowBuilder ref={ref} definition={leadRouting()} sampleInput={SAMPLE} {...props} />);
  const insp = () => within(screen.getByRole('complementary', { name: 'Step settings' }));
  const select = (id: string | null) => act(() => ref.current!.select(id));
  const node = (id: string) => ref.current!.getDefinition().nodes.find((n) => n.id === id)!;
  return { ref, insp, select, node, ...utils };
}

afterEach(cleanup);

describe('Inspector', () => {
  it('shows the workflow overview with nothing selected', () => {
    const { insp } = setup();
    expect(insp().getByText('Route new leads')).toBeTruthy();
    expect(insp().getByText('Every step is configured and connected.')).toBeTruthy();
    expect(insp().getByText('steps').previousElementSibling?.textContent).toBe('4');
  });

  it('shows the selected step: name, type, ID, docs and tabs', () => {
    const onOpenDocs = vi.fn();
    const { insp, select } = setup({ onOpenDocs });
    select('email');
    expect((insp().getByRole('textbox', { name: 'Step name' }) as HTMLInputElement).value).toBe('Welcome email');
    expect(insp().getByText('email')).toBeTruthy();
    fireEvent.click(insp().getByRole('link', { name: 'Docs' }));
    expect(onOpenDocs).toHaveBeenCalledWith('https://workflow.kraftwizard.com/docs/steps/email.send');
    const tabs = insp().getAllByRole('tab');
    expect(tabs.map((x) => x.textContent)).toEqual(['Settings', 'Input / Output']);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
  });

  it('renames a step', () => {
    const { insp, select, node } = setup();
    select('email');
    fireEvent.change(insp().getByRole('textbox', { name: 'Step name' }), { target: { value: 'Say hello' } });
    expect(node('email').name).toBe('Say hello');
  });

  it('edits a setting through the forms renderer, and typing undoes as one step', () => {
    const onChange = vi.fn();
    const { insp, select, node, ref } = setup({ onChange });
    select('email');
    const subject = insp().getByRole('combobox', { name: 'Subject' });
    fireEvent.change(subject, { target: { value: 'Thanks' } });
    fireEvent.change(subject, { target: { value: 'Thanks!' } });
    fireEvent.change(subject, { target: { value: 'Thanks!!' } });
    expect(node('email').settings.subject).toBe('Thanks!!');
    expect(node('email').settings.to).toBe('{{form.email}}');
    act(() => ref.current!.undo());
    expect(node('email').settings.subject).toBe('Thanks, {{form.name}}');
    // The form follows the undo.
    expect((insp().getByRole('combobox', { name: 'Subject' }) as HTMLInputElement).value).toBe('Thanks, {{form.name}}');
  });

  it('shows a required field’s error inline and in the step’s problems', async () => {
    const { insp, select } = setup();
    select('email');
    // Blurred before the settings help arrives: the form drawn again for it keeps the field's error (70241b1).
    const subject = insp().getByRole('combobox', { name: 'Subject' });
    fireEvent.change(subject, { target: { value: '' } });
    fireEvent.blur(subject);
    // The inline error, the field's invalid state and the step's problems arrive separately, the
    // problems after the lazy checks load: wait for each rather than read them at once (flaky under load).
    expect(await insp().findByText('This field is required')).toBeTruthy();
    expect(await insp().findByText('Subject is required')).toBeTruthy();
    await waitFor(() => expect(insp().getByRole('combobox', { name: 'Subject' }).getAttribute('aria-invalid')).toBe('true'));
    await waitFor(() => expect(insp().getByRole('tab', { name: /Settings/ }).textContent).toContain('1'));
  });

  it('scrolls to and focuses the field a problem’s Show points at', async () => {
    const d = leadRouting();
    d.nodes[2].settings = { to: '{{form.email}}', body: 'Hi' };
    const { insp, select } = setup({ definition: d });
    select('email');
    fireEvent.click(insp().getAllByRole('button', { name: 'Show' })[0]);
    const subject = insp().getByRole('combobox', { name: 'Subject' });
    await waitFor(() => expect(document.activeElement).toBe(subject));
  });

  it('offers an earlier step’s output after {{ and inserts it from the keyboard', () => {
    const { insp, select, node } = setup();
    select('email');
    const subject = insp().getByRole('combobox', { name: 'Subject' }) as HTMLInputElement;
    fireEvent.change(subject, { target: { value: 'Hi {{che' } });
    const list = insp().getByRole('listbox');
    const option = within(list).getByRole('option', { name: /check\.result/ });
    expect(option.getAttribute('aria-selected')).toBe('true');
    expect(subject.getAttribute('aria-expanded')).toBe('true');
    expect(subject.getAttribute('aria-activedescendant')).toBe(option.id);
    // Later steps aren't offered.
    expect(within(list).queryByRole('option', { name: /tag\./ })).toBeNull();
    fireEvent.keyDown(subject, { key: 'Enter' });
    expect(node('email').settings.subject).toBe('Hi {{check.result}}');
    expect(insp().queryByRole('listbox')).toBeNull();
  });

  it('offers pipes after |, and closes on Escape without clearing the selection', () => {
    const { insp, select, ref } = setup();
    select('email');
    const subject = insp().getByRole('combobox', { name: 'Subject' });
    fireEvent.change(subject, { target: { value: '{{form.name | up' } });
    expect(within(insp().getByRole('listbox')).getByRole('option', { name: /\| upper/ })).toBeTruthy();
    fireEvent.keyDown(subject, { key: 'Escape' });
    expect(insp().queryByRole('listbox')).toBeNull();
    expect(ref.current).toBeTruthy();
    expect(insp().getByRole('textbox', { name: 'Step name' })).toBeTruthy();
  });

  it('previews a template against the test data, and shows template errors inline', () => {
    const { insp, select } = setup();
    select('email');
    expect(insp().getAllByText('Thanks, Ada').length).toBeGreaterThan(0);
    const subject = insp().getByRole('combobox', { name: 'Subject' });
    fireEvent.change(subject, { target: { value: 'Hi {{form.name | shout}}' } });
    const shown = insp().getAllByText(/\| shout isn’t a pipe you can use here/);
    expect(shown.some((el) => el.closest('.kwwb-mapline-err'))).toBe(true);
  });

  it('inserts from the variable picker at the caret of the last template field', async () => {
    const { insp, select, node } = setup();
    select('email');
    const body = insp().getByRole('combobox', { name: 'Message' }) as HTMLTextAreaElement;
    fireEvent.focus(body);
    body.setSelectionRange(0, 0);
    fireEvent.click(insp().getByRole('button', { name: 'Insert variable' }));
    // It loads with its first use (G-38).
    const picker = await screen.findByRole('dialog', { name: 'Insert variable' }, { timeout: 5000 });
    fireEvent.change(within(picker).getByRole('textbox', { name: 'Search variables' }), { target: { value: 'company' } });
    fireEvent.click(within(picker).getByRole('button', { name: '{{form.company}}' }));
    expect(node('email').settings.body).toBe('{{form.company}}We’ll be in touch.');
    expect(screen.queryByRole('dialog', { name: 'Insert variable' })).toBeNull();
  });

  it('edits condition rows, and converts them to an expression and back', () => {
    const { insp, select, node } = setup();
    select('check');
    expect((insp().getByRole('combobox', { name: 'Condition 1: value to check' }) as HTMLInputElement).value).toBe('{{form.company}}');
    fireEvent.click(insp().getByRole('button', { name: 'Add condition' }));
    expect(node('check').settings.conditions).toHaveLength(2);
    fireEvent.change(insp().getByRole('combobox', { name: 'Condition 2: value to check' }), { target: { value: '{{form.email}}' } });
    fireEvent.change(insp().getByRole('combobox', { name: 'Condition 2: comparison' }), { target: { value: 'contains' } });
    fireEvent.change(insp().getByRole('combobox', { name: 'Condition 2: compare with' }), { target: { value: 'acme' } });
    expect((node('check').settings.conditions as unknown[])[1]).toEqual({ left: '{{form.email}}', op: 'contains', right: 'acme' });

    fireEvent.click(insp().getByRole('button', { name: 'Edit as expression' }));
    const expr = insp().getByRole('textbox', { name: 'Edit as expression' }) as HTMLTextAreaElement;
    expect(expr.value).toBe('!isEmpty(form.company) && contains(form.email, "acme")');
    fireEvent.change(expr, { target: { value: 'form.score >= 70 || form.company == "Acme"' } });
    fireEvent.click(insp().getByRole('button', { name: 'Apply' }));
    expect(node('check').settings).toMatchObject({
      logic: 'any',
      conditions: [
        { left: '{{form.score}}', op: 'gte', right: '70' },
        { left: '{{form.company}}', op: 'eq', right: 'Acme' },
      ],
    });
  });

  it('hides connection fields when the host has no connections adapter', () => {
    const { insp, select } = setup({ definition: withSlack() });
    select('slack');
    expect(insp().queryByText('Slack workspace')).toBeNull();
    expect(insp().getByRole('combobox', { name: 'Message' })).toBeTruthy();
  });

  it('lists, creates, re-authorises and tests connections through the adapter', async () => {
    const list = vi.fn().mockResolvedValue([
      { id: 'c1', label: 'Acme workspace', via: 'OAuth' },
      { id: 'c2', label: 'Old workspace', status: 'needs_reauth' },
    ]);
    const request = vi.fn().mockResolvedValue({ id: 'c3', label: 'New workspace' });
    const test = vi.fn().mockResolvedValue({ ok: true, message: 'Looks good' });
    const { insp, select, node } = setup({ definition: withSlack(), connections: { list, request, test } });
    select('slack');
    const picker = (await insp().findByRole('option', { name: /Acme workspace \(via OAuth\)/ })).closest('select')!;
    expect(list).toHaveBeenCalledWith('slack', undefined);
    fireEvent.change(picker, { target: { value: 'c2' } });
    expect(node('slack').settings.connection).toBe('c2');
    expect(insp().getByText('Needs re-authorising')).toBeTruthy();
    await act(async () => {
      fireEvent.click(insp().getByRole('button', { name: 'Reconnect' }));
    });
    expect(request).toHaveBeenCalledWith('slack', { stepId: 'slack', field: 'connection', reconnect: 'c2' });
    expect(node('slack').settings.connection).toBe('c3');
    await act(async () => {
      fireEvent.click(insp().getByRole('button', { name: 'Test' }));
    });
    expect(test).toHaveBeenCalledWith({ id: 'c3', label: 'New workspace' }, undefined);
    expect(insp().getByText('Looks good')).toBeTruthy();
  });

  it('loads options from a host data source, with loading, error and retry', async () => {
    let fail = true;
    const forms = vi.fn(async () => {
      if (fail) throw new Error('down');
      return [{ label: 'Contact', value: 'contact' }, { label: 'Demo request', value: 'demo' }];
    });
    const onError = vi.fn();
    const { insp, select, node } = setup({ dataSources: { forms }, onError });
    select('form');
    expect(await insp().findByText(/Couldn’t load the options/)).toBeTruthy();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ area: 'dataSource:forms' }));
    fail = false;
    fireEvent.click(insp().getByRole('button', { name: 'Retry' }));
    const demo = await insp().findByRole('option', { name: 'Demo request' });
    fireEvent.change(demo.closest('select')!, { target: { value: 'demo' } });
    expect(node('form').settings.form).toBe('demo');
    expect(forms).toHaveBeenLastCalledWith(expect.objectContaining({ stepType: 'trigger.form' }));
  });

  it('saves the label of an option from a host source, and shows it when the source is down (LIB-07)', async () => {
    const forms = vi.fn(async () => [{ label: 'Contact us', value: 'contact' }, { label: 'Demo request', value: 'demo' }]);
    const { insp, select, node, ref, unmount } = setup({ dataSources: { forms } });
    select('form');
    const demo = await insp().findByRole('option', { name: 'Demo request' });
    fireEvent.change(demo.closest('select')!, { target: { value: 'demo' } });
    expect(node('form').settings).toMatchObject({ form: 'demo', formLabel: 'Demo request' });
    // One undo step for the value and its label.
    act(() => ref.current!.undo());
    expect(node('form').settings.form).toBe('contact');
    expect(node('form').settings.formLabel).toBeUndefined();
    act(() => ref.current!.redo());
    const saved = ref.current!.getDefinition();
    unmount();
    const down = setup({ definition: saved, dataSources: { forms: async () => Promise.reject(new Error('down')) }, onError: vi.fn() });
    down.select('form');
    expect(await down.insp().findByText(/Couldn’t load the options/)).toBeTruthy();
    expect(down.insp().getByRole('option', { name: 'Demo request' })).toBeTruthy();
  });

  it('offers the workflow’s steps for the step that answers a webhook’s caller (RUN-24)', () => {
    const d = leadRouting();
    d.nodes[0] = { id: 'hook', type: 'trigger.webhook', settings: { method: 'POST', path: '/lead', auth: 'hmac', respond: 'step' }, x: 0, y: 0 };
    d.edges[0] = { id: 'e1', from: 'hook', to: 'check' };
    const { insp, select, node, ref } = setup({ definition: d });
    select('hook');
    const opt = insp().getByRole('option', { name: 'Welcome email (email)' });
    expect(insp().queryByRole('option', { name: /\(hook\)/ })).toBeNull();
    fireEvent.change(opt.closest('select')!, { target: { value: 'email' } });
    expect(node('hook').settings.respondStep).toBe('email');
    expect(ref.current!.getDefinition().requires).toEqual(['respondToCaller']);
  });

  it('shows a cron schedule in words with its next runs', () => {
    const d = leadRouting();
    d.nodes[0] = { id: 'tick', type: 'trigger.schedule', settings: { cron: '0 9 * * 1-5', timezone: 'Europe/London' }, x: 0, y: 0 };
    d.edges[0] = { id: 'e1', from: 'tick', to: 'check' };
    const { insp, select } = setup({ definition: d });
    select('tick');
    expect(insp().getByText('Every weekday at 09:00')).toBeTruthy();
    expect(insp().getByText('Next runs').nextElementSibling?.querySelectorAll('li')).toHaveLength(5);
    fireEvent.change(insp().getByRole('textbox', { name: 'Cron expression' }), { target: { value: '0 9 * *' } });
    expect(insp().getAllByText(/five parts/).length).toBeGreaterThan(0);
  });

  it('is read-only when the editor is', () => {
    const { insp, select } = setup({ readOnly: true });
    select('email');
    expect((insp().getByRole('combobox', { name: 'Subject' }) as HTMLInputElement).disabled).toBe(true);
    expect((insp().getByRole('textbox', { name: 'Step name' }) as HTMLInputElement).readOnly).toBe(true);
    expect(insp().queryByRole('button', { name: 'Insert variable' })).toBeNull();
  });

  it('shows sample data in Input / Output until a test run, then the step’s data, with sensitive paths masked (TST-10)', async () => {
    const { insp, select, ref } = setup({ sensitive: ['form.phone'] });
    select('check');
    fireEvent.click(insp().getByRole('tab', { name: 'Input / Output' }));
    // The tab loads with its first use, and before any test shows sample data, saying so.
    expect(await insp().findByText('Sample data — run a test to see real values.')).toBeTruthy();
    const sample = insp()
      .getAllByLabelText(/^(Input|Output)$/)
      .map((b) => b.textContent)
      .join('\n');
    expect(sample).toContain('"company": "Acme"');
    expect(sample).toContain('•••• personal data');
    expect(sample).not.toContain('555-0100');
    expect(sample).toContain('"result"');
    await act(async () => {
      await ref.current!.testRun('dry');
    });
    const blocks = insp().getAllByLabelText(/^(Input|Output)$/);
    const text = blocks.map((b) => b.textContent).join('\n');
    expect(text).toContain('•••• personal data');
    expect(text).not.toContain('555-0100');
    expect(text).toContain('"result": true');
    // A Set variable step later in the run isn't something this step can read.
    expect(text).not.toContain('segment');
    expect(insp().getByText('Succeeded')).toBeTruthy();
    expect(insp().getByText('Branch taken').nextElementSibling?.textContent).toBe('Yes');
  });

  it('says whether the data came from this step’s test or the test run (TST-10)', async () => {
    const { insp, select, ref } = setup();
    select('check');
    fireEvent.click(insp().getByRole('tab', { name: 'Input / Output' }));
    await act(async () => {
      fireEvent.click((await insp().findAllByRole('button', { name: 'Test this step' }))[0]);
    });
    await waitFor(() => expect(insp().getByText(/^From testing this step at/)).toBeTruthy());
    await act(async () => {
      await ref.current!.testRun('dry');
    });
    expect(insp().getByText(/^From the test run at/)).toBeTruthy();
    expect(insp().queryByText(/^From testing this step at/)).toBeNull();
    expect(insp().getByText('available as {{check.…}}')).toBeTruthy();
  });

  it('collapses a large value, with a control to expand it (TST-10)', async () => {
    const big = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`field${i}`, i]));
    const { insp, select } = setup({ sampleInput: big });
    select('form');
    fireEvent.click(insp().getByRole('tab', { name: 'Input / Output' }));
    // The trigger's input and output are both the payload: each folds on its own.
    const [more] = await insp().findAllByRole('button', { name: /^Show all \d+ lines$/ });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    const block = document.getElementById(more.getAttribute('aria-controls')!)!;
    expect(block.textContent).toContain('field0');
    expect(block.textContent).not.toContain('field29');
    // A native button: Enter and Space work from the keyboard.
    expect(more.tagName).toBe('BUTTON');
    fireEvent.click(more);
    expect(block.textContent).toContain('field29');
    const less = insp().getByRole('button', { name: 'Show less' });
    expect(insp().getAllByRole('button', { name: /^Show all \d+ lines$/ })).toHaveLength(1);
    expect(less.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(less);
    expect(block.textContent).not.toContain('field29');
  });

  it('pins and unpins a step’s output for test runs', async () => {
    const { insp, select, ref, container } = setup();
    await act(async () => {
      await ref.current!.testRun('dry');
    });
    select('email');
    fireEvent.click(insp().getByRole('tab', { name: 'Input / Output' }));
    fireEvent.click(await insp().findByRole('button', { name: 'Pin this output' }));
    expect(insp().getByText(/Pinned — test runs use this output/)).toBeTruthy();
    expect(container.querySelector('[data-id="email"] .kwwb-pin')).toBeTruthy();
    fireEvent.click(insp().getByRole('button', { name: 'Unpin' }));
    expect(container.querySelector('[data-id="email"] .kwwb-pin')).toBeNull();
    expect(insp().getByRole('button', { name: 'Pin this output' })).toBeTruthy();
  });

  it('summarises several selected steps and deletes them together', () => {
    const { insp, ref } = setup();
    fireEvent.keyDown(document.querySelector('.kwwb')!, { key: 'a', ctrlKey: true });
    expect(insp().getByText('4 steps selected')).toBeTruthy();
    fireEvent.click(insp().getByRole('button', { name: 'Delete all' }));
    expect(ref.current!.getDefinition().nodes).toHaveLength(0);
  });
});

describe('inspector data helpers', () => {
  it('finds the token being typed inside {{ }}', () => {
    expect(tokenAt('Hi {{form.na', 12)).toEqual({ token: 'form.na', kind: 'var' });
    expect(tokenAt('{{ a | low', 10)).toEqual({ token: 'low', kind: 'pipe' });
    expect(tokenAt('{{ a || b', 9)).toEqual({ token: 'b', kind: 'var' });
    expect(tokenAt('{{a}} b', 7)).toBeNull();
  });

  it('turns condition rows into an expression and back', () => {
    const settings = { logic: 'all', conditions: [{ left: '{{score.value}}', op: 'gte', right: '70' }, { left: '{{form.email}}', op: 'notEmpty', right: '' }] };
    const expr = conditionsToExpression(settings);
    expect(expr).toBe('score.value >= 70 && !isEmpty(form.email)');
    expect(expressionToConditions(expr)).toEqual({ ok: true, logic: 'all', conditions: settings.conditions });
    expect(expressionToConditions('a > 1 && b < 2 || c')).toMatchObject({ ok: false, reason: 'mixed' });
    expect(expressionToConditions('a +')).toMatchObject({ ok: false, reason: 'syntax' });
  });

  it('gives a step the variables set before it, and not those skipped in the run', () => {
    const def = leadRouting();
    def.edges.push({ id: 'e9', from: 'tag', to: 'email' });
    const data = previewData({ definition: def, registry: createStepRegistry(), record: null, pins: {}, testInput: SAMPLE });
    expect(varsFor(def, 'email', data)).toEqual({ segment: 'personal' });
    expect(varsFor(def, 'check', data)).toEqual({});
    const ran = previewData({
      definition: def,
      registry: createStepRegistry(),
      record: { steps: { tag: { status: 'skipped', attempts: [] } } } as never,
      pins: {},
      testInput: SAMPLE,
    });
    expect(varsFor(def, 'email', ran)).toEqual({});
  });

  it('gives a Repeat’s body and conditions {{index}} but no {{item}} (FLW-16)', () => {
    const def: WorkflowDefinition = {
      id: 'wf_r',
      schemaVersion: 1,
      name: 'Repeat',
      nodes: [
        { id: 'start', type: 'trigger.manual', settings: {} },
        { id: 'again', type: 'logic.while', settings: { mode: 'until', conditions: [{ left: '{{index}}', op: 'gte', right: '3' }], cap: 5 } },
        { id: 'bump', type: 'util.set', settings: { name: 'n', value: '{{index}}' } },
      ],
      edges: [
        { id: 'e1', from: 'start', to: 'again' },
        { id: 'e2', from: 'again', to: 'bump', port: 'each' },
      ],
    };
    const registry = createStepRegistry();
    const data = previewData({ definition: def, registry, record: null, pins: {}, testInput: {} });
    expect(scopeFor(def, 'bump', data)).toMatchObject({ index: 0 });
    expect(scopeFor(def, 'bump', data)).not.toHaveProperty('item');
    expect(scopeFor(def, 'again', data)).toMatchObject({ index: 0 });
    expect(summaryOf(def.nodes[1], registry.get('logic.while'))).toBe('Until index gte 3 · at most 5');
  });

  it('masks sensitive paths, with form. naming the form trigger', () => {
    const def = leadRouting();
    def.nodes[0].id = 'signup';
    expect(maskPaths({ signup: { phone: '1', name: 'A' } }, ['form.phone'], def)).toEqual({ signup: { phone: '•••• personal data', name: 'A' } });
  });
});

describe('step options', () => {
  it('sets retries, error handling and notes on the step, and turns it off (RUN-10, RUN-28, CNV-10)', async () => {
    const { ref, insp, select, node } = setup();
    select('email');
    fireEvent.click(insp().getByRole('button', { name: 'Options' }));
    // The controls load with the section's first opening.
    fireEvent.change(await insp().findByLabelText('Retries on failure'), { target: { value: '5' } });
    fireEvent.change(insp().getByLabelText('If this step fails'), { target: { value: 'continue' } });
    fireEvent.change(insp().getByLabelText('Notes'), { target: { value: 'Owned by sales' } });
    expect(node('email').options).toEqual({ retries: 5, onError: 'continue', notes: 'Owned by sales' });
    fireEvent.click(insp().getByRole('switch', { name: /Disable this step/ }));
    expect(node('email').disabled).toBe(true);
    act(() => ref.current!.undo());
    expect(node('email').disabled).toBeUndefined();
  });

  it('isn’t offered for the trigger', () => {
    const { insp, select } = setup();
    select('form');
    expect(insp().queryByRole('button', { name: 'Options' })).toBeNull();
  });
});

describe('function and pipe help', () => {
  it('has English and Spanish help for every function and pipe the interpreter offers', async () => {
    const { en, es } = await import('../../i18n/messages');
    const { FUNCTION_DOCS, PIPE_DOCS } = await import('./data');
    const { functionNames, builtInPipes, workflowFunctions } = await import('@kraftwizard/expressions');
    // Every function and pipe the interpreter offers has help, those added since the first release too (MAP-03, MAP-04).
    expect([...FUNCTION_DOCS.keys()].sort()).toEqual([...new Set([...functionNames, ...Object.keys(workflowFunctions)])].sort());
    expect([...PIPE_DOCS.keys()].sort()).toEqual(Object.keys(builtInPipes).sort());
    const keys = [...[...FUNCTION_DOCS.keys()].map((k) => `fn.${k}`), ...[...PIPE_DOCS.keys()].map((k) => `pipe.${k}`)];
    for (const k of keys) {
      expect(en[k], k).toBeTruthy();
      expect(es[k], k).toBeTruthy();
      expect(es[k], k).not.toBe(en[k]);
    }
  });
});

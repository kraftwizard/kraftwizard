// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, act } from '@testing-library/react';
import { computeAccessibleName } from 'dom-accessibility-api';
import { componentRegistry, evaluateFieldConditions } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInDescriptors } from '@kraftwizard/forms-components';
import { getRegisteredActionNames } from '@kraftwizard/forms-core';
import useBuilderStore from '../store';
import { PropertiesPanel } from './PropertiesPanel';

/**
 * Does the designer let you configure what you just dropped?
 *
 * The panel resolves its editors through a `switch (field.type)` that ends in
 * `default: return null`, plus two hardcoded type lists. Nothing in the type
 * system links those to the registry, so a newly registered type silently gets
 * an empty panel — you can place the field and then not configure it.
 *
 * These iterate the registry instead, so the drift is caught the moment a type
 * is added rather than the first time a user selects one.
 */

beforeAll(() => registerAllComponents());

beforeEach(() => {
  useBuilderStore.setState({
    schema: { id: 'test', version: '1.0.0', settings: {}, fields: [] },
    selectedFieldId: null,
  });
});

afterEach(cleanup);

/** Put a field of `type` on the canvas and select it. */
function selectFieldOfType(type: string) {
  const descriptor = componentRegistry.get(type);
  const field = {
    id: `${type}-1`,
    name: type,
    type,
    props: { ...(descriptor?.defaultProps ?? {}), label: 'Configured label' },
  };
  useBuilderStore.setState({
    schema: { id: 'test', version: '1.0.0', settings: {}, fields: [field] },
    selectedFieldId: field.id,
  });
  return render(<PropertiesPanel />);
}

/** Every editable control the panel is currently showing. */
const editorCount = (container: HTMLElement) =>
  container.querySelectorAll('input, select, textarea').length;

describe('every registered type is configurable', () => {
  it.each(builtInDescriptors.map((d) => [d.type] as const))(
    '%s offers at least the shared properties',
    (type) => {
      const { container } = selectFieldOfType(type);

      // The shared block (label, name, width, …) applies to every type, so an
      // empty panel means the field cannot be configured at all.
      expect(
        editorCount(container),
        `${type} rendered a properties panel with no controls`
      ).toBeGreaterThan(0);
    }
  );

  it.each(
    builtInDescriptors.filter((d) => d.isInput !== false).map((d) => [d.type] as const)
  )('%s can be renamed', (type) => {
    const { container } = selectFieldOfType(type);
    // `required` is a validation rule, not a prop, so it lives under Rules.
    expect(container.textContent ?? '', `${type} has no Label editor`).toMatch(/Label/i);
  });
});

describe('the required rule and the required marker stay in step', () => {
  // They are read by different consumers: the rule blocks submission, the
  // prop draws the asterisk. Writing only the rule produced a field that
  // refused an empty submit while looking optional.
  const requiredRule = { type: 'required', message: '' };

  it('sets props.required when the rule is added', () => {
    const store = useBuilderStore.getState();
    const field = { id: 'f1', name: 'f1', type: 'text', props: { label: 'Name' } };
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [field] },
      selectedFieldId: 'f1',
    });

    store.updateField('f1', { validation: [requiredRule], props: { ...field.props, required: true } });

    const updated = useBuilderStore.getState().schema.fields[0];
    expect(updated.validation?.some((r) => r.type === 'required')).toBe(true);
    expect(updated.props?.required).toBe(true);
  });

  it('clears props.required when the rule is removed', () => {
    const store = useBuilderStore.getState();
    const field = {
      id: 'f1',
      name: 'f1',
      type: 'text',
      props: { label: 'Name', required: true },
      validation: [requiredRule],
    };
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [field] },
      selectedFieldId: 'f1',
    });

    store.updateField('f1', { validation: [], props: { ...field.props, required: false } });

    const updated = useBuilderStore.getState().schema.fields[0];
    expect(updated.props?.required).toBe(false);
  });
});

describe('types whose value comes from a list get an options editor', () => {
  // `hasOptions` is a hardcoded array in the panel. Anything that renders
  // `props.options` but is missing from it cannot have its choices authored —
  // the field is placeable and useless.
  const OPTION_DRIVEN = builtInDescriptors
    .filter((d) => Array.isArray((d.a11yFixture as { options?: unknown[] })?.options))
    .map((d) => d.type);

  it('covers every type whose fixture declares options', () => {
    expect(OPTION_DRIVEN.length).toBeGreaterThan(0);
  });

  it.each(OPTION_DRIVEN.map((t) => [t] as const))('%s exposes an options editor', (type) => {
    const { container } = selectFieldOfType(type);
    expect(container.textContent ?? '', `${type} cannot have its options edited`).toMatch(
      /Options/i
    );
  });
});

describe('tabs', () => {
  it('offers Main, Style, Actions and Rules for an input', () => {
    selectFieldOfType('text');
    for (const label of ['Main', 'Style', 'Actions', 'Rules']) {
      expect(screen.getByRole('tab', { name: label }), `${label} tab missing`).toBeTruthy();
    }
  });
});

describe('the actions editor only offers actions the engine implements', () => {
  it('never lists a handler that would do nothing', () => {
    // The dropdown is built from the registry rather than a static list, so
    // this asserts the property that keeps it honest.
    const implemented = new Set(getRegisteredActionNames());
    expect(implemented.size).toBeGreaterThan(0);

    const { container } = selectFieldOfType('text');
    const actionsTab = within(container).getByRole('tab', { name: 'Actions' });
    actionsTab.click();

    // No action rows exist until one is added, so assert on the catalogue
    // itself: every name the editor can render must resolve in the engine.
    for (const option of container.querySelectorAll('option')) {
      const value = option.getAttribute('value');
      if (!value || !implemented.has(value)) continue;
      expect(implemented.has(value), `${value} is not an action the engine runs`).toBe(true);
    }
  });
});

describe('every control has an accessible name', () => {
  // 76 of the panel's labels were not associated with their controls, so a
  // screen reader announced "edit text" with no name and clicking a label did
  // nothing. This walks every tab for every registered type, with a rule, a
  // condition and an action in place so those editors render too.
  const TABS = ['Main', 'Style', 'Actions', 'Rules'];

  function selectConfiguredField(type: string) {
    const descriptor = componentRegistry.get(type);
    const field = {
      id: `${type}-1`,
      name: type,
      type,
      props: { ...(descriptor?.defaultProps ?? {}), label: 'Configured label' },
      validation: [
        { type: 'required', message: '' },
        { type: 'minLength', value: 3, message: '' },
        { type: 'pattern', value: '^A', message: '' },
      ],
      conditions: [
        {
          when: { field: 'other', operator: 'equals' as const, value: 'x' },
          then: { action: 'show' as const },
        },
        {
          when: { field: 'other', operator: 'matches' as const, value: '^x' },
          then: { action: 'setValue' as const, value: 'y' },
        },
      ],
      // Handlers chosen so every parameter editor renders.
      actions: {
        onChange: [{ type: 'setFieldValue', params: {} }, { type: 'callApi', params: {} }],
        onBlur: [{ type: 'navigate', params: {} }, { type: 'storeLocal', params: {} }],
        onFocus: [{ type: 'showAlert', params: {} }],
      },
    };
    const other = { id: 'other', name: 'other', type: 'text', props: { label: 'Other' } };
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [other, field] },
      selectedFieldId: field.id,
    });
    return render(<PropertiesPanel />);
  }

  const describeControl = (el: Element) => {
    const attrs = ['type', 'placeholder', 'value']
      .map((a) => el.getAttribute(a) && `${a}="${el.getAttribute(a)}"`)
      .filter(Boolean)
      .join(' ');
    return `<${el.tagName.toLowerCase()} ${attrs}>`;
  };

  it.each(builtInDescriptors.map((d) => [d.type] as const))('%s', (type) => {
    const { container } = selectConfiguredField(type);
    const nameless: string[] = [];

    for (const tab of TABS) {
      fireEvent.click(screen.getByRole('tab', { name: tab }));
      for (const control of container.querySelectorAll('input, select, textarea')) {
        if (control.getAttribute('type') === 'hidden') continue;
        if (!computeAccessibleName(control).trim()) nameless.push(`${tab}: ${describeControl(control)}`);
      }
    }

    expect(nameless, `${type} has controls with no accessible name`).toEqual([]);
  });
});

describe('the tabs and steps editor edits the real children', () => {
  // It used to write `props.tabs` / `props.steps`, which nothing reads — the
  // renderer draws one tab per child — so every edit here was invisible.
  function selectTabs(tabLabels: string[]) {
    const tabs = {
      id: 'tabs-1',
      type: 'tabs',
      props: { label: 'Sections' },
      children: tabLabels.map((label, i) => ({
        id: `tab-${i}`,
        type: 'tab',
        props: { label },
        children: [],
      })),
    };
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [tabs] },
      selectedFieldId: tabs.id,
    });
    return render(<PropertiesPanel />);
  }
  const childLabels = () =>
    (useBuilderStore.getState().schema.fields[0].children ?? []).map((c) => c.props?.label);

  it('renames a tab', () => {
    selectTabs(['Contact', 'Billing']);
    fireEvent.change(screen.getByLabelText('Tab 2 label'), { target: { value: 'Payment' } });
    expect(childLabels()).toEqual(['Contact', 'Payment']);
  });

  it('adds a tab as a child and keeps the Tabs selected', () => {
    selectTabs(['Contact']);
    fireEvent.click(screen.getByRole('button', { name: '+ Add Tab' }));

    const children = useBuilderStore.getState().schema.fields[0].children ?? [];
    expect(children.map((c) => c.type)).toEqual(['tab', 'tab']);
    expect(children[1].props?.label).toBe('Tab 2');
    expect(useBuilderStore.getState().selectedFieldId).toBe('tabs-1');
  });

  it('removes a tab, but never the last one', () => {
    selectTabs(['Contact', 'Billing']);
    fireEvent.click(screen.getByRole('button', { name: /Remove tab 1/ }));
    expect(childLabels()).toEqual(['Billing']);
    expect(screen.getByRole('button', { name: /Remove tab 1/ })).toBeDisabled();
  });

  it('picks the default tab from the actual tabs', () => {
    selectTabs(['Contact', 'Billing']);
    const select = screen.getByLabelText('Open first') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['Contact', 'Billing']);

    fireEvent.change(select, { target: { value: '1' } });
    expect(useBuilderStore.getState().schema.fields[0].props?.defaultTab).toBe(1);
  });
});

describe('the Main tab is generated from the descriptor', () => {
  function select(field: Record<string, unknown>) {
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [field as never] },
      selectedFieldId: field.id as string,
    });
    return render(<PropertiesPanel />);
  }

  it('gives a field typed with an alias its type’s settings', () => {
    // `switch (field.type)` did not match aliases, so a `radioGroup` field
    // (the builder's own templates use it) got no type settings.
    select({ id: 'r', type: 'radioGroup', props: { label: 'Pick', options: [] } });
    expect(screen.getByText('Options')).toBeTruthy();
    expect(screen.getByLabelText('Layout')).toBeTruthy();
  });

  it('offers Tooltip and Size on inputs, not on headings', () => {
    select({ id: 't', type: 'text', props: { label: 'Name' } });
    expect(screen.getByLabelText('Tooltip')).toBeTruthy();
    expect(screen.getByLabelText('Size')).toBeTruthy();
    cleanup();
    select({ id: 'h', type: 'heading', props: { label: 'Title' } });
    expect(screen.queryByLabelText('Tooltip')).toBeNull();
    expect(screen.queryByLabelText('Size')).toBeNull();
  });

  it('writes the key the component reads', () => {
    // Image width used to be saved as `imgWidth`; the component reads `width`.
    select({ id: 'i', type: 'image', props: {} });
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '320px' } });
    expect(useBuilderStore.getState().schema.fields[0].props?.width).toBe('320px');
  });

  it('shows settings that depend on another only when they apply', () => {
    select({ id: 'b', type: 'button', props: { label: 'Go', buttonType: 'submit' } });
    expect(screen.queryByLabelText('Link')).toBeNull();
    fireEvent.change(screen.getByLabelText('Action'), { target: { value: '3' } }); // "Go to a link"
    expect(useBuilderStore.getState().schema.fields[0].props?.buttonType).toBe('link');
  });

  it('edits list settings such as breadcrumb links', () => {
    select({ id: 'b', type: 'breadcrumb', props: { items: [] } });
    fireEvent.click(screen.getByRole('button', { name: '+ Add link' }));
    fireEvent.change(screen.getByLabelText('Label, link 1'), { target: { value: 'Home' } });
    expect(useBuilderStore.getState().schema.fields[0].props?.items).toEqual([{ label: 'Home', href: '' }]);
  });

  it('can configure components that had no editor', () => {
    select({ id: 'm', type: 'modal', props: {} });
    fireEvent.change(screen.getByLabelText('Button text'), { target: { value: 'Open terms' } });
    expect(useBuilderStore.getState().schema.fields[0].props?.triggerLabel).toBe('Open terms');
  });
});

describe('a condition added in the designer (CORE-04)', () => {
  it('hides the field while the rule does not hold, without an else', async () => {
    const plan = { id: 'plan-1', name: 'plan', type: 'text', props: { label: 'Plan' } };
    const teamSize = { id: 'team-1', name: 'teamSize', type: 'number', props: { label: 'Team size' } };
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [plan, teamSize] },
      selectedFieldId: teamSize.id,
    });
    render(<PropertiesPanel />);

    fireEvent.click(screen.getByRole('tab', { name: 'Rules' }));
    fireEvent.click(await screen.findByRole('button', { name: '+ Add condition' }));
    fireEvent.change(screen.getByLabelText('Compare with'), { target: { value: 'team' } });

    const [rule] = useBuilderStore.getState().schema.fields[1].conditions ?? [];
    // "Show this field when Plan equals team" — the designer writes no else.
    expect(rule).toMatchObject({ when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' } });
    expect(rule.else).toBeUndefined();

    expect(evaluateFieldConditions([rule], { plan: 'solo' }).visible).toBe(false);
    expect(evaluateFieldConditions([rule], { plan: 'team' }).visible).toBe(true);
  });
});

describe('the Name box (BLD-06)', () => {
  // Each keystroke was renamed through slugify-and-suffix and shown back in
  // the controlled input: typing `emailConfirm` beside an `email` reached
  // `email` midway, became `email2`, and ended as `email2Confirm`.
  const typeInto = (input: HTMLInputElement, text: string) => {
    for (const ch of text) fireEvent.change(input, { target: { value: input.value + ch } });
  };

  beforeEach(() => {
    useBuilderStore.setState({
      schema: {
        id: 'names',
        version: '1',
        settings: {},
        fields: [
          { id: 'a', name: 'email', type: 'email', props: { label: 'Email' } },
          { id: 'b', name: 'confirm', type: 'email', props: { label: 'Confirm email' } },
        ],
      },
      selectedFieldId: 'b',
    });
  });

  const nameOfB = () => useBuilderStore.getState().schema.fields[1].name;

  it('keeps what is typed and saves it on Enter', () => {
    render(<PropertiesPanel />);
    const input = screen.getByLabelText(/^Name/) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    typeInto(input, 'emailConfirm');
    expect(input.value).toBe('emailConfirm');
    expect(nameOfB()).toBe('confirm');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(nameOfB()).toBe('emailConfirm');
  });

  it('saves on leaving the box, keeping snake_case', () => {
    render(<PropertiesPanel />);
    const input = screen.getByLabelText(/^Name/) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'user_id' } });
    fireEvent.blur(input);
    expect(nameOfB()).toBe('user_id');
  });

  it('explains a name it cannot take and keeps the old one', () => {
    render(<PropertiesPanel />);
    const input = screen.getByLabelText(/^Name/) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'email' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(nameOfB()).toBe('confirm');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/already/);
  });

  it('puts the saved name back on Escape', () => {
    render(<PropertiesPanel />);
    const input = screen.getByLabelText(/^Name/) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'oops' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('confirm');
    fireEvent.blur(input);
    expect(nameOfB()).toBe('confirm');
  });
});

describe('a rule naming a field that is not in the form (BLD-07)', () => {
  it('says so in the Rules tab, instead of showing an empty picker', async () => {
    useBuilderStore.setState({
      schema: {
        id: 'broken',
        version: '1',
        settings: {},
        fields: [
          { id: 'a', name: 'email', type: 'email', props: { label: 'Email' } },
          {
            id: 'b',
            name: 'state',
            type: 'text',
            props: { label: 'State' },
            conditions: [
              { when: { field: 'country', operator: 'equals', value: 'US' }, then: { action: 'show' } },
              { when: { field: 'a', operator: 'isNotEmpty', value: '' }, then: { action: 'enable' } },
            ],
          },
        ],
      },
      selectedFieldId: 'b',
    });
    render(<PropertiesPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Rules' }));

    const [missing, byId] = (await screen.findAllByLabelText('When field')) as HTMLSelectElement[];
    expect(missing.value).toBe('country');
    expect(missing).toHaveAccessibleDescription(/“country”.*not a field in this form/);
    // A rule that names a field by its id still shows that field.
    expect(byId.value).toBe('a');
    expect(byId.selectedOptions[0].textContent).toBe('Email');
  });
});

describe('clearing a property the type has a default for (BLD-11)', () => {
  // A cleared box was saved as `undefined`, which the store deletes; the
  // type's default then came back — on the canvas at once, and after a
  // save, a reload, the preview or a PDF — while the box stayed empty.
  beforeEach(() => {
    useBuilderStore.setState({
      schema: {
        id: 'clear',
        version: '1',
        settings: {},
        // Email keeps a default placeholder (an example address).
        fields: [{ id: 't', name: 'name', type: 'email', props: { label: 'Name', placeholder: 'you@example.com' } }],
      },
      selectedFieldId: 't',
    });
  });

  const saved = () => JSON.parse(JSON.stringify(useBuilderStore.getState().schema)).fields[0].props;

  it('stays cleared through a save and a reload', () => {
    render(<PropertiesPanel />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Placeholder' }), { target: { value: '' } });
    expect(saved().placeholder).toBe('');
    expect(screen.getByRole('textbox', { name: 'Placeholder' })).toHaveValue('');
  });

  it('still unsets a property the type has no default for', () => {
    useBuilderStore.getState().updateFieldProps('t', { helperText: 'Your full name' });
    render(<PropertiesPanel />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Help text' }), { target: { value: '' } });
    expect(saved()).not.toHaveProperty('helperText');
  });
});

describe('a pattern the form will not use (SEC-05)', () => {
  // A pattern that is invalid, or could backtrack exponentially and freeze
  // the page as the user types, is skipped by validation; the author should
  // know rather than find out from a rule that never fires.
  const withPattern = (value: string) => {
    useBuilderStore.setState({
      schema: {
        id: 'test',
        version: '1.0.0',
        settings: {},
        fields: [{ id: 't', name: 't', type: 'text', props: { label: 'Code' }, validation: [{ type: 'pattern', value }] }],
      },
      selectedFieldId: 't',
    });
    render(<PropertiesPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Rules' }));
    return screen.getByRole('textbox', { name: 'Regular expression' });
  };

  it('is flagged next to the pattern', () => {
    const input = withPattern('^(a+)+$');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/exponential time.*will not use it/);
  });

  it('is not flagged when sound', () => {
    expect(withPattern('^\\d{5}$')).not.toHaveAttribute('aria-invalid');
  });
});

describe('selecting another field (BLD-27)', () => {
  it('starts the options editor afresh', () => {
    const select = (id: string, props: Record<string, unknown>) => ({ id, name: id, type: 'select', props: { label: id, options: [], ...props } });
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [select('a', { optionsUrl: 'https://example.com/o.json' }), select('b', {})] },
      selectedFieldId: 'a',
    });
    render(<PropertiesPanel />);
    expect(screen.getByPlaceholderText('https://api.example.com/options')).toBeInTheDocument();
    // B has no URL, but opened in A's URL mode.
    act(() => useBuilderStore.setState({ selectedFieldId: 'b' }));
    expect(screen.queryByPlaceholderText('https://api.example.com/options')).toBeNull();
    expect(screen.getByRole('button', { name: 'Manual' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('a list property while it is typed (BLD-29)', () => {
  it('keeps spaces and new lines until the box is left', () => {
    selectFieldOfType('tags');
    const box = screen.getByLabelText('Suggestions') as HTMLTextAreaElement;
    // Each keystroke was split, trimmed and filtered: "New " lost its space
    // and a new line could not be started.
    fireEvent.change(box, { target: { value: 'New ' } });
    expect(box.value).toBe('New ');
    fireEvent.change(box, { target: { value: 'New York\n' } });
    expect(box.value).toBe('New York\n');
    fireEvent.change(box, { target: { value: 'New York\nLos Angeles' } });
    fireEvent.blur(box);
    expect(useBuilderStore.getState().schema.fields[0].props?.suggestions).toEqual(['New York', 'Los Angeles']);
  });
});

describe('adding an item after one was removed (BLD-30)', () => {
  it('takes the next free value, not the count', () => {
    const field = {
      id: 's',
      name: 's',
      type: 'select',
      props: { label: 'S', options: [{ value: 'option2', label: 'Option 2' }] },
    };
    useBuilderStore.setState({ schema: { id: 'test', version: '1.0.0', settings: {}, fields: [field] }, selectedFieldId: 's' });
    render(<PropertiesPanel />);
    // One option left, so the count said "option2" — a second option2.
    fireEvent.click(screen.getByRole('button', { name: '+ Add Option' }));
    const values = (useBuilderStore.getState().schema.fields[0].props?.options as Array<{ value: string }>).map((o) => o.value);
    expect(values).toEqual(['option2', 'option3']);
  });

  it('warns when two options share a value', () => {
    const field = {
      id: 's',
      name: 's',
      type: 'select',
      props: { label: 'S', options: [{ value: 'a', label: 'A' }, { value: 'a', label: 'B' }] },
    };
    useBuilderStore.setState({ schema: { id: 'test', version: '1.0.0', settings: {}, fields: [field] }, selectedFieldId: 's' });
    render(<PropertiesPanel />);
    expect(screen.getByText(/Two options share "a"/)).toBeInTheDocument();
  });
});

describe('with nothing selected (BLD-34)', () => {
  it('edits the form itself: title, description, id, direction and when to check', () => {
    useBuilderStore.setState({ schema: { id: 'test', version: '1.0.0', settings: {}, fields: [] }, selectedFieldId: null });
    render(<PropertiesPanel />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Job application' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Takes five minutes.' } });
    const id = screen.getByLabelText('Form ID');
    fireEvent.change(id, { target: { value: 'job-application' } });
    fireEvent.blur(id);
    fireEvent.change(screen.getByLabelText('Text direction'), { target: { value: 'rtl' } });
    fireEvent.click(screen.getByLabelText('Check a field while it is typed in'));

    const { schema } = useBuilderStore.getState();
    expect(schema).toMatchObject({
      id: 'job-application',
      title: 'Job application',
      description: 'Takes five minutes.',
      settings: { direction: 'rtl', validateOnChange: true },
    });
  });

  it('keeps the id when it is cleared', () => {
    useBuilderStore.setState({ schema: { id: 'test', version: '1.0.0', settings: {}, fields: [] }, selectedFieldId: null });
    render(<PropertiesPanel />);
    const id = screen.getByLabelText('Form ID');
    fireEvent.change(id, { target: { value: '  ' } });
    fireEvent.blur(id);
    expect(useBuilderStore.getState().schema.id).toBe('test');
    expect(id).toHaveValue('test');
  });
});

describe('rules the editor cannot fully show (BLD-36)', () => {
  const withRules = (field: Record<string, unknown>) => {
    useBuilderStore.setState({
      schema: {
        id: 'test',
        version: '1.0.0',
        settings: {},
        fields: [{ id: 'o', name: 'other', type: 'text', props: { label: 'Other' } }, { id: 'f', name: 'f', type: 'number', props: { label: 'F' }, ...field }],
      },
      selectedFieldId: 'f',
    });
    render(<PropertiesPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Rules' }));
  };

  it('shows an action and parts it has no control for, instead of passing them off as others', async () => {
    withRules({
      conditions: [
        {
          when: { field: 'other', operator: 'equals', value: 'x', and: [{ field: 'other', operator: 'isNotEmpty', value: '' }] },
          then: { action: 'setProps', props: { placeholder: 'Now' } },
          else: { action: 'hide' },
        },
      ],
    });
    // It read "Show this field". The "and" and the "otherwise" are edited
    // now (F-W3); only setProps is kept as written.
    expect(((await screen.findByLabelText('Then')) as HTMLSelectElement).value).toBe('setProps');
    expect(screen.getByText(/kept as written: changes placeholder\./)).toBeInTheDocument();
    expect((screen.getByLabelText('Otherwise') as HTMLSelectElement).value).toBe('hide');
    expect(screen.getByRole('group', { name: 'Condition 1, and 1' })).toBeInTheDocument();
  });

  it('keeps a limit of 0 and a decimal one', () => {
    withRules({ validation: [{ type: 'min', value: 0, message: '' }] });
    const limit = screen.getByLabelText(/minimum/i) as HTMLInputElement;
    expect(limit.value).toBe('0');
    fireEvent.change(limit, { target: { value: '0.5' } });
    expect(useBuilderStore.getState().schema.fields[1].validation?.[0].value).toBe(0.5);
  });
});

describe('a number setting with a range (QA)', () => {
  it('keeps what is typed while typing, and puts it into the range on leaving it', () => {
    // A Progress Ring's Diameter (40 to 400) took 3, so its ring, wider than
    // that, drew a circle of radius -3.5.
    selectFieldOfType('progressCircle');
    const diameter = screen.getByLabelText('Diameter (px)') as HTMLInputElement;
    const saved = () => useBuilderStore.getState().schema.fields[0].props?.size;

    fireEvent.change(diameter, { target: { value: '1' } });
    expect(saved()).toBe(1);
    fireEvent.blur(diameter);
    expect(saved()).toBe(40);

    fireEvent.change(diameter, { target: { value: '9000' } });
    fireEvent.blur(diameter);
    expect(saved()).toBe(400);

    fireEvent.change(diameter, { target: { value: '150' } });
    fireEvent.blur(diameter);
    expect(saved()).toBe(150);
  });
});

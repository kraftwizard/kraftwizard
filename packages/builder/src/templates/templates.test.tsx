// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import {
  KraftForm,
  KraftFormProvider,
  FormRenderer,
  RenderModeProvider,
  componentRegistry,
  getFieldKey,
  useFormStore,
  type DecorateFieldArgs,
  type FieldDefinition,
  type FormSchema,
  type FormStoreInstance,
} from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { templates, getTemplate } from './index';

/**
 * Every bundled template puts every field it defines on screen.
 *
 * A template is the first thing an evaluator opens, and the bundled ones were
 * broken in ways no other test saw. The Contact form lost First and Last name
 * to the row grouping — then refused to submit because those two required
 * fields were empty. Event registration named a type that is not registered
 * and drew "Unknown field type" in place of its session picker.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/**
 * The template without its conditions. Which fields a rule hides is the
 * condition engine's business; here every field the template defines must
 * be able to reach the screen.
 */
function withoutConditions(fields: FieldDefinition[]): FieldDefinition[] {
  return fields.map(({ conditions: _conditions, ...field }) => ({
    ...field,
    ...(field.children ? { children: withoutConditions(field.children) } : {}),
  }));
}

/** A repeater's children are its item template: it renders them, per item. */
const ownsChildValues = (field: FieldDefinition) =>
  Boolean(componentRegistry.get(field.type)?.ownsChildValues);

/** A wizard shows one step at a time; each render picks the step to show. */
type StepChoice = Map<string, number>;

/** Every way to choose which step each wizard shows, so all are covered. */
function stepChoices(fields: FieldDefinition[]): StepChoice[] {
  let choices: StepChoice[] = [new Map()];
  const visit = (list: FieldDefinition[]) => {
    for (const field of list) {
      if (field.type === 'wizard' && field.children?.length) {
        choices = choices.flatMap((choice) =>
          field.children!.map((_, step) => new Map(choice).set(field.id, step))
        );
      }
      if (field.children && !ownsChildValues(field)) visit(field.children);
    }
  };
  visit(fields);
  return choices;
}

/** The fields the renderer itself draws for one choice of wizard steps. */
function rendererFields(fields: FieldDefinition[], steps: StepChoice): FieldDefinition[] {
  return fields.flatMap((field) => {
    if (ownsChildValues(field)) return [field];
    const children =
      field.type === 'wizard' ? [field.children?.[steps.get(field.id) ?? 0]].filter(Boolean) : field.children;
    return [field, ...rendererFields((children ?? []) as FieldDefinition[], steps)];
  });
}

/** The template fields of every repeater, which draw their own labels per item. */
function itemFields(fields: FieldDefinition[]): FieldDefinition[] {
  return fields.flatMap((field) =>
    ownsChildValues(field) ? (field.children ?? []) : itemFields(field.children ?? [])
  );
}

/**
 * Render through the published renderer, recording every field it draws,
 * then move each wizard to its chosen step the way its Next button does.
 */
function renderRecording(schema: FormSchema, steps: StepChoice) {
  const drawn = new Set<string>();
  const record = ({ field, rendered }: DecorateFieldArgs) => {
    drawn.add(field.id);
    return rendered;
  };
  let store: FormStoreInstance | undefined;
  function CaptureStore() {
    store = useFormStore();
    return null;
  }

  const result = render(
    <KraftFormProvider schema={schema}>
      <CaptureStore />
      <RenderModeProvider mode="runtime" decorateField={record}>
        <FormRenderer />
      </RenderModeProvider>
    </KraftFormProvider>
  );
  const wizards = rendererFields(schema.fields, steps).filter((f) => f.type === 'wizard');
  act(() => {
    for (const wizard of wizards) store!.getState().setValue(getFieldKey(wizard), steps.get(wizard.id) ?? 0);
  });
  return { ...result, drawn };
}

describe('every bundled template renders every field it defines', () => {
  it.each(templates.map((t) => [t.name, t] as const))('%s', (_name, template) => {
    const schema: FormSchema = { ...template.schema, fields: withoutConditions(template.schema.fields) };

    for (const steps of stepChoices(schema.fields)) {
      const { container, drawn, unmount } = renderRecording(schema, steps);

      expect(container.textContent ?? '').not.toMatch(/Unknown field type/);

      const missing = rendererFields(schema.fields, steps)
        .filter((field) => !drawn.has(field.id))
        .map((field) => `${field.id} (${field.type})`);
      expect(missing, 'fields the template defines but the renderer never drew').toEqual([]);

      for (const field of itemFields(schema.fields)) {
        const label = field.props?.label;
        if (typeof label === 'string') expect(screen.getAllByText(label).length).toBeGreaterThan(0);
      }

      unmount();
    }
  });
});

describe('the Contact form template', () => {
  it('shows its name fields and submits once the required ones are filled', async () => {
    const onSubmit = vi.fn();
    const onError = vi.fn();
    render(<KraftForm schema={getTemplate('contact')!.schema} handlers={{ onSubmit, onError }} />);

    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    type('First name', 'Ada');
    type('Last name', 'Lovelace');
    type('Email', 'ada@example.com');
    type('Message', 'Do you offer a discount for charities?');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    });

    expect(onError).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' })
    );
  });
});

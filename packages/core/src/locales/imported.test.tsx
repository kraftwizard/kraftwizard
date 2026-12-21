// @vitest-environment node
import '@kraftwizard/forms-core/locales';
import { describe, it, expect, beforeAll } from 'vitest';
import { renderToString } from 'react-dom/server';
import { KraftForm } from '../components';
import { registerFieldType } from '../registry';
import type { FieldComponentProps, FormSchema } from '../types/schema';

/**
 * With `@kraftwizard/forms-core/locales` imported at startup, a Spanish form
 * is Spanish from the first paint, server rendering included: no English to
 * replace, and nothing for hydration to disagree with.
 */

const Input = (props: FieldComponentProps) => <input aria-label={String(props.field.props?.label)} defaultValue="" />;
beforeAll(() => registerFieldType({ type: 'plain', component: Input, label: 'Plain', defaultValue: '' }));

const schema: FormSchema = { id: 'ssr', version: '1', fields: [{ id: 'name', name: 'name', type: 'plain', props: { label: 'Name' } }] };

describe('with the locales imported', () => {
  it('renders Spanish on the server from the start', () => {
    const html = renderToString(<KraftForm schema={schema} locale="es" />);
    expect(html).toContain('Enviar');
    expect(html).not.toContain('>Submit<');
  });
});

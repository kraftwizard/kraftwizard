// @vitest-environment node
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { builtInDescriptors, registerAllComponents } from '../register';

/**
 * Every field type renders on a server without a warning. The phone field's
 * caret effect and the floating panel used `useLayoutEffect`, which React 18
 * warns does nothing on the server, once for each such field in every page a
 * Next.js app rendered.
 */

beforeAll(() => registerAllComponents());
afterEach(() => vi.restoreAllMocks());

const OPTIONS = [{ value: 'a', label: 'A' }];

describe('rendering on a server', () => {
  it('warns about nothing, for every built-in type', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const d of builtInDescriptors) {
      const schema: FormSchema = {
        id: 'ssr',
        version: '1.0.0',
        fields: [{ id: 'f', name: 'f', type: d.type, props: { label: 'Field', options: OPTIONS, ...d.a11yFixture } }],
      };
      renderToString(<KraftForm schema={schema} />);
    }
    const said = [...errors.mock.calls, ...warnings.mock.calls].map((call) => String(call[0]));
    expect(said.filter((message) => /useLayoutEffect/.test(message))).toEqual([]);
  });
});

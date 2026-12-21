import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';
import { htmlToText } from '../internal/html';

/**
 * HTML fields on a server-rendered page (SEC-02).
 *
 * DOMPurify needs a DOM, so the recommended sanitizer returns `''` on the
 * server, and the comment promised "the client render fills it in". It does
 * not: React keeps the server's `innerHTML` on hydration and only logs a
 * mismatch. In Next.js or Remix every sanitized `html` or `staticText` field —
 * the terms beside a consent box — was blank for good (probes SAN-SSR,
 * SAN-HYD). Without a sanitizer, the server and the browser turned HTML into
 * text differently (`&amp;`, paragraph breaks), which is a mismatch too.
 */

beforeAll(() => registerAllComponents());

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const schema: FormSchema = {
  id: 'terms',
  version: '1',
  settings: {},
  fields: [
    { id: 'terms', type: 'html', props: { content: '<p>Read the <strong>terms</strong> &amp; conditions.</p><p>Then agree.</p>' } },
    { id: 'note', type: 'staticText', props: { html: true, content: 'Prices <em>include</em> VAT.' } },
  ],
};

/** A sanitizer that, like DOMPurify, has nothing to work with on the server. */
function serverlessSanitizer() {
  const state = { onServer: true };
  const sanitize = (html: string) => (state.onServer ? '' : html);
  return { state, sanitize };
}

/** Render on the "server", then hydrate that markup in the browser. */
async function serverThenHydrate(element: (sanitize?: (html: string) => string) => React.ReactElement, sanitizer?: ReturnType<typeof serverlessSanitizer>) {
  const html = renderToString(element(sanitizer?.sanitize));
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  if (sanitizer) sanitizer.state.onServer = false;

  const mismatches = vi.spyOn(console, 'error').mockImplementation(() => {});
  await act(async () => {
    root = hydrateRoot(container, element(sanitizer?.sanitize));
  });
  const reported = mismatches.mock.calls.map((call) => call.map(String).join(' '));
  return { html, container, reported };
}

describe('with a sanitizer that needs a DOM (probes SAN-SSR, SAN-HYD)', () => {
  it('renders the text on the server rather than nothing', () => {
    const { sanitize } = serverlessSanitizer();
    const html = renderToString(<KraftForm schema={schema} sanitize={sanitize} />);
    expect(html).toContain('Read the terms &amp; conditions.');
    expect(html).toContain('Prices include VAT.');
  });

  it('shows the sanitized HTML once hydrated, with no mismatch', async () => {
    const { container, reported } = await serverThenHydrate(
      (sanitize) => <KraftForm schema={schema} sanitize={sanitize} />,
      serverlessSanitizer()
    );
    expect(container.querySelector('.kwf-html-content strong')?.textContent).toBe('terms');
    expect(container.querySelector('.kwf-static-text em')?.textContent).toBe('include');
    expect(reported.filter((line) => /did not match|hydrat/i.test(line))).toEqual([]);
  });
});

describe('without a sanitizer', () => {
  it('turns HTML into the same text on the server and in the browser', async () => {
    const { container, reported } = await serverThenHydrate(() => <KraftForm schema={schema} />);
    expect(container.querySelector('.kwf-html-content')?.textContent).toBe(
      'Read the terms & conditions. Then agree.'
    );
    expect(reported.filter((line) => /did not match|hydrat/i.test(line))).toEqual([]);
  });
});

describe('htmlToText', () => {
  it.each([
    ['<p>a</p><p>b</p>', 'a b'],
    ['Fish &amp; chips &lt;3', 'Fish & chips <3'],
    ['&#169; 2026 &#x2014; &quot;ok&quot; &nbsp;done', '© 2026 — "ok" done'],
    ['<style>p { color: red }</style>Visible<script>alert(1)</script>', 'Visible'],
    ['line<br>break', 'line break'],
  ])('%j → %j', (input, expected) => {
    expect(htmlToText(input)).toBe(expected);
  });
});

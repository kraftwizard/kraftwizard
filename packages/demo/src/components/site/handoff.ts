'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormSchema } from '@kraftwizard/forms-core';

/** A form another page hands to the builder: it opens once, then becomes the draft. */
export const BUILDER_HANDOFF_KEY = 'kw-forms-builder-open';

export function openInBuilder(schema: unknown) {
  try {
    sessionStorage.setItem(BUILDER_HANDOFF_KEY, JSON.stringify(schema));
  } catch {
    // Storage blocked: the builder opens its own draft.
  }
}

function takeHandoff(): FormSchema | undefined {
  try {
    const raw = sessionStorage.getItem(BUILDER_HANDOFF_KEY);
    sessionStorage.removeItem(BUILDER_HANDOFF_KEY);
    return raw ? (JSON.parse(raw) as FormSchema) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The form handed over by another page, read once the page is in the browser
 * (`ready`), or undefined when none was.
 *
 * Taken from storage once per mount and kept in a ref: React's StrictMode runs
 * a mount's effects twice in development, and the second run found the
 * storage already emptied by the first and opened an empty form, so "Open in
 * the builder" showed "New Form" on `next dev`.
 */
export function useBuilderHandoff(): { ready: boolean; schema: FormSchema | undefined } {
  const taken = useRef<{ schema: FormSchema | undefined } | null>(null);
  const [state, setState] = useState<{ ready: boolean; schema: FormSchema | undefined }>({ ready: false, schema: undefined });
  useEffect(() => {
    taken.current ??= { schema: takeHandoff() };
    setState({ ready: true, schema: taken.current.schema });
  }, []);
  return state;
}

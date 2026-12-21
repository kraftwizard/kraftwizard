'use client';

import { useRef, useState } from 'react';
import { KraftForm, type FormHandle } from '@kraftwizard/forms-core';
import { CodeBlock } from '@kraftwizard/site-kit';
import { sanitize } from './forms';
import type { Recipe, RecipeId } from '../../data/recipes';

function Http({ method, path, status, tone }: { method: string; path: string; status: string; tone: string }) {
  return (
    <div className="fs-http">
      <span className="kw-badge">{method}</span>
      <b>{path}</b>
      <span className={`kw-badge ${tone}`}>{status}</span>
    </div>
  );
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

/**
 * A recipe's live form: the real `<KraftForm>`, and under it what the
 * submit hands your code. The server recipe plays the server's part: one
 * address is taken, and the 422 goes back onto its field through `setErrors`.
 */
export function LiveRecipe({ id, recipe }: { id: RecipeId; recipe: Recipe }) {
  const form = useRef<FormHandle>(null);
  const [out, setOut] = useState<React.ReactNode>(null);

  const onSubmit = (values: Record<string, unknown>) => {
    if (id === 'server' && String(values.email ?? '').trim().toLowerCase() === 'ada@example.com') {
      const errors = { email: 'That address already has an account' };
      form.current?.setErrors(errors);
      setOut(
        <>
          <Http method="POST" path="/api/signups" status="422 Unprocessable" tone="kw-danger" />
          <CodeBlock lang="json" label="The server replied" code={json({ errors })} />
        </>
      );
      return;
    }
    if (id === 'saving') {
      setOut(
        <>
          <Http method="POST" path="/api/registrations" status="201 Created" tone="kw-success" />
          <CodeBlock lang="json" label="Request body" code={json(values)} />
          <CodeBlock lang="json" label="The server replied" code={json({ id: 'reg_7Hq2Xb', status: 'confirmed' })} />
        </>
      );
      return;
    }
    if (id === 'server') {
      setOut(
        <>
          <Http method="POST" path="/api/signups" status="201 Created" tone="kw-success" />
          <CodeBlock lang="json" label="Values the server kept" code={json(values)} />
        </>
      );
      return;
    }
    setOut(<CodeBlock lang="json" label="What onSubmit receives" code={json(values)} />);
  };

  return (
    <div className="fs-live">
      <div className="fs-live-form">
        <KraftForm
          schema={recipe.schema}
          formRef={form}
          sanitize={sanitize}
          onSubmit={onSubmit}
          // A reply goes stale as soon as the form changes.
          handlers={{ onChange: () => setOut(null), onStepChange: () => setOut(null) }}
        />
      </div>
      <div className="fs-live-out" aria-live="polite">
        {out}
      </div>
    </div>
  );
}

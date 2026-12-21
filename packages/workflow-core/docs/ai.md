# Generating workflows with a language model

The format is machine-checkable: `schema.json` describes a definition,
and `validate()` reports every problem as an issue with a stable `code`, a
JSON Pointer `path` and a plain-English `message`. That is enough for your
own model — the tenant's, on their key — to write a workflow and repair its
mistakes, with nothing of KraftWizard's in the loop.

The loop: ask for a definition, parse it, `migrate()` it (which also fills in
`requires`), `validate()` it against the tenant's registry and allowlist, and
send any errors back to the model to fix. Stop after a few rounds.

```ts
import { migrate, validate, workflowSchema, createStepRegistry, type ValidationIssue, type WorkflowDefinition } from '@kraftwizard/workflow-core';

/** Your model: messages in, text out. */
type Model = (messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>) => Promise<string>;

export async function generateWorkflow(model: Model, request: string, o: { allowedSteps?: string[]; rounds?: number } = {}): Promise<{ definition: WorkflowDefinition | null; issues: ValidationIssue[] }> {
  const registry = createStepRegistry();
  const steps = registry.list().map((m) => `${m.type}: ${m.description} Settings: ${m.settings.map((f) => f.name).join(', ')}`);
  const messages: Parameters<Model>[0] = [
    { role: 'system', content: `Write one KraftWizard workflow as JSON, and nothing else. JSON Schema: ${JSON.stringify(workflowSchema)}\nSteps:\n${steps.join('\n')}` },
    { role: 'user', content: request },
  ];
  let issues: ValidationIssue[] = [];
  for (let round = 0; round < (o.rounds ?? 3); round++) {
    const answer = await model(messages);
    messages.push({ role: 'assistant', content: answer });
    let parsed: unknown;
    try {
      parsed = JSON.parse(answer.replace(/^`{3}(?:json)?\s*|\s*`{3}$/g, ''));
    } catch (e) {
      messages.push({ role: 'user', content: `That isn't valid JSON (${(e as Error).message}). Answer with the workflow's JSON only.` });
      continue;
    }
    const result = validate(parsed, { registry, allowedSteps: o.allowedSteps ?? null });
    issues = result.issues;
    if (result.ok) return { definition: migrate(parsed, registry).definition, issues };
    // Feed the errors back: code, where, and what is wrong.
    const errors = issues.filter((i) => i.level === 'error').map((i) => `- ${i.code} at ${i.path ?? i.nodeId ?? '/'}: ${i.message}`);
    messages.push({ role: 'user', content: `The workflow has these problems; fix them and answer with the whole workflow again:\n${errors.join('\n')}` });
  }
  return { definition: null, issues };
}
```

What comes back is a definition the runtime accepts, or `null` with the last
issues, to show the person. Warnings (`branch.open`, say) don't stop it.

- **Pass the tenant's registry and `allowedSteps`**, so the model only hears
  of steps the tenant may use, and `step.notAllowed` catches one it invents
  anyway.
- **Never run what you didn't validate.** `runtime.start()` validates again
  and refuses errors (`InvalidDefinitionError`), and `activate()`
  does too.
- **The editor flags the rest.** Load the result as a draft: the editor runs
  the same `validate()` and marks every issue on its step, so nothing invalid
  is published unseen.
- **Nothing in a definition runs code**, so a model's mistake can
  fail a run but can't escape the interpreter.

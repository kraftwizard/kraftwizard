/**
 * Saved test cases: an input, the outcomes and pinned outputs to
 * test with, and what the run should do — its status, the steps it runs or
 * skips, and outputs it produces. They live in the definition's `tests`, so
 * they travel with it; the runtime ignores them except to run them.
 */

/** A saved test: input and choices, and what to expect. */
export interface TestCase {
  id: string;
  name: string;
  input: unknown;
  /** The outcome to take at each approval or wait. */
  outcomes?: Record<string, string>;
  /** Outputs to use instead of running these steps. */
  pins?: Record<string, unknown>;
  expect: {
    /** How the run ends: `succeeded`, `failed` or `filtered`. */
    status?: string;
    /** Steps that must run. */
    ran?: string[];
    /** Steps that must not run. */
    skipped?: string[];
    /** Outputs, by step: every key given must match; others are ignored. */
    outputs?: Record<string, unknown>;
  };
}

/** How one saved test went. */
export interface TestCaseResult {
  id: string;
  name: string;
  pass: boolean;
  /** What didn't match, for people. */
  failures: string[];
  runId?: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Whether `actual` has every key of `expected` with the same value, recursively. */
function contains(actual: unknown, expected: unknown): boolean {
  if (isObject(expected)) return isObject(actual) && Object.entries(expected).every(([k, v]) => contains(actual[k], v));
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length && expected.every((v, i) => contains(actual[i], v));
  return Object.is(actual, expected) || (typeof expected === 'number' && actual === expected);
}

const brief = (v: unknown) => {
  const s = JSON.stringify(v);
  return s === undefined ? 'nothing' : s.length > 80 ? `${s.slice(0, 77)}…` : s;
};

/** Checks a finished run against a saved test's expectations. */
export function checkTestCase(tc: TestCase, run: { id?: string; status: string; steps: Record<string, { status: string; output?: unknown }> }): TestCaseResult {
  const failures: string[] = [];
  const e = tc.expect ?? {};
  if (e.status && run.status !== e.status) failures.push(`The run ${run.status}; expected ${e.status}`);
  const ran = (id: string) => ['succeeded', 'failed'].includes(run.steps[id]?.status ?? '');
  for (const id of e.ran ?? []) if (!ran(id)) failures.push(`“${id}” didn’t run`);
  for (const id of e.skipped ?? []) if (ran(id)) failures.push(`“${id}” ran; expected it not to`);
  for (const [id, want] of Object.entries(e.outputs ?? {})) {
    const got = run.steps[id]?.output;
    if (!contains(got, want)) failures.push(`“${id}” output ${brief(got)}; expected ${brief(want)}`);
  }
  return { id: tc.id, name: tc.name, pass: !failures.length, failures, ...(run.id ? { runId: run.id } : {}) };
}

/** What's wrong with a definition's saved tests, as `[path, message]` pairs under `/tests`. */
export function testCaseProblems(tests: unknown, stepIds: Set<string>): Array<[string, string]> {
  if (!Array.isArray(tests)) return [['', 'tests is a list of saved test cases']];
  const out: Array<[string, string]> = [];
  const seen = new Set<string>();
  tests.forEach((tc, i) => {
    const p = `/${i}`;
    if (!isObject(tc) || typeof tc.id !== 'string' || !tc.id || seen.has(tc.id)) return out.push([p, 'Each test case needs an ID of its own']);
    seen.add(tc.id);
    if (typeof tc.name !== 'string') out.push([`${p}/name`, 'A test case needs a name']);
    if (!isObject(tc.expect)) return out.push([`${p}/expect`, 'A test case says what to expect']);
    const ex = tc.expect;
    for (const key of ['ran', 'skipped'] as const) {
      const ids = ex[key];
      if (ids === undefined) continue;
      if (!Array.isArray(ids)) out.push([`${p}/expect/${key}`, `expect.${key} is a list of step IDs`]);
      else for (const id of ids) if (!stepIds.has(id as string)) out.push([`${p}/expect/${key}`, `“${String(id)}” isn’t a step`]);
    }
    if (ex.outputs !== undefined) {
      if (!isObject(ex.outputs)) out.push([`${p}/expect/outputs`, 'expect.outputs maps step IDs to outputs']);
      else for (const id of Object.keys(ex.outputs)) if (!stepIds.has(id)) out.push([`${p}/expect/outputs`, `“${id}” isn’t a step`]);
    }
  });
  return out;
}

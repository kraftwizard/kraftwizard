// The module this file augments, imported so the declaration below merges
// with vitest's (and jest-dom's) instead of replacing them.
import 'vitest';
import axeCore, { type AxeResults } from 'axe-core';

/**
 * axe-core on rendered markup, and a matcher for its results.
 *
 * This was vitest-axe 0.1.0, unmaintained since 2022, whose open-ended peer
 * range on vitest broke npm's resolver once the test runner moved to a
 * maintained major. It was a thin wrapper over axe-core; this keeps its
 * behaviour for a container already in the document.
 */
export function axe(element: Element): Promise<AxeResults> {
  return axeCore.run(element);
}

export function toHaveNoViolations(results: AxeResults) {
  const { violations } = results;
  const pass = violations.length === 0;
  const report = () =>
    violations
      .map(
        (violation) =>
          `${violation.help} (${violation.id})\n` +
          violation.nodes.map((node) => `  at ${node.target.join(', ')}\n  ${node.html}\n  ${node.failureSummary ?? ''}`).join('\n')
      )
      .join('\n\n');
  return {
    pass,
    actual: violations,
    message: () => (pass ? 'Expected accessibility violations, found none' : `Expected no accessibility violations:\n\n${report()}`),
  };
}

declare module 'vitest' {
  // `T = any`, as jest-dom declares it: declarations with different type
  // parameters do not merge, and every jest-dom matcher went untyped.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  interface Assertion<T = any> {
    toHaveNoViolations(): T;
  }
  interface AsymmetricMatchersContaining {
    toHaveNoViolations(): unknown;
  }
}

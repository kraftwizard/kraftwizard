import { useId, useMemo } from 'react';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { schemaExpressionIssues } from '@kraftwizard/expressions/checks';
import { useBuilderStore } from '../store';
import { findPath } from '../store/paths';

/** A field's place in a schema, as the expression checks name it: `fields[2].children[0]`. */
export function schemaPathOf(fields: FieldDefinition[], fieldId: string): string {
  const path = findPath(fields, fieldId) ?? [];
  return path.reduce((at, index, depth) => `${at}${depth ? '.children' : 'fields'}[${index}]`, '');
}

/**
 * A formula, with what is wrong with it under it as it is typed:
 * `schemaExpressionIssues` over the form, the issues at `path`. It parsed
 * nowhere until the form ran, where a typo gave a blank result and no reason.
 */
export function ExpressionInput({
  value,
  onChange,
  path,
  id,
  label,
  placeholder,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Where the expression is in the schema. */
  path: string;
  id?: string;
  /** For a box with no `<label>` of its own. */
  label?: string;
  placeholder?: string;
  hint?: string;
}) {
  const schema = useBuilderStore((state) => state.schema);
  const own = useId();
  // A formula not yet begun isn't wrong.
  const issues = useMemo(() => schemaExpressionIssues(schema), [schema]).filter((issue) => issue.path === path && value.trim());
  const hasError = issues.some((issue) => issue.severity === 'error');
  const notes = `${own}notes`;
  return (
    <>
      <textarea
        id={id}
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        aria-invalid={hasError || undefined}
        aria-describedby={issues.length || hint ? notes : undefined}
        placeholder={placeholder}
        spellCheck={false}
        className="kwf-properties-input kwf-expression-input text-xs"
      />
      {issues.length || hint ? (
        <div id={notes} className="kwf-expression-notes">
          {hint ? <p>{hint}</p> : null}
          {issues.map((issue, i) => (
            <p key={i} className={issue.severity === 'error' ? 'kwf-json-error' : 'kwf-tr-flag'}>
              {issue.message}
            </p>
          ))}
        </div>
      ) : null}
    </>
  );
}

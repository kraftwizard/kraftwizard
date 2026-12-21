/**
 * The format as JSON Schema, also published as
 * `@kraftwizard/workflow-core/schema.json`. It checks shape only;
 * `validate()` checks the rest.
 */
import schema from '../../schema.json';

/** The workflow format as JSON Schema, the same document as `@kraftwizard/workflow-core/schema.json`. */
export const workflowSchema: Readonly<Record<string, unknown>> = schema;

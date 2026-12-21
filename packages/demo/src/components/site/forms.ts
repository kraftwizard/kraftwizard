'use client';

import { setExpressionEvaluator } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { evaluateExpression } from '@kraftwizard/expressions';

// The renderer resolves field types through the registry, and computed fields
// need an evaluator: core ships none, so a form without them never pulls in
// the parser. Every page with a live form imports this module first.
registerAllComponents();
setExpressionEvaluator(evaluateExpression);

export { sanitize } from '@kraftwizard/sanitize-dompurify';

export { BUILDER_HANDOFF_KEY, openInBuilder } from './handoff';

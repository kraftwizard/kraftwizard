---
'@kraftwizard/expressions': patch
---

Adds pipes and `{{ }}` templates for workflow settings: `evaluatePipeline`, `renderTemplate`, `templateValue`, `templateIssues`, `templatePaths`, `builtInPipes` and `workflowFunctions`. Forms don't read pipes unless asked: by default `evaluateExpression` reads `|` as bitwise OR, and fields named like a pipe are tracked as dependencies.

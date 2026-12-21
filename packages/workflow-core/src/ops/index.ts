/**
 * @kraftwizard/workflow-core/ops — operating workflows on the host: compare
 * runs, alert rules, insights, log streaming
 *, secret managers and an audit log. Everything
 * runs on the host's data and sends only where the host says; the main
 * entry and the editor don't load it.
 */
export { compareRuns } from './compare';
export type { RunComparison } from './compare';
export { watchAlerts, memoryChannel } from './alerts';
export type { Alert, AlertChannel, AlertRule } from './alerts';
export { insights } from './insights';
export type { Insights, WorkflowInsight } from './insights';
export { streamEvents, forLogs, httpSink, datadogSink, splunkSink, memorySink } from './logs';
export type { LogSink } from './logs';
export { cachedSecrets, vaultSecrets, awsSecrets, secretManagerCredentials } from './secrets';
export type { SecretResolver } from './secrets';
export { memoryAuditLog, matchesAudit, auditToCsv } from './audit';
export type { AuditFilter } from './audit';
export { otelTracer, jsonLogger } from './observability';
export type { OtelApi } from './observability';

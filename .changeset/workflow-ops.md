---
'@kraftwizard/workflow-core': minor
---

A new entry, `@kraftwizard/workflow-core/ops`, for operating workflows on the host's own data: `compareRuns()` shows where two runs' paths split and which outputs differ; `watchAlerts()` sends alerts for failed runs past a threshold, slow runs, missed schedules and connection problems to channels the host defines, with a cooldown; `insights()` gives success rates, durations and volumes per workflow from the run history; `streamEvents()` batches events to Datadog, Splunk or any HTTP intake with retries, never sending approval tokens or links; `vaultSecrets()`, `awsSecrets()`, `cachedSecrets()` and `secretManagerCredentials()` resolve secrets from external managers; and `memoryAuditLog()` and `auditToCsv()` keep, filter and export audit events. In-memory fakes (`memoryChannel`, `memorySink`) are included; no vendor SDK. New guide: docs/operations.md.

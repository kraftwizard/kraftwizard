/**
 * @kraftwizard/workflow-builder/ops — screens for operating workflows:
 * compare two runs, insights, alert rules, the
 * audit log, and roles and permissions. The editor
 * doesn't load them; a host imports only what it shows.
 */
export { RunCompare } from './RunCompare';
export type { RunCompareProps } from './RunCompare';
export { WorkflowInsights } from './WorkflowInsights';
export type { WorkflowInsightsProps } from './WorkflowInsights';
export { AlertRules } from './AlertRules';
export type { AlertRulesProps } from './AlertRules';
export { AuditLog } from './AuditLog';
export type { AuditLogProps } from './AuditLog';
export { RoleManager } from './RoleManager';
export type { RoleManagerProps } from './RoleManager';
export { DEFAULT_ROLES, permissionsFor } from './roles';
export type { Role, Member } from './roles';
export type { OpsProps } from './shell';

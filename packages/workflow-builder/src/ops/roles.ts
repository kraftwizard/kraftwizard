/**
 * Roles on the editor's permission model: a role is a set
 * of the four permissions, a member has one role, and `permissionsFor()`
 * gives the `permissions` prop for a member.
 */
import type { Permissions } from '../builder/types';

/** A role: its name and permissions. Built-in roles can't be renamed or deleted. */
export interface Role {
  id: string;
  name: string;
  permissions: Permissions;
  builtIn?: boolean;
}

/** Someone in the workspace, and their role. */
export interface Member {
  id: string;
  name: string;
  roleId: string;
}

const all = (v: boolean): Permissions => ({ edit: v, test: v, publish: v, actOnRuns: v, viewRuns: v });

/** A starting set: Owner can do everything, Editor builds and tests, Operator acts on runs, Viewer only looks, runs included. */
export const DEFAULT_ROLES: Role[] = [
  { id: 'owner', name: 'Owner', permissions: all(true), builtIn: true },
  { id: 'editor', name: 'Editor', permissions: { edit: true, test: true, publish: false, actOnRuns: false, viewRuns: true } },
  { id: 'operator', name: 'Operator', permissions: { edit: false, test: true, publish: false, actOnRuns: true, viewRuns: true } },
  { id: 'viewer', name: 'Viewer', permissions: { ...all(false), viewRuns: true }, builtIn: true },
];

/** A member's permissions, for the editor's and run inspector's `permissions` prop; none for someone unknown. */
export function permissionsFor(memberId: string, roles: Role[], members: Member[]): Permissions {
  const m = members.find((x) => x.id === memberId);
  const r = m && roles.find((x) => x.id === m.roleId);
  return r ? { ...r.permissions } : all(false);
}

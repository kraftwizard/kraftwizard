/**
 * Roles and permissions: a role per row with the four permissions
 * of the editor's model, and each member's role. The host stores
 * them and passes `permissionsFor()` to the editor.
 */
import type { Permissions } from '../builder/types';
import { OpsIcon as Icon } from './icons';
import { OpsShell, useT, type OpsProps } from './shell';
import type { Member, Role } from './roles';

/** The props of {@link RoleManager}. */
export interface RoleManagerProps extends OpsProps {
  roles: Role[];
  members: Member[];
  onChange: (next: { roles: Role[]; members: Member[] }) => void;
  readOnly?: boolean;
}

const PERMS: Array<keyof Permissions> = ['edit', 'test', 'publish', 'actOnRuns', 'viewRuns'];

/** Edits roles and who has which. */
export function RoleManager(p: RoleManagerProps) {
  const t = useT(p);
  const change = (roles: Role[], members = p.members) => p.onChange({ roles, members });
  const setRole = (id: string, patch: Partial<Role>) => change(p.roles.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const owners = (roles: Role[], members: Member[]) => members.filter((m) => roles.find((r) => r.id === m.roleId)?.permissions.publish).length;
  return (
    <OpsShell p={p} t={t} label={t('ro.title', null, 'Roles and permissions')}>
      <div className="kwops-head">
        <b>{t('ro.title', null, 'Roles and permissions')}</b>
      </div>
      <table className="kwops-table">
        <thead>
          <tr>
            <th scope="col">{t('ro.role', null, 'Role')}</th>
            {PERMS.map((k) => (
              <th key={k} scope="col">
                {t(`ro.perm.${k}`, null, k)}
              </th>
            ))}
            <th scope="col">
              <span className="kw-sr-only">{t('ro.actions', null, 'Actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {p.roles.map((r) => {
            const used = p.members.some((m) => m.roleId === r.id);
            return (
              <tr key={r.id}>
                <th scope="row">
                  <input className="kw-input" aria-label={t('ro.name', null, 'Role name')} value={r.name} readOnly={p.readOnly || r.builtIn} onChange={(e) => setRole(r.id, { name: e.target.value })} />
                </th>
                {PERMS.map((k) => (
                  <td key={k}>
                    <input
                      type="checkbox"
                      aria-label={`${r.name}: ${t(`ro.perm.${k}`, null, k)}`}
                      checked={r.permissions[k]}
                      disabled={p.readOnly || r.builtIn}
                      onChange={(e) => setRole(r.id, { permissions: { ...r.permissions, [k]: e.target.checked } })}
                    />
                  </td>
                ))}
                <td>
                  {!p.readOnly && !r.builtIn ? (
                    <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" disabled={used} title={used ? t('ro.inUse', null, 'Someone has this role') : undefined} aria-label={t('ro.delete', { name: r.name }, 'Delete {name}')} onClick={() => change(p.roles.filter((x) => x.id !== r.id))}>
                      <Icon name="trash" className="kw-i-sm" />
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!p.readOnly ? (
        <button type="button" className="kw-btn kw-btn-sm" onClick={() => change([...p.roles, { id: `role_${Date.now().toString(36)}`, name: t('ro.new', null, 'New role'), permissions: { edit: false, test: false, publish: false, actOnRuns: false, viewRuns: false } }])}>
          <Icon name="plus" className="kw-i-sm" />
          {t('ro.add', null, 'Add a role')}
        </button>
      ) : null}
      <table className="kwops-table">
        <thead>
          <tr>
            <th scope="col">{t('ro.member', null, 'Member')}</th>
            <th scope="col">{t('ro.role', null, 'Role')}</th>
          </tr>
        </thead>
        <tbody>
          {p.members.map((m) => (
            <tr key={m.id}>
              <th scope="row">{m.name}</th>
              <td>
                <select
                  className="kw-input kw-select"
                  aria-label={t('ro.roleOf', { name: m.name }, 'Role of {name}')}
                  value={m.roleId}
                  disabled={p.readOnly}
                  onChange={(e) => {
                    const members = p.members.map((x) => (x.id === m.id ? { ...x, roleId: e.target.value } : x));
                    // Someone must still be able to publish and manage the workspace.
                    if (!owners(p.roles, members)) return;
                    change(p.roles, members);
                  }}
                >
                  {p.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </OpsShell>
  );
}

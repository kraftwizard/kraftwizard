---
'@kraftwizard/workflow-core': minor
---

Row-level security: a scan across tenants (`kraftwizard.scope = 'all'`) now also needs a role in a system role. Before, any role could say `scope = 'all'` and read or write every tenant's runtime rows.

- `migrate(pool, { rowLevelSecurity: true, systemRole })` names the role. The policies ask the schema's new `kw_is_system()`, which checks that the connection's role is a member. Later migrations without `systemRole` keep it, and a first migration without it takes the role running the migration. A role that doesn't exist is refused.
- A scan by a role outside it fails with an error that says so, rather than finding nothing.
- `migrate`'s options are exported as `MigrateOptions`.
- Claims and flow counters (`claimOnce`, `releaseClaim`, `bump`) no longer go through the cross-tenant scope: they have no tenant column, so any role may use them.

**Migrating:** this applies only with `rowLevelSecurity: true`.
- **Run `migrate()` before starting the new version.** Until it has run, a scan across tenants fails, because `kw_is_system()` isn't there yet.
- **If the runtime connects as the role that runs `migrate()`,** nothing else changes: that role becomes the system role.
- **If the runtime connects as another role,** create a system role, grant it to the runtime's role, and pass it as `systemRole`:

  ```sql
  CREATE ROLE kw_wf_system NOLOGIN;
  GRANT kw_wf_system TO runtime_role;
  ```

  Until you do, the scheduler, the sweeper, dequeuing, pruning, gauges and resuming by token fail with the new error. Keep your app's own roles out of the system role.

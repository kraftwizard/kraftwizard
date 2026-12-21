# Contributing to KraftWizard

Thanks for wanting to help. This document covers the setup, the conventions
that matter, and the checks CI runs.

## Setup

```bash
git clone https://github.com/kraftwizard/kraftwizard.git
cd kraftwizard
npm install
npm run build
```

Node 22+ (CI runs 22 and 24). npm workspaces — do not add pnpm or yarn lockfiles.

```bash
npm run dev -w @kraftwizard/forms-demo   # http://localhost:3000
```

The demo consumes the packages from **source** via tsconfig paths, so a change
to `packages/core/src` shows up on the next hot reload with no rebuild.

## Before you open a PR

```bash
npm run typecheck   # must be 0 errors in every package
npm run lint
npm test
npm run build
npm run pack:check  # every exports path must resolve inside the tarball
npm run api:report  # the exports match each package's api-report.md
```

Each package's `api-report.md` lists everything it exports. When you add,
remove or rename an export on purpose, run `npm run api:report -- --update`
after building and commit the report with the change, so the reviewer sees
the public API move.

`pack:check` is the one people forget. It catches the class of bug that only
appears after publishing: a tarball missing `dist/`, an `exports` key pointing
at a file that does not ship, a `file:` dependency that would install nowhere.

`npm run smoke` installs the packed packages into scratch Vite and Next.js
apps from lockfiles committed in `scripts/smoke/locks/`, without install
scripts. When you change a package's dependencies — or to take a fix in Next,
Vite or React — refresh them and commit the result:

```bash
SMOKE_UPDATE_LOCKS=1 npm run smoke
SMOKE_UPDATE_LOCKS=1 SMOKE_REACT=19 npm run smoke
```

## Adding a field type

There is **one** place to register a type. If you find yourself writing a
`switch (field.type)` in a second file, stop — that is the drift this
architecture exists to prevent.

```ts
registerFieldType({
  type: 'rating',
  component: RatingField,
  label: 'Rating',
  category: 'field',
  icon: 'star',
  defaultValue: 0,
  defaultProps: { max: 5 },
  isInput: true,
  formatValue: (v) => `${v} / 5`,
  a11yFixture: { label: 'Rating' },
});
```

The palette, the property editors, default values, the PDF exporter and both
test suites all read from the descriptor. `a11yFixture` is the props the
automated accessibility test renders your component with — it is required, and
a type without one fails the descriptor-completeness test.

Add the props shape to `FieldPropsMap` in
`packages/core/src/types/schema.ts` so `field.props` narrows for that type.

### Component conventions

- Read options from **`field.props`**, never as top-level props. The renderer
  passes `{ field, value, onChange, onBlur, error, disabled, readOnly }` and
  nothing else. A third of the library once shipped rendering no label because
  it expected `label` as a prop.
- Use `FieldWrapper` for the label / error / helper chrome, and spread the
  `a11y` bundle it hands you onto the control.
- The HTML `name` attribute is `getFieldKey(field)`, not `field.id` — browser
  autofill keys off it.
- No `dangerouslySetInnerHTML` without routing through `useSanitizer()`.

## Tests

vitest everywhere. `@testing-library/react` + jsdom + `vitest-axe` for
components.

- `packages/core` — engines and store. Pure logic, `node` environment. Add a
  `// @vitest-environment jsdom` docblock if a specific file needs a DOM.
- `packages/components` — table-driven over the registry, so new types are
  covered automatically.
- `packages/builder` — test the store reducers directly. Do **not** simulate
  pointer drags in jsdom; dnd-kit's coordinate model makes that hopelessly
  brittle. Use the `KeyboardSensor` path, which is deterministic and doubles as
  a keyboard-accessibility test.
- Wait for a condition (`findBy…`, `waitFor`), never for a length of time, and
  give a message that disappears on a timer a fake clock (`vi.useFakeTimers`).
  The builder's jsdom tests get 30 s each and 15 s per wait, because mounting
  the designer is real work that a loaded machine slows many times over; a
  test heavier than that says so with its own timeout.

Coverage is enforced on `@kraftwizard/forms-core` only (70% lines / 60% branches).
Components and builder are report-only — a coverage number on presentational
code buys assertion-free tests written to satisfy the gate.

## Comments

Comment the *why*, not the *what*. `// increment i` is noise; `// jsep parses
&& as BinaryExpression, not LogicalExpression, so short-circuiting has to be
handled here` is the reason the next person does not "simplify" it back into a
bug. Most of the comments in this codebase record a decision or a trap.

## Commits and PRs

Conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`,
`chore:`). One logical change per PR — a 33-file commit spanning PDF export,
nested containers, row layout and packaging cannot be reviewed or reverted
independently.

Run `npx changeset` for anything user-visible; the release workflow reads them
to version and publish.

The forms packages (`forms-core`, `forms-components`, `forms-builder`,
`forms-themes`, `expressions`, `sanitize-dompurify`) release as one fixed
version. Packages named in `release-hold.json` are built and checked like the
rest but never packed or published: today that's `workflow-core` and
`workflow-builder`, so the forms packages release first. Remove a name there
to release it.

## Licence keys (maintainers only)

Both builders verify keys offline against the public keys in the `PUBLIC_KEYS`
ring in `shared/license/verify.ts`. The ring holds production keys only. Their
private halves live in the licence signer's key service (OpenBao transit, key
`kraftwizard-licence`), can't be exported, and never belong in this repository:
anyone holding one can mint licences. Customer keys are issued by the signer,
from the licence portal or the staff console.

For local testing only, make a throwaway pair and sign with it:

```bash
node scripts/sign-license.mjs keygen
node scripts/sign-license.mjs sign --key private.pem \
  --customer "Acme Ltd" --tier business --domains acme.com,acme.io
```

A throwaway key never goes in the ring; pass it to `verifyLicense` with the
`publicKeys` option, as the tests do.

Each key records the id of the key that signed it. To rotate, add the new
public key, sign with it from then on, and keep the previous one in the ring so
keys it signed stay valid; removing a key revokes everything it signed. To
revoke one licence (a refund, a chargeback, a leak), add the line
`node scripts/sign-license.mjs revoke <key>` prints to `REVOKED_KEYS`; it takes
effect in the next release.

`npm run pack:check` refuses to pass while the placeholder or a known
development key is in the ring, or a key's id does not match it, so none of
these can reach npm by accident.

## Reporting a security issue

Do not open a public issue. Email **security@kraftwizard.com** with what you
found, the version, and how to reproduce it. We confirm within 24 hours and
tell you within 72 hours whether we can reproduce it and what happens next.
Each package's `SECURITY.md` has the whole policy.

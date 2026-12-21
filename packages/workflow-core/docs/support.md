# What the workflow packages support

The versions each package is built and tested for. A version outside
these may work, but nothing tests it, and a bug that shows only there is
fixed when it's cheap to.

## Node

| | Supported | Tested in CI |
|---|---|---|
| `@kraftwizard/workflow-core` | Node 22 and later (`engines: >=22`) | the Node 22 image in the pipeline, at 22.13 or later |
| `./sandbox` (Run code) | **Node 22.13 or later, or 23.5 or later** | The sandbox runs each job under Node's stable permission model (`--permission`, `--allow-fs-read`), which those versions brought. On an older Node, `createCodeSandbox()` throws rather than run without it. |
| `@kraftwizard/workflow-builder`'s build tools | Node 22 and later | the same image |

A Node major version is supported from its first LTS release, and until a
year after it leaves maintenance. Dropping one is a minor release in 0.x,
and a major from 1.0, listed in the changelog.

The runtime is server code. `./runtime` also runs in a browser for the
editor's dry runs (no Node built-ins), and `./steps`, `./mcp`, `./partners`,
`./ops` and `./sandbox` need Node.

## Postgres

PostgreSQL 14 and later, for the `./postgres` adapters. The pipeline runs the
suites on PostgreSQL 16, and the local test cluster uses it too. They need
`jsonb`, GIN indexes, `FOR UPDATE SKIP LOCKED`, `CREATE INDEX CONCURRENTLY`
and advisory locks, all in 14. Through PgBouncer, use transaction pooling for
the adapters and run `migrate()` on a direct connection: it takes a
session-level advisory lock.

## TypeScript

Subpath entries (`@kraftwizard/workflow-core/runtime`, `/postgres` and the rest, `@kraftwizard/workflow-builder/element`, its `styles.css`) need `moduleResolution` `bundler`, `node16` or `nodenext`: the old `node` (`node10`) resolution reads no `exports` and can't find them, and isn't supported. Each release's types are checked under all three, as ES modules and CommonJS, and with `skipLibCheck: false`.

## React

`@kraftwizard/workflow-builder` has `react` and `react-dom` 18 and 19 as peer
dependencies. Every release is smoke-tested on both: a Vite app, a Next.js App
Router app, and the custom element in Vue and Angular apps, all from the
packed tarballs.

## Browsers

The editor targets the browsers its hosts support: the last two versions of
Chrome, Edge, Firefox and Safari, and Safari on iOS and Chrome on Android of
the same age. The real-browser tests run every release in Chromium, Firefox
and WebKit at desktop size, and in a Pixel 7 and an iPhone 14 viewport, where
the editor takes its phone layout; axe checks its panels, dialogs and errors
in both themes.

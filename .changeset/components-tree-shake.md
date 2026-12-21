---
'@kraftwizard/forms-components': patch
---

Importing one export no longer brings the whole package.

The package is one module whose top level held calls a bundler cannot prove
pure — `forwardRef(...)` for every component, the descriptor table built with
`.map`, `Object.freeze(...)`, a property table full of spreads — each
referencing the components. A bundler keeps such a call and everything it
references, so `sideEffects` could not help: importing the three-line `cn`
helper, or a single `TextField`, kept all 64 components (about 114 KB gzipped
with esbuild).

Every top-level call is now marked `/* @__PURE__ */`. With Rollup (Vite) or
esbuild, `import { cn }` keeps about 100–200 bytes of this package and
`import { TextField }` about 4 KB; `registerAllComponents()` still registers
every component.

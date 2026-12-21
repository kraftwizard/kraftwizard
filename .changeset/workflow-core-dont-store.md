---
'@kraftwizard/workflow-core': patch
---

Adds `dontStore` to `createRuntime()`: paths such as `form.phone` or `vars.contact` whose values are replaced with a `sha256:` hash when a run finishes, in the input, step outputs (blobs included), iterations, output and variables. The run lists them in `hashedPaths` and can't be retried or replayed. Storage adapters may implement `deleteBlob`; the memory and Postgres adapters do.

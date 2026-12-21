---
'@kraftwizard/forms-builder': patch
---

Stop shipping the builder's source in its source maps.

The published tarball carried eight source maps with `sourcesContent`: the
complete, commented TypeScript of the commercial designer — properties panel,
code generator and the licence check itself — in 850 kB of its 1,459 kB. Anyone
installing the evaluation package received the product's source.

The builder now publishes without source maps (667 kB unpacked). The MIT
packages keep theirs. `pack:check` refuses a non-MIT package whose tarball
contains a source map.

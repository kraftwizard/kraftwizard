---
'@kraftwizard/forms-core': minor
---

Schema patterns that could take seconds or minutes on hostile input are refused, as the guard already refused `(a+)+`. That covers alternatives under any repeat, bounded too (`(a|aa){1,500}`), and repeats of overlapping characters side by side (`\d*\d*x`, `\w+\s*\w*`), reported as the new `'overlapping-repeats'` problem. Rewrite them with a character class (`[\d\s-]` for `(\d|\s|-)`) or a required character between the repeats. `validateSchema` reports them, and a refused pattern checks nothing, in the browser and on a server alike. `setPatternEngine()` runs the patterns the guard allows on a linear-time engine such as re2-wasm, which a server passes in; this package adds no dependency for it.

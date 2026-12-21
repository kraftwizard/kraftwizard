---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-builder': patch
---

Stop schema regexes from freezing the page.

A `pattern` rule and a `matches` condition compiled the schema's string and
tested it on the main thread on every keystroke. `^(a+)+$` — easy to paste
from the web — took about five seconds against 30 characters.

- A pattern that could backtrack exponentially (a repeat inside a repeated
  group, or alternatives repeated without bound) or that allows more than
  1,000 repetitions is not used: the rule checks nothing and the condition
  never matches. `validateSchema` reports it as an `unsafe-pattern` warning,
  and the designer flags it next to the pattern.
- Patterns are tested against at most 5,000 characters (`MAX_PATTERN_INPUT`);
  longer input does not match. Each pattern compiles once.
- The text field leaves such a pattern off its `pattern` attribute, which the
  browser tests on every change, and the generated Zod schema leaves it out.
- New in core: `compilePattern`, `testPattern`, `patternProblem`,
  `describePatternProblem`.

---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': minor
---

Breakpoints and saved test cases. A test run started with `breakpoints` pauses before those steps, holding its state, until `runtime.continueTest()` runs on or stops it; production runs never stop. A definition's new `tests` holds saved cases — input, outcomes, pins and what to expect: status, steps run or skipped, outputs — which `runtime.runTestCases()` runs and `checkTestCase()` checks; runs never read them, and `validate()` only warns about broken ones (`tests.invalid`). In the editor, a step's pause button sets a breakpoint, the run panel continues or stops a paused run (live runs through `onContinueTestRun`), and the new Tests panel saves the last test run as a case and runs them all; with `requireTestCases`, publishing needs every case to pass. Lazy panels now bring their own strings (146 of them), so the up-front load drops another 4 kB.

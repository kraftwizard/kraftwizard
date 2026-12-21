---
'@kraftwizard/workflow-core': minor
'@kraftwizard/workflow-builder': patch
---

A Repeat step (`logic.while`) runs its body again and again while, or until, conditions match, never past its cap (at most the runtime's `loopItems`): at the cap it fails with `limit.loopPasses`, or continues on Done with `capped: true`. Its conditions read the body's last outputs and `{{index}}`. Definitions that use it list `whileLoops` in `requires`. New limits make loop step counting configurable: with `countLoopIterations: false`, only a loop's first pass counts toward `stepsPerRun` and later passes count toward `loopStepsPerRun` (`limit.loopSteps`). The editor draws a Repeat's body as a frame and offers `{{index}}` inside it.

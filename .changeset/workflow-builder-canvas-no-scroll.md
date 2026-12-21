---
'@kraftwizard/workflow-builder': patch
---

A click on the canvas right after a step took focus no longer misses. Chromium scrolled React Flow's root to show the focused step, and React Flow scrolled it back a frame later; a click in between landed outside the canvas, so Move's "click where it should go" could be ignored. The canvas now clips instead of hiding its overflow, so it can't scroll. Only the stylesheet changes; nothing more loads up front.

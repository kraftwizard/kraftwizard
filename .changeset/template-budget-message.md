---
'@kraftwizard/expressions': patch
---

A template whose `maxRenderMs` runs out inside one of its expressions now says so — "The template took longer than 50 ms" — instead of naming the fraction of a millisecond that expression had left ("took longer than 0.23 ms"), which also slipped past hosts that recognise the template's message.

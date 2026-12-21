---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-builder': patch
---

Fixes from a QA audit of every field type's inspector tabs and runtime. A number setting with a range in the inspector puts what was typed into that range when you leave it, not while you type: a Progress Ring's Diameter (40 to 400) took 3, and its ring, wider than that, drew a negative radius. The Progress Ring itself never draws one, whatever a schema says. A table's header group runs down to the columns' own headers at most, and when groups take over every column's header, the columns' row, which would have no cells, is left out: an empty header row is not a row. A Time and a Date & Time show the same hour the same way, on the form language's clock unless the designer chose one: a Time showed 9:30 AM beside a Date & Time showing 09:30. The Translate tab offers only words: never a field's pattern, input mask, currency, country code, number locale, accepted file types, link, image address, size or slot name, which a translation would break.

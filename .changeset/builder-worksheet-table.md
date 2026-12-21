---
'@kraftwizard/forms-builder': minor
---

The inspector edits a worksheet's table. Each column takes who fills it (entry, read-only or calculated), a formula with what is wrong with it shown as you type, required, unit, decimals and a footer total. `fixedRows` is a grid of rows by column with preset cells, marking read-only and calculated columns, and `columnGroups` the headers above the columns, in one row or several. What is left at its default isn't written. The table editors moved out of the designer's entry and load when a table is selected, with their English strings; `col.*`, `rows.*` and `groups.*` stay `messages` keys.

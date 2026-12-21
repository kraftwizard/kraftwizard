---
'@kraftwizard/forms-components': patch
---

A container laid out as a row gives each child its `columnSpan` share of the width, lets equal children wrap onto a new line when narrow (cells were `flex: 1` and never wrapped), leaves no hole for a child a condition hides, and no longer pushes a field out of line with its own bottom margin.

---
'@kraftwizard/forms-components': patch
---

Lay out a column group by the columns it has.

The grid used `props.columns` (default 2) while the designer adds and removes
column children without changing it, so a third column wrapped onto a row of
its own; a column's width (`span`) was offered from 1 to 12 but only 1 to 6
meant anything; a column hidden by a rule left a gap; and nothing stacked on a
phone (the responsive classes in the stylesheet were never applied).

The group now has one track per visible column (every column in the designer),
each as wide as its `span` against the others', and the columns stack when the
group is narrower than 480px — measured on the group itself, so a narrow
sidebar stacks too. A group of cells keeps `columns` cells to a row, any number
of them. The unused responsive classes are gone.

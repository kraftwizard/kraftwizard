---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Stop wizards and tabs offering steps and tabs that conditions hide.

A step's or tab's own renderer returned nothing when its conditions hid it,
but the wizard and the tab strip listed their children by type alone. For a
personal account the indicator still showed "2 Business", and Next landed on
a blank page; a hidden tab stayed in the strip and opened onto an empty
panel. A label set by a `setProps` rule was ignored as well.

The wizard now lists, numbers and moves between only the steps that are
shown — Next, Previous, the indicator and the arrow keys alike — and a step
the user is on that becomes hidden gives way to the next one shown. Tabs list
only shown tabs, and fall back to the first shown tab when the active or
default one is hidden. Both use the label a rule sets. The designer still
shows every step and tab.

New in `@kraftwizard/forms-core`: `useChildConditions(children)` evaluates each child's
conditions as the renderer would, for containers that list their children.

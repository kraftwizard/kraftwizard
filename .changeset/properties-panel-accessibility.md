---
'@kraftwizard/forms-builder': patch
'@kraftwizard/forms-components': patch
---

Name every control in the properties panel, and make the Tabs and Wizard
editors edit the real tabs and steps.

- **Every control has an accessible name.** 76 labels weren't linked to their
  inputs, so screen readers announced "edit text" with no name, and clicking
  a label did nothing. The following are fixed:
  - Label/input pairs are now linked, with ids unique to each panel.
  - Clicking a checkbox's text now toggles it.
  - The column, row, tab and step lists are named groups.
  - Controls inside the rule, condition and action editors have names.
  - Every icon-only remove button says what it removes.

  A test renders every field type across all four tabs and fails on any
  control without a name.
- **The Tabs and Wizard editors change the actual tabs and steps.** They wrote
  `props.tabs` / `props.steps`, which nothing reads, so adding "Tab 2" there
  did nothing. Renaming, adding and removing now act on the child fields.
- **`defaultTab` works.** The editor stored an index, but `TabsField` compared
  it against tab ids, so the first tab always opened. A numeric `defaultTab` is
  now read as a position. The editor is a picker of the actual tabs.
- The rule list shows readable names ("Min length", not "MinLength"). They
  come from the same list as the "Add validation rule" menu.

---
'@kraftwizard/forms-builder': patch
---

Store invariants: deleting a container lets go of a selected field inside it; a Tabs, Wizard or Columns keeps its last tab, step or column whichever way a delete comes (canvas and tree could empty it); a duplicate is selected as inserted, so the next palette click goes after it rather than into it; and `insertField` gives every field in the subtree an id, not only its root.

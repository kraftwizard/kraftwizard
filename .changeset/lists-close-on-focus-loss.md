---
'@kraftwizard/forms-components': patch
---

Close the Autocomplete and Multi Select lists when focus leaves the field.

Only a mouse press outside closed them: a keyboard user who tabbed on left the
list open, `aria-expanded` still true, and the list (above everything) over the
field they had tabbed into. Leaving the field now closes it. The Multi Select
also shows its focus ring whenever it has focus, not only while its list is
open.

---
'@kraftwizard/forms-core': patch
---

Editing one repeater row keeps the server's errors on the other rows. A row's edit sets the whole list as the repeater's new value, and every outside error inside the repeater (`lines.1.sku`, set with `setErrors`) was dropped with it; now only the errors on item fields whose value changed, or whose row is gone, are.

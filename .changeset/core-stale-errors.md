---
'@kraftwizard/forms-core': patch
---

Errors that no longer hold stop saying "needs attention". A store rebuilt for a changed schema (`from`) carried every error the old one had found, so an error whose rule the new schema dropped stayed; it now keeps the errors set from outside, checks its touched fields again under the new schema, and drops the rest. The form's "fields need attention" counts only errors on fields on screen, through the store's new `visibleErrorCount()`: an error on a hidden field, or on a key no field holds, had nothing to show.

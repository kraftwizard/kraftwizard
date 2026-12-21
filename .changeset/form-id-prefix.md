---
'@kraftwizard/forms-core': minor
---

Each field's DOM id now carries a prefix unique to its form (`kwf-r1-email`), so two forms whose fields share ids — the examples' `f1` — or one form shown twice repeat none, and labels name their own inputs. `idPrefix` chooses the prefix; `idPrefix=""` keeps the field ids as they are. `focusField` and `scrollToField` find their target by the field's `id` or `name`, as other actions do.

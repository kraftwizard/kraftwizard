---
'@kraftwizard/forms-builder': patch
---

A key the designer acts on stays in the designer. Escape that deselected a field, Delete, Cmd/Ctrl+Z and the other shortcuts went on to the host page as well, so a host dialog the designer sat in closed under it; Escape in the designer's own dialogs, Code panel and Preview did the same. They now stop at the designer, and a key it leaves alone, such as Escape with nothing selected, still reaches the page. During a keyboard drag its keys are kept from the host's React handlers while the drag still hears them.

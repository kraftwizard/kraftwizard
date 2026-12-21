---
'@kraftwizard/forms-builder': patch
---

The chip that follows the pointer while a palette item is dragged takes the designer's theme, direction and language. It rendered beside the designer's element, outside its `data-kwfb-theme`, so a light designer dragged a dark chip; it now renders in the designer's overlay layer.

---
'@kraftwizard/forms-components': patch
---

Display fields take odd props in their stride: a placeholder's `lines`, `rows` and `cols` are whole numbers within reason (-1 or 2.5 threw, 1e7 hung the page), its aliases (`placeholderGraph`, `placeholderGrid`, `placeholderParagraph`) draw their own shapes, and a link's or menu's `icon` given as an object from JSON is left out instead of throwing.

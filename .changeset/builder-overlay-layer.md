---
'@kraftwizard/forms-builder': minor
---

The designer's dialogs, Code panel, Preview and drag overlay open above the host page. They were `position: fixed` inside the designer, so a host header with a higher z-index covered them and a host ancestor with a `transform` or `filter` pinned them to itself; they now open in a `.kwf-builder-layer` at the end of `<body>` that takes the designer's theme, direction and language, and keeps taking the pointer while a host dialog turns it off for `<body>`. New `zIndex` prop for that layer, `100000` by default. The designer is `isolation: isolate`, so its own drawers and menus stack inside it. `--kwfb-*` tokens set on the designer's element don't reach the layer: set them on `:root`, or on `.kwf-builder, .kwf-builder-layer`.

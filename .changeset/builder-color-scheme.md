---
'@kraftwizard/forms-builder': minor
---

New `colorScheme` prop: light or dark for the forms on the canvas and in Preview, as on `<KraftForm>`. They took none, so in a host with its own scheme they followed the device. Left unset they still do; the designer's own chrome stays `theme`. `Canvas` and `PreviewPanel` take it too, for panels laid out by hand.

---
'@kraftwizard/forms-builder': minor
---

Generate the properties panel from the field types.

- **The Main tab is built from each type's `properties` and `supports`.**
  It replaces a 1,200-line switch and hand-kept type lists, which had
  drifted:
  - 36 settings wrote keys no component read.
  - Tooltip and Size did nothing.
  - Alias-typed fields (`radioGroup`, `datePicker`) got no settings.
  - Tooltip, Breadcrumb, Menu, Modal and Embedded Form could not be
    configured at all.
- **Saved forms are migrated on load.** The old keys (`imgWidth`,
  `openInNewTab`, `actionType`, `decimals`, `timeFormat`, …) are renamed to
  the keys the components read, so those settings take effect.
- **The Theme editor adds "Filled buttons", "Text on filled" and "Rating
  stars".** Unset, filled surfaces follow Primary.
- **Style-tab margins moved to the renderer,** so published forms match the
  canvas.

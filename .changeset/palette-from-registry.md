---
'@kraftwizard/forms-builder': patch
'@kraftwizard/forms-core': patch
---

Show registered custom field types in the designer's palette.

The palette listed the components package's own `builtInDescriptors`, so a type
registered with `registerFieldType` — the documented way to extend the designer
— never appeared in it. It now lists what the field type registry holds,
including types registered after the designer opened, with types of a category
it does not know under "Other". `<FormBuilder paletteFilter>` (and `<Palette
filter>`) choose which registered types to offer.

`FieldTypeRegistry` gains `subscribe(listener)` and `getVersion()`, which move
on every registration and removal.

---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': minor
'@kraftwizard/forms-builder': minor
---

Make the designer place fields where the user means.

**Structural rules on descriptors.** Four new optional `FieldTypeDescriptor`
flags let a type state its structure, and the designer enforces them:

- `allowedChildTypes`: Tabs accepts only Tabs, a Wizard only Wizard Steps. A
  field dropped straight onto either goes into its last tab or step, and one
  is created if there are none. These fields used to be saved and never shown.
- `allowedParentTypes`: a Tab, Wizard Step, Column, Cell or Header Cell placed
  anywhere else joins the nearest valid ancestor, or a new one wraps it. It
  used to become an orphan that rendered as nothing.
- `starterChildren`: Tabs arrives with its first tab, a Wizard with its first
  step, and Columns with its columns (each column is its own drop target).
- `ownsChildValues`: a container whose children are a template, not form
  fields. The Repeater sets it.

Custom container types can declare the same flags.

**Drops land before *or* after.** Releasing on a field's lower half inserts
after it, and the drop line shows which side. Every drop used to insert before
its target.

**Click-to-add no longer nests.** A palette click goes inside a container only
when the user selected that container. Adding a container used to select it,
so each following click went one level deeper.

**Responsive designer.** The builder measures its own width rather than the
viewport, so it adapts inside any host layout:

- *Wide* (≥ 1180px): both panels are docked.
- *Compact* (900–1179px): the palette becomes a drawer, and the inspector
  narrows to 300px.
- *Narrow* (< 900px): both panels are drawers, and secondary toolbar actions
  move into a "More" menu.

Adding a field closes the palette drawer. Tapping a field opens the inspector.

**Also in the builder:**

- A `sanitize` prop on `FormBuilder`: with it, HTML fields render as HTML on
  the canvas and in Preview.
- Accessible dialogs replace `window.confirm` for Clear and for loading a
  template (focus trap, Escape, focus restored).
- Drawer toggles report `aria-expanded`, and the device switcher reports
  `aria-pressed`.
- The language picker now sets `settings.locale`.
- Default values get an editor matched to the field type: a checkbox for
  booleans, a number input for numbers, option pickers for choices. Stored
  string defaults are repaired on load.
- Select and its aliases have a Placeholder editor, and options can be
  reordered.
- The inert CSS "Width" number/unit control is removed. Column span is how
  width works.
- Hover actions show only on the innermost field under the pointer.
- The form title lines up with field labels, the canvas no longer shifts when
  it starts scrolling, and chromeless containers get a dashed outline.
- Every card shows its type, and the tree view names unnamed containers by
  type rather than generated id.

---
'@kraftwizard/forms-builder': patch
---

Make the design canvas and structure tree work by keyboard and screen reader.

Selecting a field was click-only: the whole card was the drag activator, so
Enter on it started a drag and never selected. The rendered field's real inputs
sat in the tab order — the stylesheet said the canvas made them `inert`, but
nothing did. The tree had no tab stop until something was selected and no
arrow keys. Reordering was drag-only, keyboard drops always landed before their
target (so moving a field down one place left it where it was), drag
announcements read raw ids, and deleting a field dropped focus on the page.

- Each canvas card is one tab stop, named for its field. Enter or Space selects
  it, Delete removes it. The rendered field inside is `inert`.
- Keyboard dragging starts from a drag handle; a pointer still drags from
  anywhere on the card. A keyboard drop lands after a target below where the
  field started and before one above.
- Move up and Move down buttons, and `Alt + ↑` / `Alt + ↓` for the selected
  field, move it one place without dragging. The store gains
  `nudgeField(fieldId, 'up' | 'down')`.
- A selected card's controls join the tab order after it, so a long form is
  not five stops per field.
- Drag announcements name fields: "Picked up Email", "Email will go after
  Phone", "Email was dropped after Phone".
- Deleting, duplicating, pasting or moving a field keeps focus on the field
  acted on, or its neighbour — not the page.
- The structure tree follows the ARIA tree pattern: one tab stop, arrow keys,
  Home and End, Right and Left to open, enter, close and leave rows, Enter to
  select, F2 to rename and Delete to remove the focused row.

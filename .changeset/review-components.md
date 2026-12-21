---
'@kraftwizard/forms-components': minor
---

Component fixes, and every input on one contract.

**Behaviour changes (check stored data):**

- **Date & Time stores local wall-clock time,** `YYYY-MM-DDTHH:mm`, not a
  UTC instant. Values written by earlier versions are still read.
- **Phone stores E.164,** `+919876543210`, including the calling code.
  Formatting is per country and numbers are no longer cut to 10 digits.
  Legacy values are read.
- **URL stores the full address.** A missing scheme is added when the field
  is left.
- **Option values keep their type** in Select, Radio, Checkbox Group,
  Multi-select and Autocomplete. `{ value: 1 }` submits `1`, not `"1"`.
- **Rating defaults to `null`,** so a required rating fails until rated.
- **Number Format clears to `null`.**
- **Progress and Progress Circle are no longer inputs.** They show
  `props.value` and no longer add `0` to submitted data.

**Critical fixes:**

- **Picked dates are the dates clicked in every time zone.** In India the
  date picker used to save the day before, and in the Americas it showed
  the day before.
- **Date & Time keeps its date when only the time changes.**
- **Link, Breadcrumb, Image, Button (link mode) and Embedded Form check
  their URLs**, so `javascript:` never renders.
- **Rich Text sanitises stored and pasted HTML** with the app's sanitizer,
  or a built-in allow-list when none is configured.
- **Rich Text no longer traps the Tab key.**
- **Number Format parses in the field's locale** (`1.234,56` in German).
- **Percentages edit and store correctly.** Editing a percentage no longer
  multiplies it by 100.
- **Read-only is enforced** for Checkbox, Switch, Radio, Checkbox Group,
  Select, Multi-select, Slider, Range, Matrix, Table, Repeater, Signature
  and the clear buttons.

**Consistency:**

- **Every input shares `FieldWrapper`:** label, tooltip, size, error linked
  to the control, help text, and both CSS class sources.
- **The date, time, date-time and date-range pickers share an accessible
  calendar:** a grid with keyboard navigation, days named by full date, and
  min/max limits.
- **Multi-select, Autocomplete and Tags are ARIA comboboxes with listboxes.**
- **Range is a two-thumb slider,** usable by keyboard and touch.
- **File upload is keyboard-operable** and explains rejected files.
- **Table labels every cell,** opens with `minRows` rows, and keeps numbers
  numeric.

**Settings that now work:**

- Date `minDate`, `maxDate`, `disablePast`, `disableFuture` and
  `dateFormat`.
- Textarea `showCounter`, Slider `showMarks`, Rating `icon` and File
  `showPreview`.
- Panel `defaultOpen`, the Button link action, and Autocomplete
  `allowCustomValue`.

**Hidden errors are revealed:**

- A panel opens after a failed submit when a field inside it has an error.
- Tabs switch to the tab holding the error and mark it.
- The wizard goes to the step holding the error.
- A modal opens.

**Every type declares its designer `properties`.** A test checks each has a
visible effect, and that every option a component reads is editable.

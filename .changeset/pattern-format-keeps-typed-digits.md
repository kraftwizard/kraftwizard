---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-components': patch
---

Make the pattern input keep what was typed, not what the mask printed.

The field recovered its value by keeping every letter and digit of the
formatted text, so a mask's own literal digits were read back as typed ones:
5551234567 typed into `+1 (###) ###-####` displayed `+1 (111) 111-1115` and
submitted `1111111115`. Masks with prefixes (`+91 #####`, `ID-####`) submitted
garbage the same way. Positions also took letters in a phone mask, a
half-typed value passed `required`, and the caret jumped to the end on every
edit.

An edit is now read as a change to the text the field showed: characters
removed take the value characters they displayed with them, and characters
added fill positions from where they were added. A pasted `+1 (555) 123-4567`,
`+15551234567` or `15551234567` all read as 5551234567. Backspace on a
separator deletes the digit before it, and the caret stays where the user was
typing.

Positions take digits, with the numeric keyboard on phones; the new
`accept: 'alphanumeric'` setting (in the designer, "Positions accept") allows
letters for codes such as postcodes. A partly filled value fails validation,
and a letter or digit given as the mask character is replaced by `_`, since it
would be read back as input. The field shows its value on the server too,
where it used to render empty until an effect ran.

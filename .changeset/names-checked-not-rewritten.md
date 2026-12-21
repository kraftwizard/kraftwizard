---
'@kraftwizard/forms-builder': patch
---

Keep a field's name exactly as typed.

The Name box saved every keystroke through slugify-and-suffix and showed the
result back: typing `emailConfirm` beside an `email` passed through `email`,
became `email2` and ended as `email2Confirm`; `user_id` became `userId`, and
`address.city` became `addresscity`. Clearing the box saved an empty name, and
layout fields took names too, so a Panel labelled "Email" took `email` from the
input added after it.

- The Name box edits a draft, saved on Enter or on leaving it; Escape puts the
  saved name back. A name the field cannot take — empty, with characters other
  than letters, digits, `_` and `-`, reserved, or another field's — is refused
  with the reason, and the saved name stays. The tree's rename (F2) follows the
  same rules.
- The store's `renameField` sets the name exactly as given and returns why it
  refused one, or `null`.
- New layout and display fields get no name; fields that hold a value — and an
  embedded form, which holds its fields' record — still do, and the embedded
  form's Name can now be edited.

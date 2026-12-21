---
'@kraftwizard/forms-core': patch
---

A keystroke re-renders the fields it affects, not the whole form.

Every field subscribed to the whole values object for its conditions, and was
handed a new field object and new `onChange` / `onBlur` callbacks on each
render: typing one character in a 50-field form re-rendered all 50
components, re-running conditions, expressions and heavy widgets (rich text,
signatures, calendars, maps) on every key press.

Each field now works out its state — visible, disabled, the props its rules
set — from the store on every change, but re-renders only when that outcome,
its own value, its error or its touched state changes. The field object and
callbacks it passes are stable between renders, and a parent re-rendering no
longer re-renders its children. Typing in one field of 300 re-renders that
field alone.

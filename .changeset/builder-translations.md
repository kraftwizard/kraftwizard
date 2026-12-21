---
'@kraftwizard/forms-builder': minor
---

The designer translates a form. The inspector's new Translate tab writes a field's `translations` in core's shape: its label, placeholder, help text, tooltip and other text settings, its option labels by value and its rules' messages by rule type or validator, in a language chosen from those registered and those the form has text in, or added by tag. What isn't translated yet is marked, with the text as written as its hint, and counted for the field and the whole form; with no field selected, the form's title and description go under `settings.translations`. Each edit is one undoable step, a cleared value removes its key, and a language with no text writes nothing. The tab loads the first time it opens. `updateField` now removes a key given as `undefined` rather than keeping it with no value.

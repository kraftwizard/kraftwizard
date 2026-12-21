---
'@kraftwizard/forms-core': minor
---

Fixes to how the core renders and validates fields.

**Behaviour changes:**

- **Types imply validation.** Email checks email format, URL checks the URL,
  and phone checks E.164. Number, slider and formatted number enforce
  `min`/`max`. Text, textarea and password enforce `minLength`, `maxLength`
  and `pattern`. Date types enforce their limits. These used to exist only as
  HTML attributes, which a `noValidate` form never checks. Declared rules
  still override. Descriptors can add their own with the new `impliedRules`.
- **Default messages follow the form's language.** The locale is the
  `locale` prop or `settings.locale`, and a French locale now ships. The
  store takes a `locale` option.
- **Conditions compare typed values sensibly.** `true` equals `'true'`, and
  `1` equals `'1'`, as the designer stores comparison values as text.
- **A `type="reset"` button resets the form's values,** not just the DOM.

**Fixes:**

- **URL safety.**
  - `safeUrl` normalises URLs the way browsers do before checking them.
    `java\tscript:` had slipped through as a "relative" URL.
  - New `safeImageSrc` helper for image sources.
- **Dates.** New helpers (`parseLocalDate`, `formatLocalDate`,
  `parseLocalDateTime`, `formatLocalDateTime`, `dateBounds`,
  `formatDatePattern`, …) keep calendar dates exact in every time zone.
- **Failed submits.**
  - Focus and scroll move to the first invalid field.
  - A polite live region announces how many fields need attention.
  - Containers reveal errors hidden inside them via
    `useRevealOnFailedSubmit`.
- **Popups keep the form's theme.** They portal into the form root
  (`usePortalContainer`) instead of `<body>`, so custom colours, dark mode
  and `dir` apply.
- **The designer canvas uses its own element ids.** Its fields no longer
  duplicate the preview's, which had pointed preview labels at canvas inputs.
- **Errors are linked through `aria-describedby`** as well as
  `aria-errormessage`.
- **Style-tab margins apply in published forms.** They only showed on the
  canvas.
- **Filled colour follows a custom primary.** A theme object with a custom
  primary also sets the filled colour, unless it sets one of its own.

**New API:**

- Hooks for components: `useEditable`, `useT`, `useLocale`,
  `useRemoteOptions` (fetches `optionsUrl`, which nothing implemented) and
  `useDescendantHasError`.
- Option helpers `sameOptionValue`, `keyForValue`, `valueForKey` and
  `normalizeOptions`.
- Descriptor fields `properties`, `supports` and `impliedRules`.

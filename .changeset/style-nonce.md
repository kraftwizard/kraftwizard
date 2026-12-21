---
'@kraftwizard/forms-core': minor
'@kraftwizard/forms-components': minor
'@kraftwizard/forms-builder': minor
---

A `nonce` prop on `<KraftForm>`, `<KraftFormProvider>` and `<FormBuilder>`, and `StyleNonceProvider` / `useStyleNonce` for hosts composing their own tree. The components hand it to Radix: a select list's `<style>` element and the scroll lock that selects, menus and dialogs add both carry it, so a strict Content-Security-Policy no longer needs a hash or `'unsafe-inline'` in `style-src-elem` for them.

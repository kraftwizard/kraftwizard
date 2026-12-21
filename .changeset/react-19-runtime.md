---
'@kraftwizard/forms-components': patch
'@kraftwizard/forms-builder': patch
---

Install and type-check cleanly on React 19.

- `qrcode.react` is now `^4.2.0`. Version 3 declared React 16–18 only, so
  every React 19 app installing the components got an "overriding peer
  dependency" warning, and an install with strict peers failed.
- The Radix ranges now start at the first releases that declare React 19
  (1.1.0 / 2.1.0; radio group and slider 1.2.0), so no install can resolve
  one that does not.
- Sources that failed to compile against React 19's types are fixed: the
  tabs container read its children's props untyped, the builder used the
  global `JSX` namespace and a `useRef()` without an initial value, and its
  dialog took a focus ref that excluded `null`.

---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-builder': patch
---

Themes: a token map may name the theme it adjusts (`{ base: 'dark', primary: '#7c3aed' }`), and the designer's theme editor uses that instead of spreading a theme name into `{0: 'd', 1: 'a', …}`. Token names must be custom-property names and values must not close the declaration or load a resource (`url(…)`): the provider drops such tokens from a schema's theme, the editor refuses them, and its "As CSS" export contains only its own tokens with values the browser accepts.

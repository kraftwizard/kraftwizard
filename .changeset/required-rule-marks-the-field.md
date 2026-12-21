---
'@kraftwizard/forms-builder': patch
---

Make the designer's Required rule mark the field as required.

Adding a `required` validation rule wrote only `field.validation`. The asterisk
beside a label comes from `props.required`, which is a different key read by a
different consumer, so the field blocked an empty submit while looking entirely
optional — the user discovered it was mandatory by being refused. Adding or
removing the rule now keeps the marker in step.

Also: the Actions tab's hint now points to `registerAction()` for adding your
own actions, and the last hardcoded blue in the properties panel uses a theme
token.

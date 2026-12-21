---
'@kraftwizard/forms-core': patch
'@kraftwizard/forms-builder': patch
---

`callApi` sends what the action needs and no more: the body is the field's own value plus only the fields its new `fields` param lists (it sent every value in the form, passwords included); methods are limited to GET, HEAD, POST, PUT and PATCH; and only the `Content-Type`, `Accept` and `Accept-Language` headers a schema sets are sent. An `allowedApiHosts` entry can now be a URL prefix (`https://api.example.com/forms/`) to keep a schema to the endpoints meant for it. The designer's callApi editor offers the same methods and a list of other fields to send.

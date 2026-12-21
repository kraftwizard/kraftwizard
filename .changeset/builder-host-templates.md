---
'@kraftwizard/forms-builder': minor
---

Hosts can offer their own templates. `<FormBuilder templates>` takes a list of `HostTemplate` (`{ id, name, description?, schema }`) or a function that fetches one the first time the Forms tab opens; they show above the built-in starters, under "Your templates", and a failed fetch says so with Try again. `builtInTemplates={false}` leaves only the host's. New types `HostTemplate` and `TemplatesSource`.

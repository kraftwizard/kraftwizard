---
'@kraftwizard/forms-builder': patch
---

Two designers on one page no longer collide. The inspector's, the JSON dialog's, the Code panel's, the template confirmation's and the theme editor's ids were fixed strings (`kwf-prop-name`, `kwf-json-text`, `kwf-code-title`), so the second designer's labels named the first one's inputs; each designer's are now its own. Two designers that autosave under one `storageKey` — the default, say — overwrote each other's drafts silently; the console now says so. The README shows how to offer each designer, or each tenant, its own field types through `paletteFilter`, as types are registered for the whole page.

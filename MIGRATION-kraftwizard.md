# From FormCraft to KraftWizard

The forms packages were renamed from FormCraft to KraftWizard before their
first release. Nothing was ever published under `@formcraft`, so there are no
deprecated aliases: change the names below and everything else stays the same.

## Packages

| Before | After |
|---|---|
| `@formcraft/core` | `@kraftwizard/forms-core` |
| `@formcraft/core/server` | `@kraftwizard/forms-core/server` |
| `@formcraft/core/schema.json` | `@kraftwizard/forms-core/schema.json` |
| `@formcraft/components` | `@kraftwizard/forms-components` |
| `@formcraft/components/styles.css` | `@kraftwizard/forms-components/styles.css` |
| `@formcraft/components/google-map` | `@kraftwizard/forms-components/google-map` |
| `@formcraft/themes` | `@kraftwizard/forms-themes` |
| `@formcraft/themes/*.css` | `@kraftwizard/forms-themes/*.css` |
| `@formcraft/builder` | `@kraftwizard/forms-builder` |
| `@formcraft/builder/styles.css` | `@kraftwizard/forms-builder/styles.css` |
| `@formcraft/builder/pdf-export` | `@kraftwizard/forms-builder/pdf-export` |
| `@formcraft/builder/server` | `@kraftwizard/forms-builder/server` |
| `@formcraft/expressions` | `@kraftwizard/expressions` |
| `@formcraft/sanitize-dompurify` | `@kraftwizard/sanitize-dompurify` |
| `@formcraft/demo` (private) | `@kraftwizard/forms-demo` (private) |

## API names

| Before | After |
|---|---|
| `<FormCraft>` | `<KraftForm>` |
| `FormCraftProps` | `KraftFormProps` |
| `FormCraftProvider` | `KraftFormProvider` |
| `FormCraftProviderProps` | `KraftFormProviderProps` |
| `FormCraftContext` | `KraftFormContext` |
| `useFormCraft` | `useKraftForm` |
| `useFormCraftContext` | `useKraftFormContext` |

Every other export keeps its name: `FormRenderer`, `FormHandle`,
`useFormState`, `FormBuilder` and the rest.

## CSS, attributes and storage

The forms use `kwf-`, distinct from the workflow editor's `kw-`, because the
editor's settings panels render forms inside it.

| Before | After |
|---|---|
| Class names `fc-*` (`.fc-root`, `.fc-field`, `.fc-input`…) | `kwf-*` (`.kwf-root`, `.kwf-field`, `.kwf-input`…) |
| Theme custom properties `--fc-*` (`--fc-primary`…) | `--kwf-*` (`--kwf-primary`…) |
| Data attributes `data-fc-*` (`data-fc-theme`, `data-fc-field`, `data-fc-portal`…) | `data-kwf-*` |
| Keyframes `fc-spin`, `fc-pulse` | `kwf-spin`, `kwf-pulse` |
| Tailwind tokens `fc-*` (`bg-fc-surface`, `rounded-fc`…) | `kwf-*` (`bg-kwf-surface`, `rounded-kwf`…) |
| Designer classes and properties `fcb-*`, `--fcb-*`, `data-fcb-theme` | `kwfb-*`, `--kwfb-*`, `data-kwfb-theme` |
| Designer class `.fc-builder` | `.kwf-builder` |
| Autosaved draft key `formcraft.builder.draft` (and `.rejected`) | `kraftwizard.forms.builder.draft` (and `.rejected`) |

A draft autosaved under the old key isn't read: no build was released with
it. Pass `storageKey` if you set your own.

## Other names

| Before | After |
|---|---|
| `setStorage` action keys `formcraft:<key>` | `kraftwizard:<key>` |
| Build-time defines `__FORMCRAFT_RELEASE_DATE__`, `__FORMCRAFT_CORE_VERSION__` | `__KRAFTWIZARD_RELEASE_DATE__`, `__KRAFTWIZARD_CORE_VERSION__` |
| Console prefix `[FormCraft]` | `[KraftWizard]` |
| Demo env `NEXT_PUBLIC_FORMCRAFT_LICENSE` | `NEXT_PUBLIC_KRAFTWIZARD_LICENSE` |
| Licence development key `4ce6b227500cfd91` | `a9291728633e71ac` (regenerated; still a development key) |

Licences carry a product (`forms`, `workflow`, `suite`), not a brand, so
licence keys signed with a production key are unaffected.

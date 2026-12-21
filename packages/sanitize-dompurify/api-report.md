# @kraftwizard/sanitize-dompurify — public API

Every export, by entry point, with its signature. Generated from the built
declarations by `npm run api:report -- --update`; CI fails when the exports
or their signatures differ from this file, so a change to the public API is
a reviewed change here. Each line is a semver commitment.

## `@kraftwizard/sanitize-dompurify`

4 exports.

| Export | Kind |
|---|---|
| `SanitizeOptions` | interface |
| `createSanitizer` | function |
| `default` | function |
| `sanitize` | function |

<details><summary>Signatures</summary>

```ts
SanitizeOptions: { allowImages?: boolean | undefined; allowedAttributes?: string[] | undefined; allowedTags?: string[] | undefined }
createSanitizer: (options?: SanitizeOptions) => (html: string) => string
default: (html: string) => string
sanitize: (html: string) => string
```

</details>

# What the workflow builder supports

`@kraftwizard/workflow-builder` is built and tested for the same versions as `@kraftwizard/workflow-core`, which it needs beside it. The support page is workflow-core's: [docs/support.md](../workflow-core/docs/support.md), installed with it.

In short:

- **React:** 18 and 19.
- **Node:** 22 and later, for building with it.
- **TypeScript:** 5 and later, with `moduleResolution` `bundler`, `node16` or `nodenext` for the subpath entries (`/element`, `/ops`, `/locales/*`, `styles.css`).
- **Browsers:** the last two versions of Chrome, Edge, Firefox and Safari, and Safari on iOS and Chrome on Android of the same age.

During the 0.x preview only the latest release receives fixes. Security reports go to the address in [SECURITY.md](SECURITY.md).

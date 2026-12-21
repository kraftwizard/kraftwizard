# What the forms packages support

The versions each package is built and tested for, for `@kraftwizard/forms-core`, `@kraftwizard/forms-components`, `@kraftwizard/forms-builder`, `@kraftwizard/forms-themes`, `@kraftwizard/expressions` and `@kraftwizard/sanitize-dompurify`. A version outside these may work, but nothing tests it, and a bug that shows only there is fixed when it's cheap to.

## Releases

The packages follow semantic versioning. During the 0.x preview a minor release may change the API, and its changelog says how to migrate; only the latest release receives fixes. From 1.0, a breaking change waits for a major release, and the latest minor of the current major and the last minor of the previous major receive security fixes for 12 months after the next major ships.

## Node

Node 22 and later (`engines: >=22`), for the server entries (`@kraftwizard/forms-core/server`, `@kraftwizard/forms-builder/server`) and for building with the packages. A Node major version is supported from its first LTS release until a year after it leaves maintenance. Dropping one is a minor release in 0.x and a major from 1.0, listed in the changelog.

## React

`react` and `react-dom` 18 and 19, as peer dependencies of `@kraftwizard/forms-core`, `@kraftwizard/forms-components` and `@kraftwizard/forms-builder`. Every release is smoke-tested on both, in a Vite app and a Next.js App Router app built from the packed tarballs.

## TypeScript

TypeScript 5 and later. The published types are checked from the packed tarballs under `moduleResolution` `bundler`, `node16` and `nodenext`, as ES modules and CommonJS, and with `skipLibCheck: false`.

Subpath entries (`@kraftwizard/forms-core/server`, `@kraftwizard/forms-builder/locales/es`, the `styles.css` files) need `moduleResolution` `bundler`, `node16` or `nodenext`: the old `node` (`node10`) resolution reads no `exports` and can't find them, and isn't supported. The sdk README's "Node.js and TypeScript" section has the details.

## Browsers

The last two versions of Chrome, Edge, Firefox and Safari, and Safari on iOS and Chrome on Android of the same age. The real-browser tests run every release in Chromium, Firefox and WebKit, and in a Pixel 7 and an iPhone 14 viewport, with axe checking each page and the form fields' disabled, error and open states.

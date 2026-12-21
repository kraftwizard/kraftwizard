/** Set by the build from package.json (tsup `define`); absent when the source runs unbuilt, as in tests. */
declare const __KW_CORE_VERSION__: string | undefined;

/** This release of @kraftwizard/workflow-core, recorded on every run. */
export const RUNTIME_VERSION: string = typeof __KW_CORE_VERSION__ === 'string' ? __KW_CORE_VERSION__ : '0.0.0-dev';

/**
 * State every copy of @kraftwizard/forms-core on a page must share.
 *
 * The field registry, the validators, the actions, the expression evaluator
 * and the React contexts used to be module-level singletons, so a second copy
 * of this package — core 0.2 at the top of an app beside a components package
 * that brought 0.1, or a CommonJS copy beside the ESM one — had its own of
 * each. `registerAllComponents()` filled one registry while `<KraftForm>` read
 * another ("Unknown field type" for every field), and a component's
 * `useKraftFormContext()` threw "must be used within a KraftFormProvider".
 *
 * Each is now kept on `globalThis` under a `Symbol.for` key, which every copy
 * resolves to the same symbol, so the first copy to load creates it and the
 * rest use it.
 */

declare const __KRAFTWIZARD_CORE_VERSION__: string | undefined;

/** This copy's version, stamped in at build time. */
export const CORE_VERSION =
  typeof __KRAFTWIZARD_CORE_VERSION__ === 'string' ? __KRAFTWIZARD_CORE_VERSION__ : 'source';

type Slots = Record<symbol, unknown>;

/** The page-wide instance named `name`, created by the first copy that asks. */
export function shared<T>(name: string, create: () => T): T {
  const slots = globalThis as unknown as Slots;
  const key = Symbol.for(`@kraftwizard/forms-core:${name}`);
  if (!(key in slots)) slots[key] = create();
  return slots[key] as T;
}

/**
 * Copies of different versions still share all of the above, but their code
 * differs; say so once, as the likely cause of anything odd that follows.
 */
const loaded = shared('versions', () => ({ versions: new Set<string>(), warned: false }));
loaded.versions.add(CORE_VERSION);
if (loaded.versions.size > 1 && !loaded.warned) {
  loaded.warned = true;
  console.warn(
    `[KraftWizard] ${loaded.versions.size} copies of @kraftwizard/forms-core are loaded (${[...loaded.versions].join(', ')}). ` +
      'They share one registry, but run different code; install a single version (`npm ls @kraftwizard/forms-core`).'
  );
}

/**
 * @kraftwizard/forms-components/catalogue — what the built-in field types are,
 * as data: their descriptors without the components, the settings each has,
 * and what each means for a value. For tools that read the catalogue where
 * the components can't load, such as a server: this entry has no "use client"
 * directive and imports no React.
 *
 * ```ts
 * import { builtInDescriptors, PROPERTIES } from '@kraftwizard/forms-components/catalogue';
 * ```
 */
import { FIELD_TYPES, type FieldTypeData } from './fieldTypes';
import { PROPERTIES, supportsFor } from './properties';

export { PROPERTIES, supportsFor };
export type { FieldTypeData };
export { builtInTypeFacts } from '@kraftwizard/forms-core/server/validate';
export type { BuiltInTypeFacts, ValueKind } from '@kraftwizard/forms-core/server/validate';

/**
 * Every built-in type, with its settings and which shared ones apply: the
 * main entry's `builtInDescriptors`, without `component` and the behaviour
 * that needs one.
 */
export const builtInDescriptors: readonly Readonly<FieldTypeData>[] = /* @__PURE__ */ Object.freeze(
  FIELD_TYPES.map((d) =>
    Object.freeze({
      ...d,
      properties: d.properties ?? PROPERTIES[d.type] ?? [],
      supports: d.supports ?? supportsFor(d.type, d.isInput !== false),
    })
  )
);

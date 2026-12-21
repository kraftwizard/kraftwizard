import { registerFieldType, type FieldTypeDescriptor } from '@kraftwizard/forms-core';
import { GoogleMapField } from './fields/GoogleMapField';
import { FORMATTERS } from './formatters';
import { PROPERTIES, supportsFor } from './properties';

/**
 * Google Maps field, behind its own entry point.
 *
 * `@react-google-maps/api` is an **optional** peer dependency. If it were
 * imported from the package's main entry, every consumer who has not installed
 * it would fail to build — bundlers resolve the whole import graph statically,
 * so a missing specifier is a hard error even for a component that is never
 * rendered. `React.lazy` does not help: it defers *execution*, not
 * *resolution*. A subpath removes it from the graph.
 *
 * ```bash
 * npm install @react-google-maps/api
 * ```
 *
 * ```tsx
 * import { registerAllComponents } from '@kraftwizard/forms-components';
 * import { registerGoogleMap } from '@kraftwizard/forms-components/google-map';
 *
 * registerAllComponents();
 * registerGoogleMap();   // now `type: 'googleMap'` resolves
 * ```
 */
// `component` is declared as `ComponentType<FieldComponentProps<unknown>>`;
// every component narrows its value type, and React props are contravariant,
// so the assertion is unavoidable. `register.ts` casts the whole table the
// same way for the other 64 descriptors.
export const googleMapDescriptor = {
  type: 'googleMap',
  component: GoogleMapField,
  label: 'Map',
  category: 'advanced',
  defaultProps: { label: 'Location', lat: 0, lng: 0, zoom: 10 },
  icon: 'map',
  defaultValue: null,
  aliases: ['map'],
  a11yFixture: { label: 'Location' },
  // Completed as `register.ts` completes the others: without these the
  // designer showed no settings for a map and an export printed nothing.
  properties: PROPERTIES.googleMap,
  supports: /* @__PURE__ */ supportsFor('googleMap', true),
  formatValue: FORMATTERS.googleMap,
} as FieldTypeDescriptor;

/** Register the `googleMap` field type. Call after `registerAllComponents()`. */
export function registerGoogleMap(): void {
  registerFieldType(googleMapDescriptor);
}

export { GoogleMapField };
export type { MapCoordinates } from './fields/GoogleMapField';

export default registerGoogleMap;

// The package ships no types; the inspector test computes names with it.
declare module 'dom-accessibility-api' {
  export function computeAccessibleName(element: Element): string;
}

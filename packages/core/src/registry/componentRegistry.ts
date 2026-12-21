import { FieldTypeRegistry, type FieldTypeDescriptor } from './descriptor';
import { shared } from '../utils/singleton';

/**
 * Global field type registry.
 *
 * Backed by {@link FieldTypeRegistry}. `get()` returns a full
 * {@link FieldTypeDescriptor}, which structurally satisfies the older
 * `ComponentRegistryEntry` shape, so existing consumers are unaffected.
 */
export const componentRegistry = shared('registry', () => new FieldTypeRegistry());

/** Register a field type with full metadata. */
export function registerFieldType<TValue = unknown, TType extends string = string>(
  descriptor: FieldTypeDescriptor<TValue, TType>
): void {
  componentRegistry.register(descriptor);
}

export default componentRegistry;

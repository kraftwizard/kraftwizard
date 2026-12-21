import type { FieldDefinition, FieldProps } from '../types/schema';
import { evaluateFieldConditions, type RefResolver } from './conditionalEngine';

/** The slice of a type descriptor the effective field needs. */
interface DefaultsSource {
  defaultProps?: Record<string, unknown>;
}

/**
 * A field as it stands for the current values: conditions applied on top of
 * its own props and its type's defaults.
 */
export interface FieldState {
  /** Whether its conditions leave it on screen. */
  visible: boolean;
  /**
   * Disabled in its props or by a rule, the last rule deciding — so an
   * `enable` rule can enable a field its props disable.
   */
  disabled: boolean;
  /**
   * The props it renders and validates with: its type's defaults, then its
   * own, then whatever a `setProps` rule sets, with `disabled` resolved.
   */
  props: Record<string, unknown>;
  /** Props a `setProps` rule sets, if any. */
  propsOverride?: Partial<FieldProps>;
  /** The value a `setValue` rule holds it at, if any. */
  valueOverride?: unknown;
}

/**
 * The one reading of a field's conditions that the renderer and the store
 * share.
 *
 * They used to decide separately: the renderer merged `setProps` overrides
 * into what it drew, while the store validated the static props and looked
 * only at visibility. A condition that required a field put an asterisk on
 * screen and never validated; one that relaxed a required field still
 * blocked; one that disabled a required field left an error on a control
 * nobody could edit. Both now ask this.
 */
export function resolveFieldState(
  field: FieldDefinition,
  values: Record<string, unknown>,
  resolveRef?: RefResolver,
  descriptor?: DefaultsSource
): FieldState {
  const result = evaluateFieldConditions(field.conditions, values, resolveRef, {
    disabled: Boolean(field.props?.disabled),
  });
  const override = result.propsOverride;
  // `setProps: { disabled }` decides as `enable` and `disable` do.
  const disabled =
    override && 'disabled' in override ? Boolean(override.disabled) : result.disabled;
  return {
    visible: result.visible,
    disabled,
    props: { ...descriptor?.defaultProps, ...field.props, ...override, disabled },
    propsOverride: override,
    valueOverride: result.valueOverride,
  };
}

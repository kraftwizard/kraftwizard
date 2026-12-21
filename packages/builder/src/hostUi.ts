import { createContext, type ComponentType, type ReactNode } from 'react';
import type { FieldDefinition } from '@kraftwizard/forms-core';

/** What a host's property editor gets, for one setting of the selected field. */
export interface PropertyEditorProps {
  /** The selected field. */
  field: FieldDefinition;
  /** The setting's key in `field.props`. */
  name: string;
  /** Its value now, or the type's default. */
  value: unknown;
  /** Set it, as one change the user can undo; `undefined` unsets it. */
  onChange: (value: unknown) => void;
  /** The id for the editor's control, which the inspector's label names. */
  id: string;
  /** The setting's label, as the inspector shows it. */
  label: string;
}

/**
 * Host editors for field settings, by the setting's key (`placeholder`) or by
 * a type and key (`rating.max`), the second winning. One for a key a type
 * declares replaces the inspector's own control for it; one by type and key
 * for a key the type doesn't declare adds the setting, under More settings.
 */
export type PropertyEditors = Record<string, ComponentType<PropertyEditorProps>>;

/** Places in the designer where a host puts its own panels. */
export interface BuilderSlots {
  /** At the end of the toolbar: buttons or menus of the host's own. */
  toolbar?: ReactNode;
  /**
   * At the foot of the inspector, under whichever tab is open: given the
   * selected field, or `null` when the form's own settings show.
   */
  inspector?: (field: FieldDefinition | null) => ReactNode;
  /**
   * A side panel of the host's own, after the inspector, over the canvas where
   * the designer is narrow. The host's content draws its width, border and
   * background, so content kept mounted but hidden takes no room.
   */
  panel?: ReactNode;
}

/** The host's editors and slots, from `<FormBuilder propertyEditors slots>`. */
export const HostUiContext = createContext<{ editors?: PropertyEditors; slots?: BuilderSlots; colorScheme?: 'light' | 'dark' }>({});

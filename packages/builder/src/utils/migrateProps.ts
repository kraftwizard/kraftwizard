import type { FieldDefinition } from '@kraftwizard/forms-core';
import { componentRegistry } from '@kraftwizard/forms-core';

/**
 * Rename props the designer used to save under keys no component read.
 *
 * The old properties panel wrote Image width as `imgWidth` (the component
 * reads `width`), Link "new tab" as `openInNewTab` (it reads `target`), the
 * Button action as `actionType` (it reads `buttonType`), and so on. Forms
 * saved that way are repaired on load, so the setting the author chose
 * finally takes effect. A key already present under the new name wins.
 */
type Migration = (props: Record<string, unknown>) => Record<string, unknown>;

const rename =
  (from: string, to: string, map: (v: unknown) => unknown = (v) => v): Migration =>
  (props) => {
    if (!(from in props)) return props;
    const { [from]: old, ...rest } = props;
    return to in rest || old === undefined ? rest : { ...rest, [to]: map(old) };
  };

const pipe =
  (...steps: Migration[]): Migration =>
  (props) =>
    steps.reduce((p, step) => step(p), props);

const MIGRATIONS: Partial<Record<string, Migration>> = {
  button: pipe(rename('actionType', 'buttonType')),
  image: pipe(rename('imgWidth', 'width'), rename('imgHeight', 'height')),
  link: rename('openInNewTab', 'target', (v) => (v ? '_blank' : '_self')),
  numberFormat: pipe(rename('decimals', 'decimalPlaces')),
  time: pipe(
    rename('timeFormat', 'use24Hour', (v) => v === '24h' || v === 'HH:mm'),
  ),
  range: rename('showValue', 'showInputs'),
  label: rename('content', 'label'),
  panel: rename('title', 'label'),
  container: rename('title', 'label'),
  progress: rename('showLabel', 'showValue'),
};

export function migrateLegacyProps(fields: FieldDefinition[]): FieldDefinition[] {
  return fields.map((field) => {
    const type = componentRegistry.get(field.type)?.type ?? field.type;
    const migrate = MIGRATIONS[type];
    const props = migrate && field.props ? migrate(field.props) : field.props;
    const children = field.children?.length ? migrateLegacyProps(field.children) : field.children;
    if (props === field.props && children === field.children) return field;
    return { ...field, props, children };
  });
}

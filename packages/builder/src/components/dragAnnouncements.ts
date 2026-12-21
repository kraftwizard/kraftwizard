import type { Active, Announcements, Over, ScreenReaderInstructions, UniqueIdentifier } from '@dnd-kit/core';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import type { DropIndicator } from './dropIndicator';
import type { Translate } from '../i18n';
import { fieldDisplayName, findField, typeLabel } from './fieldNames';

/** How to drag with a keyboard, in the designer's language. */
export const dragInstructions = (t: Translate): ScreenReaderInstructions => ({ draggable: t('drag.instructions') });

/**
 * What a screen reader hears during a drag, in the names people see.
 *
 * dnd-kit's defaults read ids — "Picked up draggable item
 * field-1790339825058-k2j" — and named no destination. These name the field,
 * and where it will land by the same decision the drop line shows.
 */
export function dragAnnouncements(
  t: Translate,
  getFields: () => FieldDefinition[],
  destinationOf: (active: Active, over: Over) => DropIndicator | null
): Announcements {
  const nameOf = (id: UniqueIdentifier) => {
    const key = String(id);
    if (key.startsWith('palette-')) return t('drag.newField', { type: typeLabel(key.slice('palette-'.length), t) });
    const field = findField(getFields(), key);
    return field ? fieldDisplayName(field, t) : key;
  };

  const placeOf = (active: Active, over: Over | null) => {
    const target = over && destinationOf(active, over);
    if (!target) return null;
    if (target.kind === 'canvas') return t('drag.atEnd');
    if (!target.fieldId) return null;
    if (target.kind === 'container') return t('drag.inside', { name: nameOf(target.fieldId) });
    return t(target.position === 'after' ? 'drag.after' : 'drag.before', { name: nameOf(target.fieldId) });
  };

  // Whether the field has been over anywhere but its own place this drag.
  let hasLeftStart = false;

  return {
    onDragStart: ({ active }) => {
      hasLeftStart = false;
      return t('drag.pickedUp', { name: nameOf(active.id) });
    },
    onDragOver: ({ active, over }) => {
      if (over && String(over.id) === String(active.id)) {
        // A field starts over its own place: saying it cannot go there would
        // talk over "Picked up".
        return hasLeftStart ? t('drag.backAtStart', { name: nameOf(active.id) }) : undefined;
      }
      hasLeftStart = true;
      const place = placeOf(active, over);
      return place
        ? t('drag.willGo', { name: nameOf(active.id), place })
        : t('drag.nowhere', { name: nameOf(active.id) });
    },
    onDragEnd: ({ active, over }) => {
      const place = placeOf(active, over);
      return place ? t('drag.dropped', { name: nameOf(active.id), place }) : t('drag.putBack', { name: nameOf(active.id) });
    },
    onDragCancel: ({ active }) => t('drag.cancelled', { name: nameOf(active.id) }),
  };
}

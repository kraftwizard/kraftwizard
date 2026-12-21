/** Whether an element sits in right-to-left text, by the nearest `dir`. */
export const isRtl = (el: Element | null | undefined): boolean => el?.closest('[dir]')?.getAttribute('dir') === 'rtl';

/**
 * How far an arrow key moves along a row of tabs or buttons: +1 forward, -1
 * back, 0 for any other key. Right to left, ArrowLeft moves forward.
 */
export function rowStep(e: { key: string; currentTarget: EventTarget | null }, vertical = false): 1 | -1 | 0 {
  const flip = isRtl(e.currentTarget as Element | null) ? -1 : 1;
  if (e.key === 'ArrowRight') return (1 * flip) as 1 | -1;
  if (e.key === 'ArrowLeft') return (-1 * flip) as 1 | -1;
  if (vertical && e.key === 'ArrowDown') return 1;
  if (vertical && e.key === 'ArrowUp') return -1;
  return 0;
}

/**
 * The on-screen keyboard for a number that may be at least `min`.
 *
 * iOS's decimal keyboard has no minus key, so a field that takes negative
 * numbers — one with no minimum, or a negative one — could not be filled in
 * on an iPhone. It gets a keyboard with a minus key instead; validation still
 * decides what is a number.
 */
export function numericKeyboard(min: unknown): 'decimal' | 'text' {
  const floor = typeof min === 'number' ? min : typeof min === 'string' && min.trim() !== '' ? Number(min) : NaN;
  return Number.isFinite(floor) && floor >= 0 ? 'decimal' : 'text';
}

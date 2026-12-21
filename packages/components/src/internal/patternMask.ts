/**
 * The arithmetic behind PatternFormatField: a mask such as
 * `+1 (###) ###-####` is a list of slots (`#`) between literal characters.
 * The value is only what was typed into the slots; the literals are display.
 *
 * The field used to recover the value by keeping every letter and digit of
 * the formatted text, so a mask's own literal digits came back as typed ones:
 * 5551234567 in `+1 (###) ###-####` displayed `+1 (111) 111-1115`. Here an
 * edit is read as a change to the text the field showed, and only what lands
 * in a slot becomes part of the value.
 */

export interface PatternMask {
  format: string;
  /** Display positions of the slots, in order. */
  slots: number[];
  /** Shown in an empty slot when the whole pattern is displayed. */
  emptyChar: string;
  /** Whether a typed character may fill a slot. */
  accepts: (ch: string) => boolean;
}

const DIGIT = /^[0-9]$/;
const ALPHANUMERIC = /^[A-Za-z0-9]$/;

export function createPatternMask(options: {
  format?: string;
  patternChar?: string;
  mask?: string;
  accept?: 'digits' | 'alphanumeric';
}): PatternMask {
  const format = options.format || '';
  const slotChar = options.patternChar && options.patternChar.length === 1 ? options.patternChar : '#';
  const slots: number[] = [];
  for (let i = 0; i < format.length; i++) if (format[i] === slotChar) slots.push(i);
  // A letter or digit shown in an empty slot would be read back as typed.
  const emptyChar =
    options.mask && options.mask.length === 1 && !ALPHANUMERIC.test(options.mask) ? options.mask : '_';
  const pattern = options.accept === 'alphanumeric' ? ALPHANUMERIC : DIGIT;
  return { format, slots, emptyChar, accepts: (ch) => pattern.test(ch) };
}

/** A stored value reduced to what the slots can hold. */
export function toRaw(mask: PatternMask, value: unknown): string {
  if (value === null || value === undefined) return '';
  return Array.from(String(value))
    .filter(mask.accepts)
    .slice(0, mask.slots.length)
    .join('');
}

/**
 * The text shown for `raw`: the pattern up to the next empty slot, or the
 * whole pattern with empty slots marked when `showEmpty`.
 */
export function formatPattern(mask: PatternMask, raw: string, showEmpty: boolean): string {
  if (!raw && !showEmpty) return '';
  let out = '';
  let filled = 0;
  for (let i = 0; i < mask.format.length; i++) {
    const isSlot = mask.slots[filled] === i;
    if (!isSlot) {
      out += mask.format[i];
      continue;
    }
    if (filled < raw.length) {
      out += raw[filled];
      filled += 1;
    } else if (showEmpty) {
      out += mask.emptyChar;
      filled += 1;
    } else {
      break;
    }
  }
  return out;
}

/** How many characters of `raw` sit before display position `pos`. */
function rawIndexAt(mask: PatternMask, raw: string, pos: number): number {
  let count = 0;
  while (count < mask.slots.length && mask.slots[count] < pos) count += 1;
  return Math.min(count, raw.length);
}

/** The display position just after the `count`th character of the value. */
export function caretAfter(mask: PatternMask, count: number): number {
  if (count <= 0) return mask.slots[0] ?? 0;
  return (mask.slots[count - 1] ?? mask.format.length - 1) + 1;
}

/**
 * The value after the user changed the shown text from `before` to `after`.
 *
 * The change is the span between their common start and end. Characters
 * removed from it remove the value characters they showed; characters added
 * fill slots from where they were added, matching the mask's literals as
 * they go, so a pasted `+1 (555) 123-4567` reads as 5551234567. A pasted
 * value may also repeat the mask's literal digits without its punctuation
 * (`15551234567`); only a paste is read that way, so a single typed digit
 * always fills a slot. Removing only literals (Backspace on a separator)
 * removes the value character next to them, so the key is never a no-op.
 */
export function applyEdit(
  mask: PatternMask,
  raw: string,
  before: string,
  after: string,
  direction: 'backward' | 'forward'
): { raw: string; caret: number } {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end += 1;
  }
  const inserted = after.slice(start, after.length - end);
  let rawStart = rawIndexAt(mask, raw, start);
  let rawEnd = rawIndexAt(mask, raw, before.length - end);

  if (!inserted && rawStart === rawEnd) {
    if (direction === 'backward') rawStart = Math.max(0, rawStart - 1);
    else rawEnd = Math.min(raw.length, rawEnd + 1);
  }

  // Walk the added text over the format from where it was added — or from
  // the first empty slot, when it was added past the end of what is filled.
  const isSlot = (pos: number) => mask.slots.includes(pos);
  const isPaste = inserted.length > 1;
  const taken: string[] = [];
  let pos = Math.min(start, mask.slots[rawStart] ?? mask.format.length);
  for (const ch of inserted) {
    if (rawStart + taken.length >= mask.slots.length) break;
    // A literal the text repeats, as in a pasted "(555) 123-4567".
    if (pos < mask.format.length && !isSlot(pos) && mask.format[pos] === ch) {
      pos += 1;
      continue;
    }
    if (!mask.accepts(ch)) continue;
    let next = pos;
    while (next < mask.format.length && !isSlot(next)) next += 1;
    // A pasted "15551234567" repeats the "1" of "+1 (" without the rest.
    if (isPaste) {
      const literal = mask.format.indexOf(ch, pos);
      if (literal >= 0 && literal < next) {
        pos = literal + 1;
        continue;
      }
    }
    if (next >= mask.format.length) break;
    taken.push(ch);
    pos = next + 1;
  }

  const nextRaw = (raw.slice(0, rawStart) + taken.join('') + raw.slice(rawEnd)).slice(
    0,
    mask.slots.length
  );
  return { raw: nextRaw, caret: caretAfter(mask, rawStart + taken.length) };
}

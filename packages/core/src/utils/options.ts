import type { FieldOption } from '../types/schema';

/**
 * Option values keep their type.
 *
 * Radix Select and RadioGroup only accept string item values, so the choice
 * components stringified every option value — `{ value: 1 }` submitted `"1"`,
 * a seeded `2` showed nothing selected, and a condition `equals 1` never
 * matched. Components now give Radix a positional key (see `optionKey`) and
 * emit the option's original value.
 */

/**
 * Whether a stored value refers to an option value. Compares the string forms
 * too, so a value saved as `"1"` by older versions still selects `{ value: 1 }`.
 */
export function sameOptionValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || a === undefined || b === null || b === undefined) return false;
  return String(a) === String(b);
}

/** The option a stored value refers to. */
export function findOption(options: FieldOption[], value: unknown): FieldOption | undefined {
  return options.find((option) => sameOptionValue(option.value, value));
}

/** A stable string key for the option at `index`, for widgets needing strings. */
export const optionKey = (index: number) => `opt-${index}`;

/** The Radix key of the option matching `value`, or `''` when none does. */
export function keyForValue(options: FieldOption[], value: unknown): string {
  const index = options.findIndex((option) => sameOptionValue(option.value, value));
  return index >= 0 ? optionKey(index) : '';
}

/** The original option value behind a Radix key. */
export function valueForKey(options: FieldOption[], key: string): FieldOption['value'] | undefined {
  // Only an `opt-N` key: `Number('')` is 0, so clearing a choice selected
  // the first option.
  const match = /^opt-(\d+)$/.exec(key);
  return match ? options[Number(match[1])]?.value : undefined;
}

/**
 * Normalise author-written options. Schemas often use bare strings
 * (`['Red', 'Green']`); every component used to assume objects.
 */
export function normalizeOptions(options: unknown): FieldOption[] {
  if (!Array.isArray(options)) return [];
  return options
    .map((option): FieldOption | null => {
      if (option && typeof option === 'object' && 'value' in option) {
        const o = option as FieldOption;
        return { ...o, label: o.label ?? String(o.value) };
      }
      if (typeof option === 'string' || typeof option === 'number' || typeof option === 'boolean') {
        return { value: option, label: String(option) };
      }
      return null;
    })
    .filter((option): option is FieldOption => option !== null);
}

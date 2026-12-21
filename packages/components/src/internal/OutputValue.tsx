/** A number with a fixed count of decimals, as `locale` writes it; anything else as it is. */
export function displayNumber(value: unknown, decimals: unknown, locale: string | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value !== 'number') return String(value);
  // Without decimals, the number without a double's noise: 7776, not 7776.000000000001.
  if (decimals === undefined || decimals === null) return String(Number(value.toPrecision(12)));
  const places = Math.max(0, Math.min(20, Number(decimals) || 0));
  return value.toLocaleString(locale, { minimumFractionDigits: places, maximumFractionDigits: places, useGrouping: false });
}

/**
 * A worked-out value to read, not an input to fill in: a computed field with
 * `displayOnly`. `<output>` takes a `<label>` and is announced as it changes.
 */
export function OutputValue({ id, text, unit, describedBy }: { id?: string; text: string; unit?: unknown; describedBy?: string }) {
  return (
    <output id={id} aria-describedby={describedBy} className="kwf-output">
      {text}
      {text && unit ? <span className="kwf-output-unit"> {String(unit)}</span> : null}
    </output>
  );
}

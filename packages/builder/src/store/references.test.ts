import { describe, it, expect } from 'vitest';
import { mapExpressionRefs } from './references';

/** Renaming `qty` to `quantity` inside expressions (BLD-07). */
const rename = (expression: string, to = 'quantity') =>
  mapExpressionRefs(expression, (ref) => (ref === 'qty' ? to : undefined));

describe('an expression after a rename', () => {
  it('rewrites the field wherever it is read', () => {
    expect(rename('qty * price + qty')).toBe('quantity * price + quantity');
    expect(rename('(qty)')).toBe('(quantity)');
    expect(rename("$( 'qty' ) + $(\"qty\")")).toBe("$( 'quantity' ) + $(\"quantity\")");
  });

  it('leaves properties, calls, strings and numbers alone', () => {
    expect(rename('item . qty + qty(1) + qtyTotal')).toBe('item . qty + qty(1) + qtyTotal');
    expect(rename("'qty' + \"the qty\" + `qty`")).toBe("'qty' + \"the qty\" + `qty`");
    expect(rename('1e5 + 2qty')).toBe('1e5 + 2qty');
    expect(rename("'it\\'s qty' + qty")).toBe("'it\\'s qty' + quantity");
  });

  it('reads a name that is not an identifier through $()', () => {
    expect(rename('qty * 2', 'line-qty')).toBe("$('line-qty') * 2");
    expect(rename("$('qty') * 2", "o'clock")).toBe("$('o\\'clock') * 2");
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { evaluateExpression } from '@kraftwizard/expressions';
import { setExpressionEvaluator, validateValues } from '@kraftwizard/forms-core/server/validate';
import { expenseClaim, paymentVoucher, salesInvoice, supplierOnboarding, waterWorksheet } from '../src/data/exampleSchemas';

/**
 * The ready-made forms' arithmetic, as a server checking a submission works it
 * out: `validateValues` runs the form's own store, its computed fields and
 * table columns, and keeps what a submission would. Every figure is worked by
 * hand in the comment beside it, with the cases that break formulas: blanks,
 * a hidden field, decimals that floating point gets wrong, a result below 0.
 */

beforeAll(() => setExpressionEvaluator(evaluateExpression));

const receipt = [{ name: 'receipt.pdf', size: 1200, type: 'application/pdf' }];

async function kept(schema: Parameters<typeof validateValues>[0], values: Record<string, unknown>) {
  const result = await validateValues(schema, values);
  expect(result.errors).toEqual({});
  expect(result.valid).toBe(true);
  return (result as { values: Record<string, unknown> }).values;
}

describe('the invoice', () => {
  const invoice = (lines: Array<{ quantity: number; unitPrice: number }>, extra: Record<string, unknown> = {}) => ({
    invoiceNumber: 'INV-2026-0042',
    issueDate: '2026-11-20',
    customerName: 'Northwind',
    billingEmail: 'ap@northwind.test',
    lineItems: lines.map((line, i) => ({ description: `Line ${i + 1}`, ...line })),
    ...extra,
  });

  it('works out each line, the subtotal, the sales tax and the total due', async () => {
    const v = await kept(salesInvoice, invoice([{ quantity: 3, unitPrice: 49.5 }, { quantity: 2, unitPrice: 19.99 }], { discount: 10, shipping: 5 }));
    // 3 × 49.50 = 148.50; 2 × 19.99 = 39.98.
    expect((v.lineItems as Array<{ amount: number }>).map((l) => l.amount)).toEqual([148.5, 39.98]);
    // 148.50 + 39.98 = 188.48; 8% of it is 15.0784, so 15.08; 188.48 + 15.08 − 10 + 5 = 198.56.
    expect([v.subtotal, v.taxAmount, v.total]).toEqual([188.48, 15.08, 198.56]);
  });

  it('charges no tax to a tax-exempt customer', async () => {
    const v = await kept(salesInvoice, invoice([{ quantity: 3, unitPrice: 49.5 }, { quantity: 2, unitPrice: 19.99 }], { discount: 10, shipping: 5, taxExempt: true }));
    // 188.48 + 0 − 10 + 5 = 183.48.
    expect([v.taxAmount, v.total]).toEqual([0, 183.48]);
  });

  it('rounds away floating point', async () => {
    const v = await kept(salesInvoice, invoice([{ quantity: 3, unitPrice: 0.1 }]));
    // 3 × 0.1 is 0.30000000000000004 in floating point: the subtotal is 0.30,
    // 8% of it 0.024, so 0.02, and the total 0.32.
    expect([v.subtotal, v.taxAmount, v.total]).toEqual([0.3, 0.02, 0.32]);
  });
});

describe('the payment voucher', () => {
  const voucher = (extra: Record<string, unknown>) => ({
    voucherNumber: 'PV-0007',
    voucherDate: '2026-11-20',
    voucherType: 'supplier',
    costCentre: 'ops',
    payeeName: 'Acme Tools',
    paymentMethod: 'cheque',
    description: 'Drill bits',
    raisedBy: 'Sam',
    approvedBy: 'Alex',
    confirmed: true,
    ...extra,
  });

  it('pays the gross less the tax withheld', async () => {
    // 2,500.00 − 237.55 = 2,262.45.
    expect((await kept(paymentVoucher, voucher({ grossAmount: 2500, taxWithheld: 237.55 }))).netPayable).toBe(2262.45);
  });

  it('asks for a second approver only above 10,000', async () => {
    const over = await kept(paymentVoucher, voucher({ grossAmount: 12500, taxWithheld: 0, secondApprover: 'Jo' }));
    expect(over.secondApprover).toBe('Jo');
    // At 10,000 itself the field is hidden, so what was typed in it is not kept.
    const at = await kept(paymentVoucher, voucher({ grossAmount: 10000, taxWithheld: 0, secondApprover: 'Jo' }));
    expect(at.secondApprover).toBeUndefined();
  });
});

describe('the expense claim', () => {
  const claim = (amounts: number[], extra: Record<string, unknown> = {}) => ({
    employeeName: 'Sam Lee',
    employeeId: 'E-10422',
    department: 'eng',
    tripDates: { start: '2026-11-16', end: '2026-11-19' },
    purpose: 'Customer visit',
    expenses: amounts.map((amount) => ({ date: '2026-11-17', category: 'hotel', amount })),
    approverEmail: 'manager@company.test',
    declaration: true,
    ...extra,
  });

  it('adds the mileage to the expenses and takes off the advance', async () => {
    const v = await kept(expenseClaim, claim([80, 45.5], { usedOwnCar: true, miles: 120, advance: 100, receipts: receipt }));
    // 80 + 45.50 = 125.50; 120 mi × 0.70 = 84.00; 125.50 + 84.00 = 209.50; less 100 = 109.50.
    expect([v.expensesTotal, v.mileage, v.claimed, v.netOwed]).toEqual([125.5, 84, 209.5, 109.5]);
  });

  it('counts no mileage while the own-car switch is off, whatever the miles say', async () => {
    const v = await kept(expenseClaim, claim([40], { usedOwnCar: false, miles: 500 }));
    // The miles field is hidden, so it reads as empty: 40 + 0 − 0 = 40.
    expect([v.claimed, v.netOwed]).toEqual([40, 40]);
  });

  it('owes the company when the advance was more than was spent', async () => {
    const v = await kept(expenseClaim, claim([60], { advance: 150 }));
    // 60 − 150 = −90.
    expect(v.netOwed).toBe(-90);
  });

  it('needs receipts above $75 and not at or below it', async () => {
    expect((await validateValues(expenseClaim, claim([75.01]))).errors).toHaveProperty('receipts');
    await kept(expenseClaim, claim([75]));
  });
});

describe('the water worksheet', () => {
  const sheet = (filtration: Array<{ coliforms?: number; ecoli?: number }>, plates: Array<{ at22?: number; at36?: number }>) => ({
    sampleId: 'W-26-0418',
    source: 'treated',
    collectedOn: '2026-11-18',
    membraneFiltration: filtration,
    plateCounts: plates,
    meetsStandard: 'no',
    actionTaken: 'Resampled',
    analyst: 'R. Patel',
  });

  it('works out each row per 100 mL and per mL, and leaves a blank row blank', async () => {
    const v = await kept(
      waterWorksheet,
      sheet([{ coliforms: 12, ecoli: 0 }, { coliforms: 7, ecoli: 1 }, {}], [{ at22: 85, at36: 40 }, { at22: 9, at36: 3 }])
    );
    // 12 × 100 / 100 = 12 and 0; 7 × 100 / 50 = 14 and 1 × 100 / 50 = 2; the 10 mL row was left empty.
    const mf = v.membraneFiltration as Array<Record<string, unknown>>;
    expect(mf.map((r) => [r.volume, r.coliformsPer100, r.ecoliPer100])).toEqual([
      [100, 12, 0],
      [50, 14, 2],
      [10, null, null],
    ]);
    // 85 / 1 = 85 and 40; 9 / 0.1 = 90 and 3 / 0.1 = 30.
    const pc = v.plateCounts as Array<Record<string, unknown>>;
    expect(pc.map((r) => [r.dilution, r.cfu22, r.cfu36])).toEqual([
      [1, 85, 40],
      [0.1, 90, 30],
    ]);
  });
});

describe('the supplier onboarding', () => {
  const company = {
    legalName: 'Acme Tools LLC',
    entityType: 'llc',
    address: '100 Main St',
    contactName: 'Pat Doe',
    contactEmail: 'ap@acme.test',
    bankName: 'First Bank',
    accountHolder: 'Acme Tools LLC',
    handlesPersonalData: 'no',
    usesSubcontractors: 'no',
    liabilityCover: 2000000,
    insuranceExpires: '2027-06-30',
    signatoryName: 'Pat Doe',
    signatoryTitle: 'CFO',
    certify: true,
  };

  it('asks a US supplier for an EIN, a W-9 and a routing number, and nothing international', async () => {
    const errors = (await validateValues(supplierOnboarding, { ...company, country: 'US', tinType: 'ein' })).errors;
    expect(Object.keys(errors).sort()).toEqual(['accountNumber', 'ein', 'routingNumber', 'w9']);
  });

  it('asks anyone else for a tax number, a W-8BEN-E, an IBAN and a SWIFT code instead', async () => {
    const errors = (await validateValues(supplierOnboarding, { ...company, country: 'CA' })).errors;
    expect(Object.keys(errors).sort()).toEqual(['iban', 'swift', 'taxNumber', 'w8']);
  });
});

const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

function order(items, coupon, total) {
  return {
    id: 9001,
    date: '29/11/2026',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon,
    total
  };
}

test('CURRENT BEHAVIOUR: pricing applies the HSN GST slab after apportioning a coupon discount', () => {
  const items = [
    { id: 8, name: 'Tea', hsn: '0902', price: 140, qty: 2 },
    { id: 2, name: 'Dal', hsn: '0713', price: 165, qty: 2 }
  ];

  assert.deepStrictEqual(pricing.computeTotals(items, ''), {
    subtotal: 610,
    discount: 0,
    taxable: 610,
    tax: 66.9,
    cgst: 33.45,
    sgst: 33.45,
    total: 676.9,
    lines: [
      {
        id: 8,
        name: 'Tea',
        hsn: '0902',
        gstPercent: 18,
        gross: 280,
        discount: 0,
        taxable: 280,
        tax: 50.4,
        net: 330.4
      },
      {
        id: 2,
        name: 'Dal',
        hsn: '0713',
        gstPercent: 5,
        gross: 330,
        discount: 0,
        taxable: 330,
        tax: 16.5,
        net: 346.5
      }
    ]
  });
});

test('invoice calculation uses the same HSN GST slabs as pricing', () => {
  const items = [
    { id: 8, sku: 'BEV-001', name: 'Tea', hsn: '0902', price: 140, qty: 2 },
    { id: 2, sku: 'GRN-002', name: 'Dal', hsn: '0713', price: 165, qty: 2 }
  ];

  const calculated = invoice.computeInvoiceFigures(order(items, '', 676.9));

  assert.equal(calculated.subtotal, 610);
  assert.equal(calculated.discount, 0);
  assert.equal(calculated.tax, 66.9);
  assert.equal(calculated.cgst, 33.45);
  assert.equal(calculated.sgst, 33.45);
  assert.equal(calculated.total, 676.9);
  assert.deepStrictEqual(calculated.rows.map((row) => row.gstPercent), [18, 5]);
});

test('invoice total matches the billed total for the same HSN-only order', () => {
  const items = [
    { id: 8, sku: 'BEV-001', name: 'Tea', hsn: '0902', price: 140, qty: 2 },
    { id: 2, sku: 'GRN-002', name: 'Dal', hsn: '0713', price: 165, qty: 2 }
  ];

  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures(order(items, '', billed.total));

  assert.equal(billed.total, 676.9);
  assert.equal(printed.total, 676.9);
  assert.equal(Math.round((printed.total - billed.total) * 100) / 100, 0);
});

test('correct behaviour: invoice figures match the billed pricing figures', () => {
  const items = [
    { id: 5, sku: 'OIL-002', name: 'Groundnut oil', hsn: '1508', price: 1120, qty: 2 }
  ];

  const billed = pricing.computeTotals(items, 'SAVE10');
  const printed = invoice.computeInvoiceFigures(order(items, 'SAVE10', billed.total));

  assert.deepStrictEqual(
    {
      subtotal: printed.subtotal,
      discount: printed.discount,
      tax: printed.tax,
      cgst: printed.cgst,
      sgst: printed.sgst,
      total: printed.total
    },
    {
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      cgst: billed.cgst,
      sgst: billed.sgst,
      total: billed.total
    }
  );
});

test('invoice percentage coupon discount matches pricing discount', () => {
  const items = [
    { id: 5, sku: 'OIL-002', name: 'Groundnut oil', hsn: '1508', price: 1120, qty: 2 }
  ];

  const billed = pricing.computeTotals(items, 'SAVE10');
  const printed = invoice.computeInvoiceFigures(order(items, 'SAVE10', billed.total));

  assert.equal(billed.subtotal, 2240);
  assert.equal(billed.discount, 150);
  assert.equal(billed.tax, 104.5);
  assert.equal(billed.total, 2194.5);
  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.discount, billed.discount);
  assert.equal(printed.total, billed.total);
});

test('rendered invoice has no reconciliation warning when figures match', () => {
  const items = [
    { id: 8, sku: 'BEV-001', name: 'Tea', hsn: '0902', price: 140, qty: 2 },
    { id: 2, sku: 'GRN-002', name: 'Dal', hsn: '0713', price: 165, qty: 2 }
  ];

  const html = invoice.render(order(items, '', 676.9));

  assert.doesNotMatch(html, /Accountant Reconciliation Notice:/);
});

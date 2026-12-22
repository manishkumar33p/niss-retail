import { round2, num } from './format.js';

export const STATES = [
  ['01', 'Jammu & Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'],
  ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'],
  ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'],
  ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'],
  ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'],
  ['26', 'Dadra & Nagar Haveli and Daman & Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
  ['35', 'Andaman & Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'],
  ['97', 'Other Territory'],
];
export const stateName = (code) => (STATES.find((s) => s[0] === code) || [])[1] || '';
export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];
export const UNITS = ['PCS', 'NOS', 'KG', 'GM', 'LTR', 'ML', 'MTR', 'BOX', 'PKT', 'DOZ', 'SET', 'PAIR', 'BAG', 'BTL', 'CTN'];

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const validGSTIN = (g) => !g || GSTIN_RE.test(String(g).toUpperCase());
export const stateFromGSTIN = (g) => (g && g.length >= 2 ? g.slice(0, 2) : '');

/** One invoice line → taxable / tax / amount */
export function calcLine(line, inclusive) {
  const qty = num(line.qty), rate = num(line.rate), gst = num(line.gstRate), disc = num(line.discountPct);
  const gross = qty * rate;
  const net = gross - (gross * disc) / 100;
  let taxable, tax;
  if (inclusive) {
    taxable = net / (1 + gst / 100);
    tax = net - taxable;
  } else {
    taxable = net;
    tax = (taxable * gst) / 100;
  }
  return { gross: round2(gross), taxable, tax, amount: taxable + tax };
}

/**
 * Whole invoice. extraDiscount reduces taxable value proportionally (GST-correct).
 * interState → IGST, else CGST+SGST.
 */
export function calcInvoice(lines, { inclusive = false, interState = false, extraDiscount = 0, otherCharges = 0, roundOff = true } = {}) {
  const calc = lines.map((l) => ({ ...l, ...calcLine(l, inclusive) }));
  const baseTaxable = calc.reduce((s, l) => s + l.taxable, 0);
  const extra = Math.min(num(extraDiscount), baseTaxable);
  const factor = baseTaxable > 0 ? (baseTaxable - extra) / baseTaxable : 1;
  const rateWise = {};
  let taxable = 0, tax = 0, gross = 0;
  const out = calc.map((l) => {
    const t = l.taxable * factor;
    const tx = (t * num(l.gstRate)) / 100;
    const finalTax = tx;
    taxable += t; tax += finalTax; gross += l.gross;
    const key = String(num(l.gstRate));
    rateWise[key] = rateWise[key] || { rate: num(l.gstRate), taxable: 0, tax: 0 };
    rateWise[key].taxable += t; rateWise[key].tax += finalTax;
    return { ...l, taxable: round2(t), tax: round2(finalTax), amount: round2(t + finalTax) };
  });
  const charges = num(otherCharges);
  const exact = taxable + tax + charges;
  const total = roundOff ? Math.round(exact) : round2(exact);
  const half = round2(tax / 2);
  Object.values(rateWise).forEach((r) => { r.taxable = round2(r.taxable); r.tax = round2(r.tax); });
  return {
    lines: out,
    gross: round2(gross),
    lineDiscount: round2(gross - calc.reduce((s, l) => s + (inclusive ? l.amount : l.taxable), 0)),
    extraDiscount: round2(extra),
    taxable: round2(taxable),
    tax: round2(tax),
    cgst: interState ? 0 : half,
    sgst: interState ? 0 : round2(tax - half),
    igst: interState ? round2(tax) : 0,
    otherCharges: round2(charges),
    roundOff: round2(total - exact),
    total,
    rateWise: Object.values(rateWise).sort((a, b) => a.rate - b.rate),
  };
}

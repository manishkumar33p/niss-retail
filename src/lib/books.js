// Core accounting engine: voucher types, ledgers, stock, P&L, GST
import { num, round2, fyOf, inRange } from './format.js';

export const VTYPES = {
  sale: { label: 'Sales Invoice', short: 'Sale', prefix: 'INV', kind: 'invoice', partyType: 'customer', stock: -1, party: +1, gst: 'out', perm: 'sales' },
  purchase: { label: 'Purchase Bill', short: 'Purchase', prefix: 'PUR', kind: 'invoice', partyType: 'supplier', stock: +1, party: -1, gst: 'in', perm: 'purchase' },
  sale_return: { label: 'Sales Return (Credit Note)', short: 'Sale Return', prefix: 'CN', kind: 'invoice', partyType: 'customer', stock: +1, party: -1, gst: 'out', sign: -1, perm: 'sales' },
  purchase_return: { label: 'Purchase Return (Debit Note)', short: 'Pur. Return', prefix: 'DN', kind: 'invoice', partyType: 'supplier', stock: -1, party: +1, gst: 'in', sign: -1, perm: 'purchase' },
  quotation: { label: 'Quotation / Estimate', short: 'Quotation', prefix: 'QT', kind: 'invoice', partyType: 'customer', stock: 0, party: 0, perm: 'sales', convertTo: 'sale' },
  sale_order: { label: 'Sales Order', short: 'Sales Order', prefix: 'SO', kind: 'invoice', partyType: 'customer', stock: 0, party: 0, perm: 'sales', convertTo: 'sale' },
  challan: { label: 'Delivery Challan', short: 'Challan', prefix: 'DC', kind: 'invoice', partyType: 'customer', stock: 0, party: 0, perm: 'sales', convertTo: 'sale' },
  purchase_order: { label: 'Purchase Order', short: 'Purchase Order', prefix: 'PO', kind: 'invoice', partyType: 'supplier', stock: 0, party: 0, perm: 'purchase', convertTo: 'purchase' },
  receipt: { label: 'Receipt (Payment In)', short: 'Receipt', prefix: 'RCT', kind: 'money', partyType: 'customer', perm: 'accounts' },
  payment: { label: 'Payment (Payment Out)', short: 'Payment', prefix: 'PAY', kind: 'money', partyType: 'supplier', perm: 'accounts' },
  expense: { label: 'Expense', short: 'Expense', prefix: 'EXP', kind: 'money', perm: 'accounts' },
  contra: { label: 'Contra (Cash ↔ Bank)', short: 'Contra', prefix: 'CTR', kind: 'money', perm: 'accounts' },
  stock_adjust: { label: 'Stock Adjustment', short: 'Stock Adj.', prefix: 'ADJ', kind: 'stock', perm: 'inventory' },
};

export const PAY_MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque', 'Credit'];

export const DEFAULT_ACCOUNTS = [
  { id: 'cash', name: 'Cash in Hand', group: 'cash', openingBalance: 0, system: true },
  { id: 'bank', name: 'Bank Account', group: 'bank', openingBalance: 0, system: true },
  { id: 'exp_rent', name: 'Rent', group: 'expense', system: true },
  { id: 'exp_salary', name: 'Salary & Wages', group: 'expense', system: true },
  { id: 'exp_electricity', name: 'Electricity', group: 'expense', system: true },
  { id: 'exp_transport', name: 'Freight & Transport', group: 'expense', system: true },
  { id: 'exp_office', name: 'Office Expenses', group: 'expense', system: true },
  { id: 'exp_misc', name: 'Miscellaneous', group: 'expense', system: true },
  { id: 'inc_other', name: 'Other Income', group: 'income', system: true },
];
export const ACCOUNT_GROUPS = [
  { id: 'cash', label: 'Cash' }, { id: 'bank', label: 'Bank' }, { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Other Income' }, { id: 'capital', label: 'Capital' }, { id: 'loan', label: 'Loan' },
  { id: 'asset', label: 'Fixed Asset' },
];

export function nextNumber(type, vouchers, settings = {}, date) {
  const t = VTYPES[type] || { prefix: 'DOC' };
  const prefix = (settings.prefixes && settings.prefixes[type]) || t.prefix;
  const fy = fyOf(date);
  const base = `${prefix}/${fy}/`;
  let max = 0;
  vouchers.forEach((v) => {
    if (v.type === type && v.number && v.number.startsWith(base)) {
      const n = parseInt(v.number.slice(base.length), 10);
      if (n > max) max = n;
    }
  });
  return base + String(max + 1).padStart(4, '0');
}

const posted = (v) => !v.cancelled;

/** Ledger postings of a voucher: [{ledger: 'party:<id>' | 'acc:<id>', dr, cr}] */
export function postings(v) {
  if (!posted(v)) return [];
  const t = VTYPES[v.type];
  if (!t) return [];
  const out = [];
  const P = v.partyId ? 'party:' + v.partyId : null;
  const A = 'acc:' + (v.accountId || 'cash');
  const total = num(v.total), paid = num(v.paid);
  if (t.kind === 'invoice' && t.party) {
    // party side for full bill
    if (P) out.push(t.party > 0 ? { ledger: P, dr: total, cr: 0 } : { ledger: P, dr: 0, cr: total });
    if (paid > 0) {
      // money settled at bill time
      if (t.party > 0) { // sale / purchase_return: money comes in
        if (P) out.push({ ledger: P, dr: 0, cr: paid });
        out.push({ ledger: A, dr: paid, cr: 0 });
      } else {
        if (P) out.push({ ledger: P, dr: paid, cr: 0 });
        out.push({ ledger: A, dr: 0, cr: paid });
      }
    }
  } else if (v.type === 'receipt') {
    const a = num(v.amount);
    if (P) out.push({ ledger: P, dr: 0, cr: a });
    else if (v.incomeAccountId) out.push({ ledger: 'acc:' + v.incomeAccountId, dr: 0, cr: a });
    out.push({ ledger: A, dr: a, cr: 0 });
  } else if (v.type === 'payment') {
    const a = num(v.amount);
    if (P) out.push({ ledger: P, dr: a, cr: 0 });
    out.push({ ledger: A, dr: 0, cr: a });
  } else if (v.type === 'expense') {
    const a = num(v.amount) + num(v.gstAmount);
    out.push({ ledger: 'acc:' + (v.expenseAccountId || 'exp_misc'), dr: num(v.amount), cr: 0 });
    out.push({ ledger: A, dr: 0, cr: a });
  } else if (v.type === 'contra') {
    const a = num(v.amount);
    out.push({ ledger: 'acc:' + v.fromAccountId, dr: 0, cr: a });
    out.push({ ledger: 'acc:' + v.toAccountId, dr: a, cr: 0 });
  }
  return out;
}

export function ledgerBalances(vouchers, { to } = {}) {
  const bal = {};
  vouchers.forEach((v) => {
    if (to && v.date > to) return;
    postings(v).forEach((p) => { bal[p.ledger] = (bal[p.ledger] || 0) + p.dr - p.cr; });
  });
  return bal;
}

/** opening: Dr = receivable (+), Cr = payable (-) */
export const partyOpening = (p) => (p.openingType === 'Cr' ? -1 : 1) * num(p.openingBalance);

export function partyBalances(parties, vouchers, opts) {
  const bal = ledgerBalances(vouchers, opts);
  const out = {};
  parties.forEach((p) => { out[p.id] = round2(partyOpening(p) + (bal['party:' + p.id] || 0)); });
  return out;
}

export function accountBalances(accounts, vouchers, opts) {
  const bal = ledgerBalances(vouchers, opts);
  const out = {};
  accounts.forEach((a) => { out[a.id] = round2(num(a.openingBalance) + (bal['acc:' + a.id] || 0)); });
  return out;
}

/** Statement for any ledger with running balance */
export function ledgerStatement(key, opening, vouchers, { from, to } = {}) {
  let open = opening;
  const rows = [];
  [...vouchers].sort((a, b) => (a.date + (a.createdAt || '')).localeCompare(b.date + (b.createdAt || ''))).forEach((v) => {
    postings(v).filter((p) => p.ledger === key).forEach((p) => {
      if (from && v.date < from) { open += p.dr - p.cr; return; }
      if (to && v.date > to) return;
      rows.push({ v, dr: p.dr, cr: p.cr });
    });
  });
  let run = open;
  rows.forEach((r) => { run += r.dr - r.cr; r.balance = round2(run); });
  return { opening: round2(open), rows, closing: round2(run) };
}

/** Stock qty per item */
export function stockMap(items, vouchers, { to } = {}) {
  const s = {};
  items.forEach((i) => { s[i.id] = num(i.openingStock); });
  vouchers.forEach((v) => {
    if (!posted(v) || (to && v.date > to)) return;
    const t = VTYPES[v.type];
    if (!t) return;
    if (t.kind === 'invoice' && t.stock) {
      (v.lines || []).forEach((l) => { if (l.itemId && s[l.itemId] !== undefined) s[l.itemId] += t.stock * num(l.qty); });
    } else if (t.kind === 'stock') {
      (v.lines || []).forEach((l) => { if (l.itemId && s[l.itemId] !== undefined) s[l.itemId] += num(l.qty); });
    }
  });
  Object.keys(s).forEach((k) => { s[k] = round2(s[k]); });
  return s;
}

export function stockValue(items, stock) {
  return round2(items.reduce((sum, i) => sum + Math.max(0, stock[i.id] || 0) * num(i.purchasePrice), 0));
}

export function filterV(vouchers, types, from, to) {
  const set = Array.isArray(types) ? types : [types];
  return vouchers.filter((v) => posted(v) && set.includes(v.type) && inRange(v.date, from, to));
}
const sumBy = (arr, f) => round2(arr.reduce((s, x) => s + num(f(x)), 0));

/** Profit & Loss (trading + P&L) */
export function profitLoss(items, accounts, vouchers, from, to) {
  const sales = sumBy(filterV(vouchers, 'sale', from, to), (v) => v.taxable);
  const salesRet = sumBy(filterV(vouchers, 'sale_return', from, to), (v) => v.taxable);
  const purchase = sumBy(filterV(vouchers, 'purchase', from, to), (v) => v.taxable);
  const purRet = sumBy(filterV(vouchers, 'purchase_return', from, to), (v) => v.taxable);
  const dayBefore = from ? new Date(new Date(from).getTime() - 86400000).toISOString().slice(0, 10) : null;
  const openingStock = dayBefore ? stockValue(items, stockMap(items, vouchers, { to: dayBefore })) : stockValue(items, stockMap(items, []));
  const closingStock = stockValue(items, stockMap(items, vouchers, { to }));
  const directExp = sumBy(filterV(vouchers, ['sale', 'purchase'], from, to).filter((v) => v.type === 'purchase'), (v) => v.otherCharges);
  const netSales = round2(sales - salesRet);
  const netPurchase = round2(purchase - purRet + directExp);
  const cogs = round2(openingStock + netPurchase - closingStock);
  const grossProfit = round2(netSales - cogs);
  const expenseList = {};
  filterV(vouchers, 'expense', from, to).forEach((v) => {
    const a = accounts.find((x) => x.id === v.expenseAccountId);
    const name = a ? a.name : 'Miscellaneous';
    expenseList[name] = round2((expenseList[name] || 0) + num(v.amount));
  });
  const otherIncomeList = {};
  filterV(vouchers, 'receipt', from, to).filter((v) => !v.partyId && v.incomeAccountId).forEach((v) => {
    const a = accounts.find((x) => x.id === v.incomeAccountId);
    const name = a ? a.name : 'Other Income';
    otherIncomeList[name] = round2((otherIncomeList[name] || 0) + num(v.amount));
  });
  const saleCharges = sumBy(filterV(vouchers, 'sale', from, to), (v) => v.otherCharges);
  if (saleCharges) otherIncomeList['Freight / Other charges collected'] = saleCharges;
  const roundOffs = sumBy(filterV(vouchers, ['sale'], from, to), (v) => v.roundOff) - sumBy(filterV(vouchers, ['purchase'], from, to), (v) => v.roundOff);
  if (roundOffs) otherIncomeList['Round off (net)'] = round2(roundOffs);
  const expenses = round2(Object.values(expenseList).reduce((a, b) => a + b, 0));
  const otherIncome = round2(Object.values(otherIncomeList).reduce((a, b) => a + b, 0));
  return {
    sales, salesRet, netSales, purchase, purRet, directExp, netPurchase, openingStock, closingStock, cogs,
    grossProfit, expenseList, expenses, otherIncomeList, otherIncome,
    netProfit: round2(grossProfit + otherIncome - expenses),
  };
}

/** GST summary for a period (taxable & tax by rate, separate out/in) */
export function gstSummary(vouchers, from, to) {
  const side = (types, neg) => {
    const res = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    filterV(vouchers, types, from, to).forEach((v) => {
      const s = neg.includes(v.type) ? -1 : 1;
      res.taxable += s * num(v.taxable); res.cgst += s * num(v.cgst); res.sgst += s * num(v.sgst); res.igst += s * num(v.igst);
    });
    Object.keys(res).forEach((k) => { res[k] = round2(res[k]); });
    res.tax = round2(res.cgst + res.sgst + res.igst);
    return res;
  };
  const out = side(['sale', 'sale_return'], ['sale_return']);
  const inp = side(['purchase', 'purchase_return'], ['purchase_return']);
  const expItc = sumBy(filterV(vouchers, 'expense', from, to), (v) => v.gstAmount);
  const itc = round2(inp.tax + expItc);
  return { out, inp, expItc, itc, payable: round2(out.tax - itc) };
}

export function hsnSummary(vouchers, items, types, from, to) {
  const map = {};
  filterV(vouchers, types, from, to).forEach((v) => {
    const sign = VTYPES[v.type].sign || 1;
    (v.lines || []).forEach((l) => {
      const hsn = l.hsn || (items.find((i) => i.id === l.itemId) || {}).hsn || 'NA';
      const key = hsn + '|' + l.gstRate;
      const m = map[key] || (map[key] = { hsn, rate: num(l.gstRate), unit: l.unit || '', qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 });
      const tax = num(l.tax);
      m.qty += sign * num(l.qty);
      m.taxable += sign * num(l.taxable);
      if (num(v.igst) > 0) m.igst += sign * tax; else { m.cgst += sign * tax / 2; m.sgst += sign * tax / 2; }
    });
  });
  return Object.values(map).map((m) => ({ ...m, qty: round2(m.qty), taxable: round2(m.taxable), igst: round2(m.igst), cgst: round2(m.cgst), sgst: round2(m.sgst), total: round2(m.taxable + m.igst + m.cgst + m.sgst) }));
}

/** Outstanding bill-wise for a party (FIFO adjustment) */
export function dueDays(dateStr) {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
}

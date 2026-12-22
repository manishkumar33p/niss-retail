import { useMemo, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { PageHead, Button, Card, Table, DateRange, Combo, Badge, Tabs } from '../components/ui.jsx';
import LedgerView, { partyKey } from '../components/Ledger.jsx';
import Icon from '../components/Icon.jsx';
import { money, amt, fmtDate, num, qtyFmt, toCSV, downloadFile, fyRange, today, round2 } from '../lib/format.js';
import { VTYPES, filterV, profitLoss, gstSummary, dueDays } from '../lib/books.js';
import { navigate, queryParams } from '../lib/router.js';

const REPORTS = [
  { id: 'daybook', label: 'Day Book', icon: 'calendar' },
  { id: 'sales', label: 'Sales Register', icon: 'file' },
  { id: 'purchase', label: 'Purchase Register', icon: 'bag' },
  { id: 'itemsales', label: 'Item-wise Sales & Profit', icon: 'box' },
  { id: 'outstanding', label: 'Outstanding (Lena/Dena)', icon: 'users' },
  { id: 'ledger', label: 'Party Ledger', icon: 'users' },
  { id: 'cashbook', label: 'Cash / Bank Book', icon: 'bank' },
  { id: 'expense', label: 'Expense Report', icon: 'wallet' },
  { id: 'pl', label: 'Profit & Loss', icon: 'chart' },
  { id: 'balance', label: 'Balance Sheet', icon: 'layers' },
];

const csvBtn = (name, rows, cols) => <Button variant="ghost" size="sm" icon="download" onClick={() => downloadFile(name + '.csv', toCSV(rows, cols), 'text/csv')}>Excel/CSV</Button>;
const printBtn = <Button variant="ghost" size="sm" icon="printer" onClick={() => window.print()}>Print</Button>;
const openV = (v) => (VTYPES[v.type].kind === 'invoice' ? navigate(`/voucher/${v.type}/${v.id}`) : navigate(`/list/${v.type}`));

function Register({ types, range, title }) {
  const { vouchers } = useData();
  const rows = filterV(vouchers, types, range.from, range.to).sort((a, b) => a.date.localeCompare(b.date));
  const sign = (v) => (VTYPES[v.type].sign || 1);
  const tot = (k) => round2(rows.reduce((a, v) => a + sign(v) * num(v[k]), 0));
  const cols = [
    { label: 'Date', get: (v) => fmtDate(v.date) }, { label: 'Type', get: (v) => VTYPES[v.type].short }, { label: 'No', key: 'number' }, { label: 'Party', key: 'partyName' }, { label: 'GSTIN', key: 'partyGstin' },
    { label: 'Taxable', get: (v) => sign(v) * num(v.taxable) }, { label: 'CGST', get: (v) => sign(v) * num(v.cgst) }, { label: 'SGST', get: (v) => sign(v) * num(v.sgst) }, { label: 'IGST', get: (v) => sign(v) * num(v.igst) }, { label: 'Total', get: (v) => sign(v) * num(v.total) },
  ];
  return (
    <Card title={title} pad={false} actions={<>{csvBtn(title, rows, cols)}{printBtn}</>}>
      <div className="summary-cards" style={{ padding: 14, marginBottom: 0 }}>
        <div className="sc"><span>Bills</span><b>{rows.length}</b></div>
        <div className="sc"><span>Taxable</span><b>{money(tot('taxable'))}</b></div>
        <div className="sc"><span>Total GST</span><b>{money(tot('tax'))}</b></div>
        <div className="sc"><span>Net Total</span><b>{money(tot('total'))}</b></div>
      </div>
      <Table rows={rows} onRowClick={openV} columns={[
        { label: 'Date', render: (v) => fmtDate(v.date) },
        { label: 'Type', render: (v) => <Badge tone={v.type.includes('return') ? 'red' : 'indigo'}>{VTYPES[v.type].short}</Badge> },
        { label: 'No.', key: 'number' },
        { label: 'Party', render: (v) => <div>{v.partyName}<div className="sub">{v.partyGstin}</div></div> },
        { label: 'Taxable', align: 'right', render: (v) => amt(sign(v) * v.taxable) },
        { label: 'CGST', align: 'right', render: (v) => amt(sign(v) * v.cgst) },
        { label: 'SGST', align: 'right', render: (v) => amt(sign(v) * v.sgst) },
        { label: 'IGST', align: 'right', render: (v) => amt(sign(v) * v.igst) },
        { label: 'Total', align: 'right', render: (v) => <b>{amt(sign(v) * v.total)}</b> },
      ]} footer={<tr><td colSpan={4}>Total</td><td className="ta-right">{amt(tot('taxable'))}</td><td className="ta-right">{amt(tot('cgst'))}</td><td className="ta-right">{amt(tot('sgst'))}</td><td className="ta-right">{amt(tot('igst'))}</td><td className="ta-right">{amt(tot('total'))}</td></tr>} />
    </Card>
  );
}

function DayBook({ range }) {
  const { vouchers } = useData();
  const rows = vouchers.filter((v) => !v.cancelled && (!range.from || v.date >= range.from) && (!range.to || v.date <= range.to)).sort((a, b) => a.date.localeCompare(b.date));
  const cols = [{ label: 'Date', get: (v) => fmtDate(v.date) }, { label: 'Type', get: (v) => VTYPES[v.type].short }, { label: 'No', key: 'number' }, { label: 'Party', get: (v) => v.partyName || v.narration || '' }, { label: 'Amount', get: (v) => v.total ?? v.amount ?? '' }];
  return (
    <Card title="Day Book" pad={false} actions={<>{csvBtn('daybook', rows, cols)}{printBtn}</>}>
      <Table rows={rows} onRowClick={openV} columns={[
        { label: 'Date', render: (v) => fmtDate(v.date) },
        { label: 'Type', render: (v) => <Badge tone={v.type === 'sale' ? 'indigo' : v.type === 'purchase' ? 'amber' : v.type === 'receipt' ? 'green' : 'gray'}>{VTYPES[v.type].short}</Badge> },
        { label: 'No.', key: 'number' },
        { label: 'Particulars', render: (v) => v.partyName || v.narration || '-' },
        { label: 'Mode', render: (v) => v.paymentMode || '' },
        { label: 'Amount', align: 'right', render: (v) => <b>{v.total != null || v.amount != null ? money(v.total ?? num(v.amount) + num(v.gstAmount)) : '-'}</b> },
      ]} />
    </Card>
  );
}

function ItemSales({ range }) {
  const { vouchers, items } = useData();
  const rows = useMemo(() => {
    const map = {};
    filterV(vouchers, ['sale', 'sale_return'], range.from, range.to).forEach((v) => {
      const s = v.type === 'sale_return' ? -1 : 1;
      (v.lines || []).forEach((l) => {
        const k = l.itemId || l.name;
        const it = items.find((i) => i.id === l.itemId) || {};
        const m = map[k] || (map[k] = { id: k, name: l.name, unit: l.unit, qty: 0, taxable: 0, amount: 0, cost: 0 });
        m.qty += s * num(l.qty); m.taxable += s * num(l.taxable); m.amount += s * num(l.amount); m.cost += s * num(l.qty) * num(it.purchasePrice);
      });
    });
    return Object.values(map).map((m) => ({ ...m, profit: round2(m.taxable - m.cost), margin: m.taxable ? round2(((m.taxable - m.cost) / m.taxable) * 100) : 0 })).sort((a, b) => b.amount - a.amount);
  }, [vouchers, items, range]);
  const tot = (k) => round2(rows.reduce((a, r) => a + r[k], 0));
  const cols = [{ label: 'Item', key: 'name' }, { label: 'Qty', key: 'qty' }, { label: 'Taxable', key: 'taxable' }, { label: 'Amount', key: 'amount' }, { label: 'Cost', key: 'cost' }, { label: 'Profit', key: 'profit' }, { label: 'Margin %', key: 'margin' }];
  return (
    <Card title="Item-wise Sales & Profit" pad={false} actions={<>{csvBtn('item-sales', rows, cols)}{printBtn}</>}>
      <Table rows={rows} columns={[
        { label: 'Item', render: (r) => <b>{r.name}</b> },
        { label: 'Qty Sold', align: 'right', render: (r) => `${qtyFmt(r.qty)} ${r.unit || ''}` },
        { label: 'Taxable', align: 'right', render: (r) => amt(r.taxable) },
        { label: 'With GST', align: 'right', render: (r) => amt(r.amount) },
        { label: 'Cost (approx)', align: 'right', render: (r) => amt(r.cost) },
        { label: 'Profit', align: 'right', render: (r) => <b className={r.profit >= 0 ? 'green' : 'red'}>{amt(r.profit)}</b> },
        { label: 'Margin', align: 'right', render: (r) => r.margin + '%' },
      ]} footer={<tr><td>Total</td><td /><td className="ta-right">{amt(tot('taxable'))}</td><td className="ta-right">{amt(tot('amount'))}</td><td className="ta-right">{amt(tot('cost'))}</td><td className="ta-right">{amt(tot('profit'))}</td><td /></tr>} />
      <p className="sub" style={{ padding: '0 14px 14px' }}>Cost = item ka current purchase price × qty (approx profit).</p>
    </Card>
  );
}

function Outstanding({ side: initial }) {
  const { parties, balances, vouchers, settings } = useData();
  const [side, setSide] = useState(initial || 'recv');
  const lastDate = (pid) => { const v = vouchers.find((x) => x.partyId === pid); return v ? v.date : ''; };
  const oldestUnpaid = (pid) => {
    const bills = vouchers.filter((v) => v.partyId === pid && v.type === (side === 'recv' ? 'sale' : 'purchase') && num(v.total) - num(v.paid) > 0.5);
    return bills.length ? bills[bills.length - 1].date : '';
  };
  const rows = parties.filter((p) => (side === 'recv' ? (balances[p.id] || 0) > 0.5 : (balances[p.id] || 0) < -0.5))
    .map((p) => ({ ...p, bal: Math.abs(balances[p.id]), last: lastDate(p.id), oldest: oldestUnpaid(p.id) }))
    .sort((a, b) => b.bal - a.bal);
  const total = rows.reduce((a, r) => a + r.bal, 0);
  const cols = [{ label: 'Party', key: 'name' }, { label: 'Mobile', key: 'phone' }, { label: 'Balance', key: 'bal' }, { label: 'Last Txn', get: (r) => fmtDate(r.last) }];
  return (
    <Card pad={false} title={<Tabs value={side} onChange={setSide} tabs={[{ value: 'recv', label: 'Receivable (Lena hai)' }, { value: 'pay', label: 'Payable (Dena hai)' }]} />}
      actions={<>{csvBtn('outstanding-' + side, rows, cols)}{printBtn}</>}>
      <Table rows={rows} columns={[
        { label: 'Party', render: (r) => <div><b>{r.name}</b><div className="sub">{r.phone}</div></div> },
        { label: 'Last Transaction', render: (r) => fmtDate(r.last) },
        { label: 'Oldest Unpaid Bill', render: (r) => r.oldest ? <span>{fmtDate(r.oldest)} <Badge tone={dueDays(r.oldest) > (num(r.creditDays) || 30) ? 'red' : 'amber'}>{dueDays(r.oldest)} din</Badge></span> : '-' },
        { label: 'Amount', align: 'right', render: (r) => <b className={side === 'recv' ? 'green' : 'red'}>{money(r.bal)}</b> },
        { label: '', align: 'right', render: (r) => side === 'recv' && r.phone ? <a className="btn btn-wa btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/${String(r.phone).replace(/\D/g, '').length === 10 ? '91' + String(r.phone).replace(/\D/g, '') : String(r.phone).replace(/\D/g, '')}?text=${encodeURIComponent(`Namaste ${r.name} ji, ${settings.companyName} ki taraf se reminder: aapka ${money(r.bal)} baaki hai. Kripya payment karein.${settings.upiId ? ' UPI: ' + settings.upiId : ''} Dhanyavaad`)}`}><Icon name="message" size={14} />Reminder</a> : null },
      ]} footer={<tr><td colSpan={3}>Total ({rows.length} parties)</td><td className="ta-right">{money(total)}</td><td /></tr>} />
    </Card>
  );
}

function PartyLedgerReport() {
  const { parties } = useData();
  const [pid, setPid] = useState('');
  const p = parties.find((x) => x.id === pid);
  return (
    <Card title="Party Ledger" actions={<div style={{ width: 300 }}><Combo items={parties} value={pid} onSelect={(x) => setPid(x.id)} getLabel={(x) => x.name} getSub={(x) => x.phone} placeholder="Party chunein" /></div>}>
      {p ? <LedgerView key={p.id} {...partyKey(p)} /> : <p className="muted">Upar se party chunein.</p>}
    </Card>
  );
}

function CashBook() {
  const { accounts } = useData();
  const list = accounts.filter((a) => a.group === 'cash' || a.group === 'bank');
  const [aid, setAid] = useState(list[0] ? list[0].id : '');
  const a = list.find((x) => x.id === aid);
  return (
    <Card title="Cash / Bank Book" actions={<Tabs value={aid} onChange={setAid} tabs={list.map((x) => ({ value: x.id, label: x.name }))} />}>
      {a && <LedgerView key={a.id} ledgerKey={'acc:' + a.id} opening={num(a.openingBalance)} title={a.name} />}
    </Card>
  );
}

function ExpenseReport({ range }) {
  const { vouchers, accounts } = useData();
  const rows = filterV(vouchers, 'expense', range.from, range.to);
  const byHead = {};
  rows.forEach((v) => { const n = (accounts.find((a) => a.id === v.expenseAccountId) || {}).name || 'Misc'; byHead[n] = (byHead[n] || 0) + num(v.amount); });
  const heads = Object.entries(byHead).map(([name, total]) => ({ id: name, name, total })).sort((a, b) => b.total - a.total);
  const total = heads.reduce((a, h) => a + h.total, 0);
  return (
    <Card title="Expense Report (head-wise)" pad={false} actions={<>{csvBtn('expenses', heads, [{ label: 'Head', key: 'name' }, { label: 'Total', key: 'total' }])}{printBtn}</>}>
      <Table rows={heads} columns={[
        { label: 'Expense Head', render: (h) => <b>{h.name}</b> },
        { label: 'Share', render: (h) => <div style={{ background: '#eef2ff', borderRadius: 6, height: 8, width: 160 }}><div style={{ width: `${(h.total / (total || 1)) * 100}%`, background: 'var(--primary)', height: 8, borderRadius: 6 }} /></div> },
        { label: 'Amount', align: 'right', render: (h) => <b>{money(h.total)}</b> },
      ]} footer={<tr><td colSpan={2}>Total</td><td className="ta-right">{money(total)}</td></tr>} />
    </Card>
  );
}

function PL({ range }) {
  const { items, accounts, vouchers } = useData();
  const r = profitLoss(items, accounts, vouchers, range.from, range.to);
  const Row = ({ l, v, cls = '' }) => <div className={'pl-row ' + cls}><span>{l}</span><span>{amt(v)}</span></div>;
  const leftTotal = r.openingStock + r.netPurchase + Math.max(0, r.grossProfit);
  const rightTotal = r.netSales + r.closingStock + Math.max(0, -r.grossProfit);
  return (
    <Card title={`Profit & Loss ${range.from ? `(${fmtDate(range.from)} – ${fmtDate(range.to)})` : ''}`} actions={printBtn}>
      <div className="summary-cards">
        <div className="sc"><span>Net Sales</span><b>{money(r.netSales)}</b></div>
        <div className="sc"><span>Gross Profit</span><b className={r.grossProfit >= 0 ? 'green' : 'red'}>{money(r.grossProfit)}</b></div>
        <div className="sc"><span>Expenses</span><b className="red">{money(r.expenses)}</b></div>
        <div className="sc"><span>Net Profit</span><b className={r.netProfit >= 0 ? 'green' : 'red'}>{money(r.netProfit)}</b></div>
      </div>
      <h4 style={{ margin: '6px 0 10px' }}>Trading Account</h4>
      <div className="pl">
        <div>
          <h4>Debit (Dr)</h4>
          <Row l="Opening Stock" v={r.openingStock} />
          <Row l="Purchases" v={r.purchase} />
          {r.purRet > 0 && <Row l="Less: Purchase Return" v={-r.purRet} cls="sub" />}
          {r.directExp > 0 && <Row l="Freight on purchase" v={r.directExp} cls="sub" />}
          {r.grossProfit >= 0 && <Row l="Gross Profit c/o" v={r.grossProfit} cls="hl" />}
          <Row l="Total" v={leftTotal} cls="total" />
        </div>
        <div>
          <h4>Credit (Cr)</h4>
          <Row l="Sales" v={r.sales} />
          {r.salesRet > 0 && <Row l="Less: Sales Return" v={-r.salesRet} cls="sub" />}
          <Row l="Closing Stock" v={r.closingStock} />
          {r.grossProfit < 0 && <Row l="Gross Loss c/o" v={-r.grossProfit} cls="hl neg" />}
          <Row l="Total" v={rightTotal} cls="total" />
        </div>
      </div>
      <h4 style={{ margin: '18px 0 10px' }}>Profit & Loss Account</h4>
      <div className="pl">
        <div>
          <h4>Expenses</h4>
          {r.grossProfit < 0 && <Row l="Gross Loss b/f" v={-r.grossProfit} />}
          {Object.entries(r.expenseList).map(([k, v]) => <Row key={k} l={k} v={v} />)}
          {r.netProfit >= 0 && <Row l="Net Profit" v={r.netProfit} cls="hl" />}
        </div>
        <div>
          <h4>Income</h4>
          {r.grossProfit >= 0 && <Row l="Gross Profit b/f" v={r.grossProfit} />}
          {Object.entries(r.otherIncomeList).map(([k, v]) => <Row key={k} l={k} v={v} />)}
          {r.netProfit < 0 && <Row l="Net Loss" v={-r.netProfit} cls="hl neg" />}
        </div>
      </div>
      <p className="sub mt">Stock valuation purchase price par hai. Sab amounts GST ke bina (taxable value).</p>
    </Card>
  );
}

function BalanceSheet({ range }) {
  const { items, accounts, vouchers, parties, accBalances, balances } = useData();
  const to = range.to || today();
  const pl = profitLoss(items, accounts, vouchers, range.from || fyRange(to).from, to);
  const recv = Object.values(balances).filter((b) => b > 0).reduce((a, b) => a + b, 0);
  const pay = -Object.values(balances).filter((b) => b < 0).reduce((a, b) => a + b, 0);
  const cash = accounts.filter((a) => a.group === 'cash').reduce((s, a) => s + (accBalances[a.id] || 0), 0);
  const bank = accounts.filter((a) => a.group === 'bank').reduce((s, a) => s + (accBalances[a.id] || 0), 0);
  const assetsAcc = accounts.filter((a) => a.group === 'asset').reduce((s, a) => s + (accBalances[a.id] || 0), 0);
  const loans = -accounts.filter((a) => a.group === 'loan').reduce((s, a) => s + (accBalances[a.id] || 0), 0);
  const capitalAcc = -accounts.filter((a) => a.group === 'capital').reduce((s, a) => s + (accBalances[a.id] || 0), 0);
  const gst = gstSummary(vouchers, '', to);
  const stockV = pl.closingStock;
  const assets = round2(cash + bank + recv + stockV + assetsAcc + Math.max(0, -gst.payable));
  const liabNoCap = round2(pay + loans + Math.max(0, gst.payable));
  const capital = round2(assets - liabNoCap);
  const Row = ({ l, v, cls = '' }) => <div className={'pl-row ' + cls}><span>{l}</span><span>{amt(v)}</span></div>;
  return (
    <Card title={`Balance Sheet (as on ${fmtDate(to)})`} actions={printBtn}>
      <div className="pl">
        <div>
          <h4>Liabilities</h4>
          <Row l="Capital & Reserves (balancing)" v={capital} />
          <Row l={`Incl. profit this period`} v={pl.netProfit} cls="sub" />
          {capitalAcc !== 0 && <Row l="Capital account entries" v={capitalAcc} cls="sub" />}
          <Row l={`Sundry Creditors (${parties.filter((p) => balances[p.id] < 0).length})`} v={pay} />
          {loans > 0 && <Row l="Loans" v={loans} />}
          {gst.payable > 0 && <Row l="GST Payable" v={gst.payable} />}
          <Row l="Total" v={capital + liabNoCap} cls="total" />
        </div>
        <div>
          <h4>Assets</h4>
          <Row l="Closing Stock" v={stockV} />
          <Row l={`Sundry Debtors (${parties.filter((p) => balances[p.id] > 0).length})`} v={recv} />
          <Row l="Cash in Hand" v={cash} />
          <Row l="Bank Balance" v={bank} />
          {assetsAcc !== 0 && <Row l="Fixed Assets" v={assetsAcc} />}
          {gst.payable < 0 && <Row l="GST Input Credit" v={-gst.payable} />}
          <Row l="Total" v={assets} cls="total" />
        </div>
      </div>
      <p className="sub mt">Simplified balance sheet – capital ko balancing figure ki tarah dikhaya gaya hai. Final accounts ke liye apne CA se verify karein.</p>
    </Card>
  );
}

export default function Reports({ path }) {
  const report = path.split('?')[0].split('/')[2] || 'daybook';
  const qp = queryParams(path);
  const fy = fyRange(today());
  const [range, setRange] = useState({ from: report === 'daybook' ? today() : fy.from, to: report === 'daybook' ? today() : fy.to });
  const needsRange = ['daybook', 'sales', 'purchase', 'itemsales', 'expense', 'pl', 'balance'].includes(report);
  const cur = REPORTS.find((r) => r.id === report) || REPORTS[0];
  return (
    <div>
      <PageHead title="Reports" sub={cur.label}>{needsRange && <DateRange {...range} onChange={setRange} />}</PageHead>
      <div className="report-nav no-print">
        {REPORTS.map((r) => <button key={r.id} className={'rcard ' + (r.id === cur.id ? 'active' : '')} onClick={() => navigate('/reports/' + r.id)}><Icon name={r.icon} />{r.label}</button>)}
      </div>
      {cur.id === 'daybook' && <DayBook range={range} />}
      {cur.id === 'sales' && <Register types={['sale', 'sale_return']} range={range} title="Sales Register" />}
      {cur.id === 'purchase' && <Register types={['purchase', 'purchase_return']} range={range} title="Purchase Register" />}
      {cur.id === 'itemsales' && <ItemSales range={range} />}
      {cur.id === 'outstanding' && <Outstanding side={qp.side === 'pay' ? 'pay' : 'recv'} />}
      {cur.id === 'ledger' && <PartyLedgerReport />}
      {cur.id === 'cashbook' && <CashBook />}
      {cur.id === 'expense' && <ExpenseReport range={range} />}
      {cur.id === 'pl' && <PL range={range} />}
      {cur.id === 'balance' && <BalanceSheet range={range} />}
    </div>
  );
}

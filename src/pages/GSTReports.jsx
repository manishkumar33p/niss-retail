import { useMemo, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { PageHead, Button, Card, Table, Tabs, Input, Badge } from '../components/ui.jsx';
import { amt, money, fmtDate, num, round2, toCSV, downloadFile, today, monthRange } from '../lib/format.js';
import { filterV, gstSummary, hsnSummary } from '../lib/books.js';
import { stateName } from '../lib/gst.js';

const B2CL_LIMIT = 100000; // inter-state B2C invoice > ₹1 lakh

export default function GSTReports() {
  const { vouchers, items, settings } = useData();
  const [month, setMonth] = useState(today().slice(0, 7));
  const [tab, setTab] = useState('gstr1');
  const [sec, setSec] = useState('b2b');
  const { from, to } = monthRange(month);

  const d = useMemo(() => {
    const sales = filterV(vouchers, 'sale', from, to);
    const b2b = sales.filter((v) => v.partyGstin);
    const b2c = sales.filter((v) => !v.partyGstin);
    const b2cl = b2c.filter((v) => v.interState && num(v.total) > B2CL_LIMIT);
    const b2csSrc = b2c.filter((v) => !b2cl.includes(v));
    const b2csMap = {};
    b2csSrc.forEach((v) => (v.rateWise || []).forEach((r) => {
      const k = v.partyState + '|' + r.rate;
      const m = b2csMap[k] || (b2csMap[k] = { id: k, pos: v.partyState, rate: r.rate, taxable: 0, igst: 0, cgst: 0, sgst: 0, type: v.interState ? 'Inter' : 'Intra' });
      m.taxable += r.taxable;
      if (v.interState) m.igst += r.tax; else { m.cgst += r.tax / 2; m.sgst += r.tax / 2; }
    }));
    const b2cs = Object.values(b2csMap).map((m) => ({ ...m, taxable: round2(m.taxable), igst: round2(m.igst), cgst: round2(m.cgst), sgst: round2(m.sgst) }));
    const cdn = filterV(vouchers, ['sale_return'], from, to);
    const hsn = hsnSummary(vouchers, items, ['sale', 'sale_return'], from, to);
    const purchases = filterV(vouchers, ['purchase', 'purchase_return'], from, to);
    const sum = gstSummary(vouchers, from, to);
    return { b2b, b2cl, b2cs, cdn, hsn, purchases, sum };
  }, [vouchers, items, from, to]);

  const invCols = [
    { label: 'GSTIN', key: 'partyGstin' }, { label: 'Party', key: 'partyName' }, { label: 'Invoice No', key: 'number' }, { label: 'Date', get: (v) => fmtDate(v.date) },
    { label: 'Invoice Value', key: 'total' }, { label: 'Place of Supply', get: (v) => `${v.partyState}-${stateName(v.partyState)}` }, { label: 'Taxable', key: 'taxable' },
    { label: 'IGST', key: 'igst' }, { label: 'CGST', key: 'cgst' }, { label: 'SGST', key: 'sgst' },
  ];
  const invTable = (rows) => (
    <Table rows={rows} columns={[
      { label: 'GSTIN', render: (v) => v.partyGstin || '-' }, { label: 'Party', key: 'partyName' }, { label: 'Inv No.', key: 'number' }, { label: 'Date', render: (v) => fmtDate(v.date) },
      { label: 'POS', render: (v) => v.partyState }, { label: 'Taxable', align: 'right', render: (v) => amt(v.taxable) },
      { label: 'IGST', align: 'right', render: (v) => amt(v.igst) }, { label: 'CGST', align: 'right', render: (v) => amt(v.cgst) }, { label: 'SGST', align: 'right', render: (v) => amt(v.sgst) },
      { label: 'Value', align: 'right', render: (v) => <b>{amt(v.total)}</b> },
    ]} footer={<tr><td colSpan={5}>Total ({rows.length})</td>{['taxable', 'igst', 'cgst', 'sgst', 'total'].map((k) => <td key={k} className="ta-right">{amt(rows.reduce((a, v) => a + num(v[k]), 0))}</td>)}</tr>} />
  );
  const sections = {
    b2b: { label: `B2B (${d.b2b.length})`, rows: d.b2b, cols: invCols, view: () => invTable(d.b2b) },
    b2cl: { label: `B2C Large (${d.b2cl.length})`, rows: d.b2cl, cols: invCols, view: () => invTable(d.b2cl) },
    b2cs: {
      label: `B2C Small (${d.b2cs.length})`, rows: d.b2cs,
      cols: [{ label: 'Type', key: 'type' }, { label: 'Place of Supply', get: (r) => `${r.pos}-${stateName(r.pos)}` }, { label: 'Rate', key: 'rate' }, { label: 'Taxable', key: 'taxable' }, { label: 'IGST', key: 'igst' }, { label: 'CGST', key: 'cgst' }, { label: 'SGST', key: 'sgst' }],
      view: () => <Table rows={d.b2cs} columns={[
        { label: 'Type', render: (r) => <Badge tone={r.type === 'Inter' ? 'amber' : 'indigo'}>{r.type}</Badge> }, { label: 'Place of Supply', render: (r) => `${r.pos} - ${stateName(r.pos)}` }, { label: 'Rate', render: (r) => r.rate + '%' },
        { label: 'Taxable', align: 'right', render: (r) => amt(r.taxable) }, { label: 'IGST', align: 'right', render: (r) => amt(r.igst) }, { label: 'CGST', align: 'right', render: (r) => amt(r.cgst) }, { label: 'SGST', align: 'right', render: (r) => amt(r.sgst) },
      ]} />,
    },
    cdnr: { label: `Credit Notes (${d.cdn.length})`, rows: d.cdn, cols: [...invCols, { label: 'Original Inv', key: 'refNo' }], view: () => invTable(d.cdn) },
    hsn: {
      label: `HSN Summary (${d.hsn.length})`, rows: d.hsn,
      cols: [{ label: 'HSN', key: 'hsn' }, { label: 'UQC', key: 'unit' }, { label: 'Total Qty', key: 'qty' }, { label: 'Rate', key: 'rate' }, { label: 'Taxable', key: 'taxable' }, { label: 'IGST', key: 'igst' }, { label: 'CGST', key: 'cgst' }, { label: 'SGST', key: 'sgst' }, { label: 'Total Value', key: 'total' }],
      view: () => <Table rows={d.hsn} rowKey={(r) => r.hsn + r.rate} columns={[
        { label: 'HSN', render: (r) => <b>{r.hsn}</b> }, { label: 'UQC', key: 'unit' }, { label: 'Qty', align: 'right', key: 'qty' }, { label: 'Rate', render: (r) => r.rate + '%' },
        { label: 'Taxable', align: 'right', render: (r) => amt(r.taxable) }, { label: 'IGST', align: 'right', render: (r) => amt(r.igst) }, { label: 'CGST', align: 'right', render: (r) => amt(r.cgst) }, { label: 'SGST', align: 'right', render: (r) => amt(r.sgst) }, { label: 'Total', align: 'right', render: (r) => <b>{amt(r.total)}</b> },
      ]} />,
    },
  };
  const s = d.sum;
  const cur = sections[sec];

  return (
    <div>
      <PageHead title="GST Reports" sub={`${settings.gstin ? 'GSTIN ' + settings.gstin : 'GSTIN Settings me daalein'} · Period: ${month}`}>
        <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
      </PageHead>
      <div className="summary-cards">
        <div className="sc"><span>Output GST (Sales)</span><b>{money(s.out.tax)}</b></div>
        <div className="sc"><span>Input GST (ITC)</span><b>{money(s.itc)}</b></div>
        <div className="sc"><span>{s.payable >= 0 ? 'GST Payable (Cash)' : 'Excess ITC (carry fwd)'}</span><b className={s.payable >= 0 ? 'red' : 'green'}>{money(Math.abs(s.payable))}</b></div>
        <div className="sc"><span>Taxable Sales</span><b>{money(s.out.taxable)}</b></div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'gstr1', label: 'GSTR-1 (Sales)' }, { value: 'gstr3b', label: 'GSTR-3B Summary' }, { value: 'itc', label: 'Purchase / ITC Register' }]} />

      {tab === 'gstr1' && (
        <Card pad={false} title={<Tabs value={sec} onChange={setSec} tabs={Object.entries(sections).map(([k, v]) => ({ value: k, label: v.label }))} />}
          actions={<Button variant="ghost" size="sm" icon="download" onClick={() => downloadFile(`GSTR1-${sec}-${month}.csv`, toCSV(cur.rows, cur.cols), 'text/csv')}>CSV</Button>}>
          {cur.view()}
        </Card>
      )}

      {tab === 'gstr3b' && (
        <Card title={`GSTR-3B Summary – ${month}`} actions={<Button variant="ghost" size="sm" icon="printer" onClick={() => window.print()}>Print</Button>}>
          <Table rowKey={(r) => r.label} rows={[
            { label: '3.1 (a) Outward taxable supplies', ...s.out },
            { label: '4 (A) ITC – Inward supplies (purchases)', ...s.inp },
            { label: '4 (A) ITC – Expenses with GST', taxable: '', igst: '', cgst: '', sgst: '', tax: s.expItc },
          ]} columns={[
            { label: 'Nature of Supply', render: (r) => <b>{r.label}</b> },
            { label: 'Taxable', align: 'right', render: (r) => (r.taxable === '' ? '' : amt(r.taxable)) },
            { label: 'IGST', align: 'right', render: (r) => (r.igst === '' ? '' : amt(r.igst)) },
            { label: 'CGST', align: 'right', render: (r) => (r.cgst === '' ? '' : amt(r.cgst)) },
            { label: 'SGST', align: 'right', render: (r) => (r.sgst === '' ? '' : amt(r.sgst)) },
            { label: 'Total Tax', align: 'right', render: (r) => <b>{amt(r.tax)}</b> },
          ]} footer={<tr><td colSpan={5}>Net GST {s.payable >= 0 ? 'Payable' : 'Credit'}</td><td className="ta-right">{amt(Math.abs(s.payable))}</td></tr>} />
          <div className="alert alert-info mt">Ye summary aapke books ke hisaab se hai. Filing se pehle GST portal par GSTR-2B se ITC match karein aur apne CA se verify karein.</div>
        </Card>
      )}

      {tab === 'itc' && (
        <Card title="Purchase / ITC Register" pad={false} actions={<Button variant="ghost" size="sm" icon="download" onClick={() => downloadFile(`ITC-${month}.csv`, toCSV(d.purchases, [...invCols, { label: 'Supplier Bill No', key: 'refNo' }]), 'text/csv')}>CSV</Button>}>
          {invTable(d.purchases)}
        </Card>
      )}
    </div>
  );
}

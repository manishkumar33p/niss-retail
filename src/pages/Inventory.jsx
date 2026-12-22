import { useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { PageHead, Button, Card, Table, SearchBox, Badge, Modal, Input, Combo, useToast, Tabs, Stat } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { money, qtyFmt, today, fmtDate, num, toCSV, downloadFile } from '../lib/format.js';
import { stockValue, VTYPES } from '../lib/books.js';

export default function Inventory() {
  const { items, stock, vouchers, save, number, remove } = useData();
  const { toast, confirm } = useToast();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const [adj, setAdj] = useState(null);
  const [hist, setHist] = useState(null);

  const ql = q.toLowerCase();
  const rows = items.filter((i) => {
    const s = stock[i.id] || 0;
    if (tab === 'low' && !(num(i.minStock) > 0 && s <= num(i.minStock))) return false;
    if (tab === 'out' && s > 0) return false;
    return !ql || i.name.toLowerCase().includes(ql) || (i.barcode || '').includes(ql);
  });
  const lowCount = items.filter((i) => num(i.minStock) > 0 && (stock[i.id] || 0) <= num(i.minStock)).length;
  const outCount = items.filter((i) => (stock[i.id] || 0) <= 0).length;
  const adjustments = vouchers.filter((v) => v.type === 'stock_adjust');

  const saveAdj = async (e) => {
    e.preventDefault();
    const lines = adj.lines.filter((l) => l.itemId && num(l.qty));
    if (!lines.length) { toast('Kam se kam ek item daalein', 'error'); return; }
    await save('vouchers', { type: 'stock_adjust', date: adj.date, number: number('stock_adjust', adj.date), narration: adj.narration, lines: lines.map((l) => ({ ...l, qty: (l.mode === 'out' ? -1 : 1) * Math.abs(num(l.qty)) })) });
    toast('Stock adjust ho gaya');
    setAdj(null);
  };
  const itemHistory = (item) => {
    const out = [];
    [...vouchers].reverse().forEach((v) => {
      const t = VTYPES[v.type];
      (v.lines || []).filter((l) => l.itemId === item.id).forEach((l) => {
        const sign = t.kind === 'stock' ? 1 : t.stock;
        if (!sign) return;
        out.push({ id: v.id + l.itemId + out.length, date: v.date, type: t.short, number: v.number, party: v.partyName || v.narration || '', inQty: sign * num(l.qty) > 0 ? Math.abs(num(l.qty)) : 0, outQty: sign * num(l.qty) < 0 ? Math.abs(num(l.qty)) : 0, rate: l.rate });
      });
    });
    let run = num(item.openingStock);
    out.forEach((r) => { run += r.inQty - r.outQty; r.bal = run; });
    return out.reverse();
  };
  const exportCsv = () => downloadFile('stock-summary.csv', toCSV(rows, [
    { label: 'Item', key: 'name' }, { label: 'Unit', key: 'unit' }, { label: 'Stock', get: (i) => stock[i.id] || 0 },
    { label: 'Purchase Price', key: 'purchasePrice' }, { label: 'Value', get: (i) => Math.max(0, stock[i.id] || 0) * num(i.purchasePrice) },
  ]), 'text/csv');

  return (
    <div>
      <PageHead title="Stock / Inventory" sub="Stock summary, low stock alert, stock adjustment">
        <Button variant="ghost" icon="download" onClick={exportCsv}>Export</Button>
        <Button icon="plus" onClick={() => setAdj({ date: today(), narration: '', lines: [{ itemId: '', qty: '', mode: 'in' }] })}>Stock Adjustment</Button>
      </PageHead>
      <div className="stats">
        <Stat label="Total Items" value={items.length} icon="box" tone="indigo" />
        <Stat label="Stock Value (purchase rate)" value={money(stockValue(items, stock))} icon="rupee" tone="green" />
        <Stat label="Low Stock" value={lowCount} icon="alert" tone="amber" onClick={() => setTab('low')} />
        <Stat label="Out of Stock" value={outCount} icon="x" tone="red" onClick={() => setTab('out')} />
      </div>
      <Card pad={false} title={<Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'Sab Items' }, { value: 'low', label: `Low Stock (${lowCount})` }, { value: 'out', label: `Out of Stock (${outCount})` }]} />}
        actions={<SearchBox value={q} onChange={setQ} placeholder="Item search…" />}>
        <Table rows={rows} onRowClick={(i) => setHist(i)} columns={[
          { label: 'Item', render: (i) => <div><b>{i.name}</b><div className="sub">{i.category}</div></div> },
          { label: 'Opening', align: 'right', render: (i) => qtyFmt(i.openingStock) },
          { label: 'Current Stock', align: 'right', render: (i) => { const s = stock[i.id] || 0; return <Badge tone={s <= 0 ? 'red' : num(i.minStock) && s <= num(i.minStock) ? 'amber' : 'green'}>{qtyFmt(s)} {i.unit}</Badge>; } },
          { label: 'Min', align: 'right', render: (i) => qtyFmt(i.minStock) },
          { label: 'Rate', align: 'right', render: (i) => money(i.purchasePrice) },
          { label: 'Value', align: 'right', render: (i) => <b>{money(Math.max(0, stock[i.id] || 0) * num(i.purchasePrice))}</b> },
        ]} />
      </Card>
      {adjustments.length > 0 && (
        <Card title="Stock Adjustments" pad={false} className="mt">
          <Table rows={adjustments} columns={[
            { label: 'Date', render: (v) => fmtDate(v.date) }, { label: 'No.', key: 'number' }, { label: 'Narration', key: 'narration' },
            { label: 'Items', render: (v) => v.lines.map((l) => `${(items.find((i) => i.id === l.itemId) || {}).name || '?'} (${l.qty > 0 ? '+' : ''}${l.qty})`).join(', ') },
            { label: '', align: 'right', render: (v) => <button className="icon-btn danger" onClick={async () => { if (await confirm('Ye adjustment delete karein?')) remove('vouchers', v.id); }}><Icon name="trash" size={16} /></button> },
          ]} />
        </Card>
      )}
      {adj && (
        <Modal open wide title="Stock Adjustment (damage, gift, physical count fark)" onClose={() => setAdj(null)}
          footer={<><Button variant="ghost" onClick={() => setAdj(null)}>Cancel</Button><Button type="submit" form="adj-form">Save</Button></>}>
          <form id="adj-form" onSubmit={saveAdj}>
            <div className="grid g2 mb">
              <Input label="Date" type="date" value={adj.date} onChange={(e) => setAdj({ ...adj, date: e.target.value })} />
              <Input label="Reason / Narration" value={adj.narration} onChange={(e) => setAdj({ ...adj, narration: e.target.value })} placeholder="e.g. Damaged goods" />
            </div>
            <table className="lines-table">
              <thead><tr><th>Item</th><th>In / Out</th><th>Qty</th><th>Current</th><th /></tr></thead>
              <tbody>
                {adj.lines.map((l, idx) => {
                  const upd = (patch) => setAdj({ ...adj, lines: adj.lines.map((x, i) => (i === idx ? { ...x, ...patch } : x)) });
                  return (
                    <tr key={idx}>
                      <td style={{ minWidth: 240 }}><Combo items={items} value={l.itemId} onSelect={(i) => upd({ itemId: i.id })} getLabel={(i) => i.name} getSub={(i) => `Stock ${qtyFmt(stock[i.id] || 0)}`} placeholder="Item chunein" /></td>
                      <td><select className="input" value={l.mode} onChange={(e) => upd({ mode: e.target.value })}><option value="in">+ Badhayein (In)</option><option value="out">− Ghatayein (Out)</option></select></td>
                      <td><input className="input num" type="number" step="0.01" value={l.qty} onChange={(e) => upd({ qty: e.target.value })} style={{ width: 90 }} /></td>
                      <td className="line-amt">{l.itemId ? qtyFmt(stock[l.itemId] || 0) : '-'}</td>
                      <td><button type="button" className="icon-btn danger" onClick={() => setAdj({ ...adj, lines: adj.lines.filter((_, i) => i !== idx) })}><Icon name="trash" size={15} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Button type="button" variant="soft" size="sm" icon="plus" className="mt" onClick={() => setAdj({ ...adj, lines: [...adj.lines, { itemId: '', qty: '', mode: 'in' }] })}>Line add</Button>
          </form>
        </Modal>
      )}
      {hist && (
        <Modal open wide title={`Item Ledger: ${hist.name}`} onClose={() => setHist(null)}>
          <Table rows={itemHistory(hist)} empty="Koi movement nahi" columns={[
            { label: 'Date', render: (r) => fmtDate(r.date) }, { label: 'Type', key: 'type' }, { label: 'No.', key: 'number' }, { label: 'Party', key: 'party' },
            { label: 'In', align: 'right', render: (r) => r.inQty ? <span className="green">{qtyFmt(r.inQty)}</span> : '' },
            { label: 'Out', align: 'right', render: (r) => r.outQty ? <span className="red">{qtyFmt(r.outQty)}</span> : '' },
            { label: 'Balance', align: 'right', render: (r) => <b>{qtyFmt(r.bal)}</b> },
          ]} />
          <p className="sub mt">Opening stock: {qtyFmt(hist.openingStock)} {hist.unit}</p>
        </Modal>
      )}
    </div>
  );
}

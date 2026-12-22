import { useState, useRef } from 'react';
import { useData } from '../context/DataContext.jsx';
import { PageHead, Button, Card, Table, SearchBox, Badge, useToast, Empty, Modal } from '../components/ui.jsx';
import { ItemForm } from '../components/Forms.jsx';
import Icon from '../components/Icon.jsx';
import { money, qtyFmt, toCSV, downloadFile, uid } from '../lib/format.js';

const COLS = [
  { label: 'Name', key: 'name' }, { label: 'Barcode', key: 'barcode' }, { label: 'HSN', key: 'hsn' }, { label: 'Unit', key: 'unit' },
  { label: 'Category', key: 'category' }, { label: 'GST %', key: 'gstRate' }, { label: 'Sale Price', key: 'salePrice' },
  { label: 'Purchase Price', key: 'purchasePrice' }, { label: 'MRP', key: 'mrp' }, { label: 'Opening Stock', key: 'openingStock' }, { label: 'Min Stock', key: 'minStock' },
];

function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export default function Items() {
  const { items, stock, remove, vouchers, backend, tenantId } = useData();
  const { toast, confirm } = useToast();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [edit, setEdit] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const fileRef = useRef(null);

  const cats = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const ql = q.toLowerCase();
  const rows = items.filter((i) => (!cat || i.category === cat) && (!ql || i.name.toLowerCase().includes(ql) || (i.barcode || '').includes(ql) || (i.hsn || '').includes(ql)));

  const del = async (i) => {
    if (vouchers.some((v) => (v.lines || []).some((l) => l.itemId === i.id))) { toast('Is item ki entries hain, delete nahi ho sakta', 'error'); return; }
    if (await confirm(`"${i.name}" delete karein?`)) { await remove('items', i.id); toast('Item delete ho gaya'); }
  };
  const exportCsv = () => downloadFile('items.csv', toCSV(rows, [...COLS, { label: 'Current Stock', get: (i) => stock[i.id] || 0 }]), 'text/csv');
  const template = () => downloadFile('items-template.csv', toCSV([{ name: 'Sample Item', barcode: '', hsn: '1234', unit: 'PCS', category: 'General', gstRate: 18, salePrice: 100, purchasePrice: 80, mrp: 120, openingStock: 10, minStock: 2 }], COLS), 'text/csv');
  const doImport = async (file) => {
    const text = await file.text();
    const rowsIn = parseCSV(text);
    if (rowsIn.length < 2) { toast('File me data nahi mila', 'error'); return; }
    const head = rowsIn[0].map((h) => h.trim().toLowerCase());
    const idx = (label) => head.indexOf(label.toLowerCase());
    const n = (v) => Number(v) || 0;
    const docs = rowsIn.slice(1).map((r) => {
      const g = (label) => { const i = idx(label); return i >= 0 ? (r[i] || '').trim() : ''; };
      return { id: uid(), name: g('Name'), barcode: g('Barcode'), hsn: g('HSN'), unit: g('Unit') || 'PCS', category: g('Category'), gstRate: n(g('GST %')), salePrice: n(g('Sale Price')), purchasePrice: n(g('Purchase Price')), mrp: n(g('MRP')), openingStock: n(g('Opening Stock')), minStock: n(g('Min Stock')), createdAt: new Date().toISOString() };
    }).filter((d) => d.name && !items.some((i) => i.name.toLowerCase() === d.name.toLowerCase()));
    await backend.putMany(tenantId, 'items', docs);
    toast(`${docs.length} items import ho gaye`);
    setImportOpen(false);
  };

  return (
    <div>
      <PageHead title="Items / Products" sub={`${items.length} items`}>
        <Button variant="ghost" icon="upload" onClick={() => setImportOpen(true)}>Import</Button>
        <Button variant="ghost" icon="download" onClick={exportCsv}>Export</Button>
        <Button icon="plus" onClick={() => setEdit({})}>Naya Item</Button>
      </PageHead>
      <Card pad={false} title={
        <div className="pos-cats">
          <button className={'chip ' + (!cat ? 'active' : '')} onClick={() => setCat('')}>Sab</button>
          {cats.map((c) => <button key={c} className={'chip ' + (cat === c ? 'active' : '')} onClick={() => setCat(c)}>{c}</button>)}
        </div>
      } actions={<SearchBox value={q} onChange={setQ} placeholder="Naam, barcode, HSN…" />}>
        {items.length === 0 ? <Empty title="Abhi koi item nahi" text="Item add karein ya Excel/CSV se import karein" action={<Button icon="plus" onClick={() => setEdit({})}>Naya Item</Button>} /> : (
          <Table rows={rows} onRowClick={(i) => setEdit(i)} columns={[
            { label: 'Item', render: (i) => <div><b>{i.name}</b><div className="sub">{[i.barcode, i.category].filter(Boolean).join(' · ')}</div></div> },
            { label: 'HSN', key: 'hsn' },
            { label: 'GST', render: (i) => i.gstRate + '%' },
            { label: 'Sale Price', align: 'right', render: (i) => money(i.salePrice) },
            { label: 'Purchase', align: 'right', render: (i) => money(i.purchasePrice) },
            { label: 'MRP', align: 'right', render: (i) => i.mrp ? money(i.mrp) : '-' },
            { label: 'Stock', align: 'right', render: (i) => { const s = stock[i.id] || 0; const low = i.minStock && s <= i.minStock; return <Badge tone={s <= 0 ? 'red' : low ? 'amber' : 'green'}>{qtyFmt(s)} {i.unit}</Badge>; } },
            { label: '', align: 'right', render: (i) => (
              <div className="t-actions" onClick={(e) => e.stopPropagation()}>
                <button className="icon-btn" title="Edit" onClick={() => setEdit(i)}><Icon name="edit" size={16} /></button>
                <button className="icon-btn danger" title="Delete" onClick={() => del(i)}><Icon name="trash" size={16} /></button>
              </div>
            ) },
          ]} />
        )}
      </Card>
      {edit && <ItemForm open initial={edit} onClose={() => setEdit(null)} />}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Items import karein (Excel / CSV)"
        footer={<><Button variant="ghost" icon="download" onClick={template}>Template download</Button><Button icon="upload" onClick={() => fileRef.current && fileRef.current.click()}>File chunein</Button></>}>
        <p>Excel me apni item list banakar <b>CSV (Comma delimited)</b> format me save karein. Pehli line me column names template jaise hone chahiye.</p>
        <p className="sub">Jo item naam pehle se hai wo dobara import nahi hoga.</p>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files[0] && doImport(e.target.files[0])} />
      </Modal>
    </div>
  );
}

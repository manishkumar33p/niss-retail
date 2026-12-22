// Party & Item master forms (modal) – invoice ke andar se bhi khulte hain
import { useState } from 'react';
import { Modal, Button, Input, Select, Textarea, useToast } from './ui.jsx';
import { STATES, GST_RATES, UNITS, validGSTIN, stateFromGSTIN } from '../lib/gst.js';
import { useData } from '../context/DataContext.jsx';

export function PartyForm({ open, onClose, initial, onSaved, defaultType = 'customer' }) {
  const { save, settings, parties } = useData();
  const { toast } = useToast();
  const blank = { name: '', type: defaultType, phone: '', email: '', gstin: '', state: settings.state || '09', address: '', city: '', pincode: '', openingBalance: 0, openingType: defaultType === 'supplier' ? 'Cr' : 'Dr', creditDays: 0, creditLimit: 0 };
  const [f, setF] = useState({ ...blank, ...(initial || {}) });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    const gstin = (f.gstin || '').toUpperCase().trim();
    if (!validGSTIN(gstin)) { toast('GSTIN sahi format me nahi hai (15 characters)', 'error'); return; }
    if (!f.id && parties.some((p) => p.name.toLowerCase() === f.name.trim().toLowerCase())) { toast('Is naam ki party pehle se hai', 'error'); return; }
    setBusy(true);
    try {
      const d = await save('parties', { ...f, name: f.name.trim(), gstin, state: gstin ? stateFromGSTIN(gstin) : f.state, openingBalance: Number(f.openingBalance) || 0 });
      toast('Party save ho gayi');
      onSaved && onSaved(d);
      onClose();
    } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={f.id ? 'Party edit karein' : 'Nayi Party'} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="party-form" disabled={busy}>Save Party</Button></>}>
      <form id="party-form" className="grid g3" onSubmit={submit}>
        <Input label="Party ka naam" required value={f.name} onChange={(e) => set('name', e.target.value)} autoFocus className="span2" />
        <Select label="Type" value={f.type} onChange={(e) => set('type', e.target.value)} options={[{ value: 'customer', label: 'Customer (Grahak)' }, { value: 'supplier', label: 'Supplier (Vendor)' }, { value: 'both', label: 'Dono' }]} />
        <Input label="Mobile" value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/[^0-9+]/g, ''))} maxLength={13} />
        <Input label="Email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
        <Input label="GSTIN" value={f.gstin} onChange={(e) => { const g = e.target.value.toUpperCase(); set('gstin', g); if (g.length >= 2 && STATES.some((s) => s[0] === g.slice(0, 2))) set('state', g.slice(0, 2)); }} maxLength={15} placeholder="Unregistered ho to khaali" />
        <Select label="State (Place of supply)" value={f.state} onChange={(e) => set('state', e.target.value)} options={STATES.map(([c, n]) => ({ value: c, label: `${c} - ${n}` }))} />
        <Input label="City" value={f.city} onChange={(e) => set('city', e.target.value)} />
        <Input label="Pincode" value={f.pincode} onChange={(e) => set('pincode', e.target.value)} maxLength={6} />
        <Textarea label="Address" value={f.address} onChange={(e) => set('address', e.target.value)} className="span4" />
        <Input label="Opening Balance (₹)" type="number" step="0.01" value={f.openingBalance} onChange={(e) => set('openingBalance', e.target.value)} />
        <Select label="Opening Type" value={f.openingType} onChange={(e) => set('openingType', e.target.value)} options={[{ value: 'Dr', label: 'Dr – humein lena hai' }, { value: 'Cr', label: 'Cr – humein dena hai' }]} />
        <Input label="Credit Days" type="number" value={f.creditDays} onChange={(e) => set('creditDays', e.target.value)} />
      </form>
    </Modal>
  );
}

export function ItemForm({ open, onClose, initial, onSaved }) {
  const { save, items } = useData();
  const { toast } = useToast();
  const blank = { name: '', barcode: '', hsn: '', unit: 'PCS', category: '', gstRate: 18, salePrice: '', purchasePrice: '', mrp: '', openingStock: 0, minStock: 0, description: '' };
  const [f, setF] = useState({ ...blank, ...(initial || {}) });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const cats = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    if (f.barcode && items.some((i) => i.id !== f.id && i.barcode === f.barcode)) { toast('Ye barcode kisi aur item me hai', 'error'); return; }
    setBusy(true);
    try {
      const n = (v) => Number(v) || 0;
      const d = await save('items', { ...f, name: f.name.trim(), gstRate: n(f.gstRate), salePrice: n(f.salePrice), purchasePrice: n(f.purchasePrice), mrp: n(f.mrp), openingStock: n(f.openingStock), minStock: n(f.minStock) });
      toast('Item save ho gaya');
      onSaved && onSaved(d);
      onClose();
    } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  const genCode = () => set('barcode', '2' + String(Date.now()).slice(-11));
  return (
    <Modal open={open} onClose={onClose} title={f.id ? 'Item edit karein' : 'Naya Item'} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="item-form" disabled={busy}>Save Item</Button></>}>
      <form id="item-form" className="grid g3" onSubmit={submit}>
        <Input label="Item ka naam" required value={f.name} onChange={(e) => set('name', e.target.value)} autoFocus className="span2" />
        <div className="field">
          <span className="field-label">Barcode / SKU</span>
          <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
            <input className="input" value={f.barcode} onChange={(e) => set('barcode', e.target.value)} />
            <Button type="button" variant="ghost" size="sm" icon="barcode" onClick={genCode} title="Auto barcode" />
          </div>
        </div>
        <Input label="HSN / SAC Code" value={f.hsn} onChange={(e) => set('hsn', e.target.value)} />
        <Select label="Unit" value={f.unit} onChange={(e) => set('unit', e.target.value)} options={UNITS} />
        <Field2 label="Category" value={f.category} onChange={(v) => set('category', v)} list={cats} />
        <Select label="GST Rate" value={f.gstRate} onChange={(e) => set('gstRate', e.target.value)} options={GST_RATES.map((r) => ({ value: r, label: r + '%' }))} />
        <Input label="Sale Price (₹)" type="number" step="0.01" value={f.salePrice} onChange={(e) => set('salePrice', e.target.value)} />
        <Input label="Purchase Price (₹)" type="number" step="0.01" value={f.purchasePrice} onChange={(e) => set('purchasePrice', e.target.value)} />
        <Input label="MRP (₹)" type="number" step="0.01" value={f.mrp} onChange={(e) => set('mrp', e.target.value)} />
        <Input label="Opening Stock" type="number" step="0.01" value={f.openingStock} onChange={(e) => set('openingStock', e.target.value)} />
        <Input label="Min. Stock (alert)" type="number" step="0.01" value={f.minStock} onChange={(e) => set('minStock', e.target.value)} />
        <Input label="Description" value={f.description} onChange={(e) => set('description', e.target.value)} className="span4" />
      </form>
    </Modal>
  );
}

function Field2({ label, value, onChange, list }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input className="input" list="cat-list" value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id="cat-list">{list.map((c) => <option key={c} value={c} />)}</datalist>
    </label>
  );
}

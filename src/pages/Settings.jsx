import { useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { PageHead, Button, Card, Input, Select, Textarea, useToast } from '../components/ui.jsx';
import { STATES, validGSTIN } from '../lib/gst.js';
import { VTYPES } from '../lib/books.js';

function resizeImage(file, max = 240) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = r.result;
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export default function Settings() {
  const { settings, saveSettings } = useData();
  const { toast } = useToast();
  const [f, setF] = useState(settings);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const submit = async (e) => {
    e.preventDefault();
    if (!validGSTIN(f.gstin)) { toast('GSTIN sahi nahi hai', 'error'); return; }
    setBusy(true);
    await saveSettings({ ...f, gstin: (f.gstin || '').toUpperCase() });
    setBusy(false);
    toast('Settings save ho gayi');
  };
  const prefTypes = ['sale', 'purchase', 'sale_return', 'purchase_return', 'quotation', 'sale_order', 'challan', 'purchase_order', 'receipt', 'payment', 'expense'];
  return (
    <form onSubmit={submit}>
      <PageHead title="Company Settings" sub="Ye details invoice par print hoti hain">
        <Button type="submit" icon="check" disabled={busy}>Save Settings</Button>
      </PageHead>
      <div className="grid g2">
        <Card title="Business Details">
          <div className="grid g2">
            <Input label="Business / Firm Name" required value={f.companyName} onChange={(e) => set('companyName', e.target.value)} className="span2" />
            <Textarea label="Address" value={f.address} onChange={(e) => set('address', e.target.value)} className="span2" />
            <Input label="City" value={f.city} onChange={(e) => set('city', e.target.value)} />
            <Input label="Pincode" value={f.pincode} onChange={(e) => set('pincode', e.target.value)} />
            <Select label="State" value={f.state} onChange={(e) => set('state', e.target.value)} options={STATES.map(([c, n]) => ({ value: c, label: `${c} - ${n}` }))} className="span2" />
            <Input label="Mobile" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
            <Input label="Email" value={f.email} onChange={(e) => set('email', e.target.value)} />
            <Input label="GSTIN" value={f.gstin} onChange={(e) => { const g = e.target.value.toUpperCase(); set('gstin', g); if (g.length >= 2 && STATES.some((s) => s[0] === g.slice(0, 2))) set('state', g.slice(0, 2)); }} maxLength={15} hint="Khaali chhodne par 'Bill of Supply' print hoga" />
            <Input label="PAN" value={f.pan} onChange={(e) => set('pan', e.target.value.toUpperCase())} maxLength={10} />
          </div>
        </Card>
        <div className="grid">
          <Card title="Logo">
            <div className="row">
              <div className="logo-prev">{f.logo ? <img src={f.logo} alt="logo" /> : 'No logo'}</div>
              <div className="grid" style={{ gap: 8 }}>
                <label className="btn btn-soft btn-sm">Logo upload<input type="file" accept="image/*" hidden onChange={async (e) => { if (e.target.files[0]) set('logo', await resizeImage(e.target.files[0])); }} /></label>
                {f.logo && <Button type="button" variant="ghost" size="sm" onClick={() => set('logo', '')}>Hatayein</Button>}
              </div>
            </div>
          </Card>
          <Card title="Bank & UPI (invoice par print)">
            <div className="grid g2">
              <Input label="Bank Name" value={f.bankName} onChange={(e) => set('bankName', e.target.value)} />
              <Input label="Account No." value={f.bankAccount} onChange={(e) => set('bankAccount', e.target.value)} />
              <Input label="IFSC" value={f.bankIfsc} onChange={(e) => set('bankIfsc', e.target.value.toUpperCase())} />
              <Input label="UPI ID" value={f.upiId} onChange={(e) => set('upiId', e.target.value)} placeholder="shop@upi" />
            </div>
          </Card>
        </div>
        <Card title="Invoice Settings">
          <div className="grid g2">
            <Select label="Default print format" value={f.printFormat} onChange={(e) => set('printFormat', e.target.value)} options={[{ value: 'a4', label: 'A4 (GST Invoice)' }, { value: 'thermal', label: 'Thermal 80mm (POS)' }]} />
            <Input label="Signature label" value={f.signatureLabel} onChange={(e) => set('signatureLabel', e.target.value)} />
            <label className="check span2"><input type="checkbox" checked={!!f.inclusiveDefault} onChange={(e) => set('inclusiveDefault', e.target.checked)} />Invoice me default rate GST ke saath (inclusive)</label>
            <label className="check span2"><input type="checkbox" checked={f.roundOff !== false} onChange={(e) => set('roundOff', e.target.checked)} />Grand total round off karein</label>
            <Textarea label="Terms & Conditions" value={f.terms} onChange={(e) => set('terms', e.target.value)} className="span2" />
          </div>
        </Card>
        <Card title="Voucher Number Prefix">
          <div className="grid g3">
            {prefTypes.map((t) => (
              <Input key={t} label={VTYPES[t].short} value={(f.prefixes || {})[t] || ''} placeholder={VTYPES[t].prefix} onChange={(e) => set('prefixes', { ...(f.prefixes || {}), [t]: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} />
            ))}
          </div>
          <p className="sub mt">Format: PREFIX/26-27/0001 – har financial year me number 1 se shuru hota hai.</p>
        </Card>
      </div>
    </form>
  );
}

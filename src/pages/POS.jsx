import { useMemo, useRef, useState, useEffect } from 'react';
import { useData } from '../context/DataContext.jsx';
import { Button, SearchBox, Combo, useToast, Empty } from '../components/ui.jsx';
import { PartyForm } from '../components/Forms.jsx';
import Icon from '../components/Icon.jsx';
import { money, num, today, qtyFmt } from '../lib/format.js';
import { calcInvoice } from '../lib/gst.js';
import { navigate } from '../lib/router.js';

const MODES = ['Cash', 'UPI', 'Card', 'Credit'];

export default function POS() {
  const { items, stock, parties, settings, accounts, save, number } = useData();
  const { toast } = useToast();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [cart, setCart] = useState([]);
  const [partyId, setPartyId] = useState('');
  const [mode, setMode] = useState('Cash');
  const [discount, setDiscount] = useState(0);
  const [tendered, setTendered] = useState('');
  const [busy, setBusy] = useState(false);
  const [newParty, setNewParty] = useState(null);
  const searchRef = useRef(null);

  useEffect(() => { searchRef.current && searchRef.current.focus(); }, []);
  const cats = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const ql = q.toLowerCase();
  const list = items.filter((i) => (!cat || i.category === cat) && (!ql || i.name.toLowerCase().includes(ql) || (i.barcode || '').includes(ql)));
  const party = parties.find((p) => p.id === partyId);
  const interState = party && party.state && party.state !== settings.state;
  const calc = useMemo(() => calcInvoice(cart, { inclusive: true, interState, extraDiscount: 0, roundOff: true }), [cart, interState]);
  // POS rates are MRP-style (tax inclusive); discount reduces final amount
  const disc = Math.min(num(discount), calc.total);
  const finalCalc = useMemo(() => (disc > 0 ? calcInvoice(cart, { inclusive: true, interState, extraDiscount: disc / (1 + (calc.tax / Math.max(calc.taxable, 1))), roundOff: true }) : calc), [cart, interState, disc, calc]);
  const bank = accounts.find((a) => a.group === 'bank');

  const add = (it) => {
    setCart((c) => {
      const ex = c.find((l) => l.itemId === it.id);
      if (ex) return c.map((l) => (l.itemId === it.id ? { ...l, qty: num(l.qty) + 1 } : l));
      return [...c, { key: it.id, itemId: it.id, name: it.name, hsn: it.hsn, unit: it.unit, qty: 1, rate: num(it.salePrice), discountPct: 0, gstRate: num(it.gstRate) }];
    });
  };
  const setQty = (id, qty) => setCart((c) => c.map((l) => (l.itemId === id ? { ...l, qty } : l)).filter((l) => l.qty === '' || num(l.qty) > 0));
  const onSearchKey = (e) => {
    if (e.key === 'Enter') {
      const exact = items.find((i) => i.barcode && i.barcode === q.trim());
      const pick = exact || (list.length === 1 ? list[0] : null);
      if (pick) { add(pick); setQ(''); }
    }
  };
  const reset = () => { setCart([]); setPartyId(''); setMode('Cash'); setDiscount(0); setTendered(''); setQ(''); searchRef.current && searchRef.current.focus(); };

  const checkout = async (print) => {
    if (!cart.length) { toast('Cart khaali hai', 'error'); return; }
    if (mode === 'Credit' && !party) { toast('Udhaar (Credit) ke liye customer chunein', 'error'); return; }
    setBusy(true);
    try {
      const date = today();
      const c = finalCalc;
      const doc = {
        type: 'sale', date, number: number('sale', date), pos: true,
        partyId: party ? party.id : null, partyName: party ? party.name : 'Cash Sale', partyGstin: party ? party.gstin || '' : '',
        partyPhone: party ? party.phone || '' : '', partyAddress: party ? party.address || '' : '', partyState: party ? party.state : settings.state,
        interState: !!interState, inclusive: true,
        lines: c.lines.map(({ key, gross, ...l }) => ({ ...l, qty: num(l.qty) })),
        gross: c.gross, lineDiscount: c.lineDiscount, extraDiscount: c.extraDiscount, taxable: c.taxable, tax: c.tax, cgst: c.cgst, sgst: c.sgst, igst: c.igst,
        otherCharges: 0, roundOff: c.roundOff, total: c.total, rateWise: c.rateWise,
        paid: mode === 'Credit' ? 0 : c.total, paymentMode: mode, accountId: mode === 'Cash' || !bank ? 'cash' : bank.id,
        tendered: num(tendered) || undefined,
      };
      const saved = await save('vouchers', doc);
      toast(`Bill ${saved.number} save · ${money(saved.total)}`);
      reset();
      if (print) navigate(`/print/${saved.id}?format=thermal&back=pos`);
    } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };

  useEffect(() => {
    const h = (e) => { if (e.key === 'F9') { e.preventDefault(); checkout(true); } if (e.key === 'F8') { e.preventDefault(); checkout(false); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const change = num(tendered) - finalCalc.total;

  return (
    <div className="pos">
      <div className="pos-left">
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <div style={{ flex: 1 }}><SearchBox inputRef={searchRef} value={q} onChange={setQ} onKeyDown={onSearchKey} placeholder="Barcode scan karein ya item ka naam likhein (Enter)" /></div>
          <a href="#/list/sale" className="btn btn-ghost hide-sm"><Icon name="file" size={16} />Bills</a>
        </div>
        <div className="pos-cats">
          <button className={'chip ' + (!cat ? 'active' : '')} onClick={() => setCat('')}>Sab</button>
          {cats.map((c) => <button key={c} className={'chip ' + (cat === c ? 'active' : '')} onClick={() => setCat(c)}>{c}</button>)}
        </div>
        {items.length === 0 ? <Empty title="Koi item nahi" text="Pehle Items me products add karein" action={<a className="btn btn-primary" href="#/items">Items</a>} /> : (
          <div className="pos-grid">
            {list.map((i) => {
              const s = stock[i.id] || 0;
              return (
                <button key={i.id} className="pos-item" onClick={() => add(i)}>
                  <span className="nm">{i.name}</span>
                  <span className="pr">{money(i.salePrice)}</span>
                  <span className={'st ' + (s <= num(i.minStock) ? 'low' : '')}>Stock: {qtyFmt(s)} {i.unit}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="pos-cart">
        <div className="pos-cart-head">
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <div style={{ flex: 1 }}>
              <Combo items={parties.filter((p) => p.type !== 'supplier')} value={partyId} onSelect={(p) => setPartyId(p.id)} getLabel={(p) => p.name} getSub={(p) => p.phone}
                placeholder="Customer (optional) – Walk-in" onCreate={(name) => setNewParty({ name: /^\d+$/.test(name) ? '' : name, phone: /^\d+$/.test(name) ? name : '', type: 'customer' })} createLabel="Naya customer" />
            </div>
            {partyId && <button className="icon-btn" onClick={() => setPartyId('')} title="Walk-in"><Icon name="x" size={16} /></button>}
          </div>
        </div>
        <div className="pos-lines">
          {cart.length === 0 && <div className="empty" style={{ padding: 30 }}><Icon name="cart" size={34} /><p>Item par click karein ya barcode scan karein</p></div>}
          {cart.map((l) => {
            const c = finalCalc.lines.find((x) => x.itemId === l.itemId);
            return (
              <div key={l.itemId} className="pos-line">
                <div><div className="nm">{l.name}</div><div className="sub">{money(l.rate)} × {qtyFmt(num(l.qty))}{l.gstRate ? ` · GST ${l.gstRate}%` : ''}</div></div>
                <div className="qty-ctl">
                  <button onClick={() => setQty(l.itemId, num(l.qty) - 1)} aria-label="Kam"><Icon name="minus" size={13} /></button>
                  <input className="input" type="number" value={l.qty} onChange={(e) => setQty(l.itemId, e.target.value)} />
                  <button onClick={() => setQty(l.itemId, num(l.qty) + 1)} aria-label="Zyada"><Icon name="plus" size={13} /></button>
                </div>
                <b style={{ minWidth: 70, textAlign: 'right' }}>{money(c ? c.amount : 0)}</b>
              </div>
            );
          })}
        </div>
        <div className="pos-foot">
          <div className="t-row row" style={{ justifyContent: 'space-between' }}><span className="muted">Items: {cart.length} · Taxable {money(finalCalc.taxable)} · GST {money(finalCalc.tax)}</span></div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <span className="muted" style={{ whiteSpace: 'nowrap' }}>Discount ₹</span>
            <input className="input" type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} style={{ width: 100 }} />
            <span className="muted" style={{ whiteSpace: 'nowrap' }}>Received ₹</span>
            <input className="input" type="number" value={tendered} onChange={(e) => setTendered(e.target.value)} placeholder="Cash diya" />
          </div>
          {num(tendered) > 0 && <div className="row" style={{ justifyContent: 'space-between' }}><span>Wapas dena (Change)</span><b className={change < 0 ? 'red' : 'green'}>{money(change)}</b></div>}
          <div className="pos-total"><span>Total</span><span>{money(finalCalc.total)}</span></div>
          <div className="pay-modes">{MODES.map((m) => <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>{m === 'Credit' ? 'Udhaar' : m}</button>)}</div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <Button variant="ghost" onClick={reset} disabled={!cart.length}>Clear</Button>
            <Button variant="soft" className="w-full" disabled={busy || !cart.length} onClick={() => checkout(false)}>Save (F8)</Button>
            <Button className="w-full" icon="printer" disabled={busy || !cart.length} onClick={() => checkout(true)}>Print (F9)</Button>
          </div>
        </div>
      </div>
      {newParty && <PartyForm open initial={newParty} onClose={() => setNewParty(null)} onSaved={(p) => setPartyId(p.id)} />}
    </div>
  );
}

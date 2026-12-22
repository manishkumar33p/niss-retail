import { useMemo, useRef, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Button, Card, Input, Select, Combo, useToast, Empty, Textarea, Badge } from '../components/ui.jsx';
import { PartyForm, ItemForm } from '../components/Forms.jsx';
import Icon from '../components/Icon.jsx';
import { money, today, num, qtyFmt, round2 } from '../lib/format.js';
import { VTYPES, PAY_MODES } from '../lib/books.js';
import { calcInvoice, STATES, GST_RATES } from '../lib/gst.js';
import { navigate, queryParams } from '../lib/router.js';

const blankLine = () => ({ key: Math.random().toString(36).slice(2), itemId: '', name: '', hsn: '', unit: 'PCS', qty: 1, rate: 0, discountPct: 0, gstRate: 0 });
const isSaleSide = (type) => VTYPES[type].partyType === 'customer';

export default function InvoiceForm({ type, id, path }) {
  const data = useData();
  const { parties, items, vouchers, accounts, settings, stock, balances, save, remove, number } = data;
  const { can } = useAuth();
  const { toast, confirm } = useToast();
  const t = VTYPES[type];
  const qp = queryParams(path);
  const existing = id ? vouchers.find((v) => v.id === id) : null;
  const source = qp.from ? vouchers.find((v) => v.id === qp.from) : null;

  const [f, setF] = useState(() => {
    const base = existing || source;
    const party = qp.party ? parties.find((p) => p.id === qp.party) : null;
    const date = existing ? existing.date : today();
    return {
      date,
      number: existing ? existing.number : number(type, date),
      partyId: base ? base.partyId : party ? party.id : '',
      partyState: base ? base.partyState : party ? party.state : settings.state,
      refNo: base && existing ? base.refNo || '' : '',
      dueDate: base && existing ? base.dueDate || '' : '',
      inclusive: base ? !!base.inclusive : !!settings.inclusiveDefault,
      extraDiscount: base ? base.extraDiscount || 0 : 0,
      otherCharges: base ? base.otherCharges || 0 : 0,
      otherChargesLabel: base ? base.otherChargesLabel || 'Freight' : 'Freight',
      paid: existing ? existing.paid || 0 : 0,
      paymentMode: existing ? existing.paymentMode || 'Cash' : 'Cash',
      accountId: existing ? existing.accountId || 'cash' : 'cash',
      notes: base ? base.notes || '' : '',
      vehicleNo: base ? base.vehicleNo || '' : '',
      transporter: base ? base.transporter || '' : '',
      ewayBill: base ? base.ewayBill || '' : '',
      lines: base ? base.lines.map((l) => ({ ...l, key: Math.random().toString(36).slice(2) })) : [blankLine()],
      showTransport: !!(base && (base.vehicleNo || base.ewayBill)),
    };
  });
  const [partyModal, setPartyModal] = useState(null);
  const [itemModal, setItemModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const qtyRefs = useRef({});

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const [numberEdited, setNumberEdited] = useState(false);
  const changeDate = (date) => setF((p) => ({ ...p, date, number: !existing && !numberEdited ? number(type, date) : p.number }));
  const party = parties.find((p) => p.id === f.partyId);
  const interState = f.partyState && settings.state && f.partyState !== settings.state;
  const filledLines = f.lines.filter((l) => l.itemId || l.name);
  const calc = useMemo(() => calcInvoice(filledLines, { inclusive: f.inclusive, interState, extraDiscount: f.extraDiscount, otherCharges: f.otherCharges, roundOff: settings.roundOff !== false }),
    [filledLines, f.inclusive, interState, f.extraDiscount, f.otherCharges, settings.roundOff]); // eslint-disable-line react-hooks/exhaustive-deps
  const cashBank = accounts.filter((a) => a.group === 'cash' || a.group === 'bank');
  const hasMoney = !!(t && t.party);

  if (!t || t.kind !== 'invoice') return <Empty title="Galat voucher type" />;
  if (!can(t.perm)) return <Empty icon="shield" title="Access nahi hai" />;
  if (id && !existing) return <Empty icon="alert" title="Voucher nahi mila" action={<Button onClick={() => navigate(`/list/${type}`)}>Wapas</Button>} />;

  const partyList = parties.filter((p) => p.type === 'both' || p.type === t.partyType);
  const selectParty = (p) => setF((prev) => ({ ...prev, partyId: p.id, partyState: p.state || settings.state }));
  const updLine = (idx, patch) => setF((p) => ({ ...p, lines: p.lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)) }));
  const pickItem = (idx, it) => {
    const rate = isSaleSide(type) ? num(it.salePrice) : num(it.purchasePrice);
    updLine(idx, { itemId: it.id, name: it.name, hsn: it.hsn || '', unit: it.unit || 'PCS', rate, gstRate: num(it.gstRate), mrp: it.mrp });
    setF((p) => (p.lines[p.lines.length - 1].itemId ? { ...p, lines: [...p.lines, blankLine()] } : p));
    setTimeout(() => { const el = qtyRefs.current[idx]; if (el) { el.focus(); el.select(); } }, 30);
  };
  const removeLine = (idx) => setF((p) => ({ ...p, lines: p.lines.length > 1 ? p.lines.filter((_, i) => i !== idx) : [blankLine()] }));

  const submit = async (after) => {
    if (!filledLines.length) { toast('Kam se kam ek item daalein', 'error'); return; }
    if (filledLines.some((l) => num(l.qty) <= 0)) { toast('Har item ki quantity 0 se zyada honi chahiye', 'error'); return; }
    if (!f.partyId && !(type === 'sale')) { toast('Party chunein', 'error'); return; }
    const paid = !f.partyId && type === 'sale' ? calc.total : num(f.paid);
    if (paid > calc.total + 0.5) { toast('Received amount bill se zyada hai', 'error'); return; }
    let finalNumber = f.number;
    if (vouchers.some((v) => v.type === type && v.number === finalNumber && v.id !== id)) {
      // Kisi aur counter ne isi beech same number le liya – naya number de do
      if (!existing && !numberEdited) finalNumber = number(type, f.date);
      else { toast('Ye voucher number pehle se hai', 'error'); return; }
    }
    setBusy(true);
    try {
      const doc = {
        ...(existing || {}),
        id: existing ? existing.id : undefined,
        type, date: f.date, number: finalNumber, refNo: f.refNo, dueDate: f.dueDate,
        partyId: f.partyId || null,
        partyName: party ? party.name : 'Cash Sale',
        partyGstin: party ? party.gstin || '' : '',
        partyPhone: party ? party.phone || '' : '',
        partyAddress: party ? [party.address, party.city, party.pincode].filter(Boolean).join(', ') : '',
        partyState: f.partyState,
        interState, inclusive: f.inclusive,
        lines: calc.lines.map(({ key, gross, ...l }) => ({ ...l, qty: num(l.qty), rate: num(l.rate), discountPct: num(l.discountPct), gstRate: num(l.gstRate) })),
        gross: calc.gross, lineDiscount: calc.lineDiscount, extraDiscount: calc.extraDiscount, taxable: calc.taxable, tax: calc.tax,
        cgst: calc.cgst, sgst: calc.sgst, igst: calc.igst, otherCharges: calc.otherCharges, otherChargesLabel: f.otherChargesLabel,
        roundOff: calc.roundOff, total: calc.total, rateWise: calc.rateWise,
        paid: hasMoney ? paid : 0, paymentMode: hasMoney && paid > 0 ? f.paymentMode : f.partyId ? 'Credit' : f.paymentMode,
        accountId: f.accountId, notes: f.notes, vehicleNo: f.vehicleNo, transporter: f.transporter, ewayBill: f.ewayBill,
        sourceId: source ? source.id : existing ? existing.sourceId : undefined,
      };
      const saved = await save('vouchers', doc);
      if (source && !existing) await save('vouchers', { ...source, convertedTo: saved.id });
      toast(`${t.short} ${saved.number} save ho gaya`);
      if (after === 'print') navigate(`/print/${saved.id}`);
      else if (after === 'new') navigate(`/voucher/${type}/new?t=${Date.now()}`);
      else navigate(`/list/${type}`);
    } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  const del = async () => {
    if (await confirm(`${t.short} ${existing.number} delete karein?`)) { await remove('vouchers', existing.id); toast('Delete ho gaya'); navigate(`/list/${type}`); }
  };
  const due = round2(calc.total - (f.partyId ? num(f.paid) : calc.total));

  return (
    <div>
      <PageHead title={(existing ? 'Edit ' : 'Naya ') + t.label} sub={source ? `${VTYPES[source.type].short} ${source.number} se convert` : 'Tip: item chunne ke baad Enter dabakar agla item daalein'} back={() => navigate(`/list/${type}`)}>
        {existing && <Button variant="ghost" icon="printer" onClick={() => navigate(`/print/${existing.id}`)}>Print</Button>}
        {existing && <Button variant="ghost" icon="trash" onClick={del}>Delete</Button>}
      </PageHead>

      <Card>
        <div className="inv-top">
          <div className="field">
            <span className="field-label">{t.partyType === 'customer' ? 'Customer' : 'Supplier'} {type === 'sale' && <span className="sub">(khaali = Cash Sale)</span>}</span>
            <Combo items={partyList} value={f.partyId} onSelect={selectParty} getLabel={(p) => p.name} getSub={(p) => p.phone || p.gstin || ''}
              placeholder="Party search karein…" onCreate={(name) => setPartyModal({ name, type: t.partyType })} createLabel="Nayi party" autoFocus={!existing} />
            {party && (
              <div className="party-info">
                {party.gstin ? <span>GSTIN: <b>{party.gstin}</b></span> : <Badge>Unregistered</Badge>}
                {party.phone && <span>📞 {party.phone}</span>}
                <span>Balance: <b className={(balances[party.id] || 0) >= 0 ? 'green' : 'red'}>{money(Math.abs(balances[party.id] || 0))} {(balances[party.id] || 0) >= 0 ? 'Dr' : 'Cr'}</b></span>
                {f.partyId && <button className="link" onClick={() => set('partyId', '')}>hatayein</button>}
              </div>
            )}
          </div>
          <Input label={`${t.short} No.`} value={f.number} onChange={(e) => { setNumberEdited(true); set('number', e.target.value); }} />
          <Input label="Date" type="date" value={f.date} onChange={(e) => changeDate(e.target.value)} required />
          <Select label="Place of Supply" value={f.partyState} onChange={(e) => set('partyState', e.target.value)} options={STATES.map(([c, n]) => ({ value: c, label: `${c}-${n}` }))}
            hint={interState ? 'Inter-state → IGST lagega' : 'Same state → CGST + SGST'} />
          {(type === 'purchase' || type === 'purchase_return') && <Input label="Supplier Bill No." value={f.refNo} onChange={(e) => set('refNo', e.target.value)} />}
          {(type === 'sale_return' || type === 'purchase_return') && <Input label="Original Invoice No." value={f.refNo} onChange={(e) => set('refNo', e.target.value)} />}
          {(type === 'sale' || type === 'purchase') && <Input label="Due Date" type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} />}
          {(type === 'quotation') && <Input label="Valid Till" type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} />}
        </div>
      </Card>

      <Card className="mt" title="Items" actions={
        <label className="check"><input type="checkbox" checked={f.inclusive} onChange={(e) => set('inclusive', e.target.checked)} />Rate GST ke saath (Tax inclusive)</label>
      }>
        <div className="table-wrap">
          <table className="lines-table">
            <thead>
              <tr><th style={{ width: 30 }}>#</th><th style={{ minWidth: 240 }}>Item</th><th>HSN</th><th style={{ width: 90 }}>Qty</th><th>Unit</th><th style={{ width: 110 }}>Rate</th><th style={{ width: 75 }}>Disc %</th><th style={{ width: 90 }}>GST %</th><th className="ta-right">Amount</th><th /></tr>
            </thead>
            <tbody>
              {f.lines.map((l, idx) => {
                const c = calc.lines.find((x) => x.key === l.key);
                const st = l.itemId ? stock[l.itemId] : null;
                const short = l.itemId && t.stock < 0 && st != null && num(l.qty) > st;
                return (
                  <tr key={l.key}>
                    <td className="line-amt sub">{idx + 1}</td>
                    <td>
                      <Combo items={items} value={l.itemId} onSelect={(it) => pickItem(idx, it)} getLabel={(i) => i.name}
                        getSub={(i) => `${money(isSaleSide(type) ? i.salePrice : i.purchasePrice)} · Stock ${qtyFmt(stock[i.id] || 0)}`}
                        placeholder="Item / barcode search…" onCreate={(name) => setItemModal({ idx, initial: { name } })} createLabel="Naya item" />
                      {l.itemId && <div className={'line-sub ' + (short ? 'red' : '')}>Stock: {qtyFmt(st || 0)} {l.unit}{short ? ' – stock kam hai!' : ''}</div>}
                    </td>
                    <td><input className="input" value={l.hsn} onChange={(e) => updLine(idx, { hsn: e.target.value })} style={{ width: 80 }} /></td>
                    <td><input ref={(el) => { qtyRefs.current[idx] = el; }} className="input num" type="number" step="any" value={l.qty} onChange={(e) => updLine(idx, { qty: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const nxt = document.querySelectorAll('.lines-table .combo input')[idx + 1]; if (nxt) nxt.focus(); } }} /></td>
                    <td className="line-amt sub">{l.unit}</td>
                    <td><input className="input num" type="number" step="any" value={l.rate} onChange={(e) => updLine(idx, { rate: e.target.value })} /></td>
                    <td><input className="input num" type="number" step="any" value={l.discountPct} onChange={(e) => updLine(idx, { discountPct: e.target.value })} /></td>
                    <td><select className="input" value={l.gstRate} onChange={(e) => updLine(idx, { gstRate: e.target.value })}>{GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}</select></td>
                    <td className="line-amt">{c ? money(c.amount) : '-'}{c && c.tax > 0 && <div className="line-sub">GST {money(c.tax)}</div>}</td>
                    <td><button className="icon-btn danger" onClick={() => removeLine(idx)} title="Hatayein"><Icon name="trash" size={15} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Button variant="soft" size="sm" icon="plus" className="mt" onClick={() => set('lines', [...f.lines, blankLine()])}>Line add karein</Button>
      </Card>

      <div className="inv-bottom">
        <Card title="Notes & Transport">
          <div className="grid">
            <Textarea label="Notes / Remarks" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
            {!f.showTransport
              ? <button className="link" style={{ textAlign: 'left' }} onClick={() => set('showTransport', true)}>+ Transport / E-way bill details</button>
              : (
                <div className="grid g3">
                  <Input label="Vehicle No." value={f.vehicleNo} onChange={(e) => set('vehicleNo', e.target.value.toUpperCase())} />
                  <Input label="Transporter" value={f.transporter} onChange={(e) => set('transporter', e.target.value)} />
                  <Input label="E-way Bill No." value={f.ewayBill} onChange={(e) => set('ewayBill', e.target.value)} />
                </div>
              )}
            {calc.rateWise.length > 0 && (
              <table className="inv-tax">
                <thead><tr><th>GST %</th><th>Taxable</th>{interState ? <th>IGST</th> : <><th>CGST</th><th>SGST</th></>}</tr></thead>
                <tbody>{calc.rateWise.map((r) => <tr key={r.rate}><td>{r.rate}%</td><td>{money(r.taxable)}</td>{interState ? <td>{money(r.tax)}</td> : <><td>{money(r.tax / 2)}</td><td>{money(r.tax / 2)}</td></>}</tr>)}</tbody>
              </table>
            )}
          </div>
        </Card>
        <Card title="Bill Summary">
          <div className="totals">
            <div className="t-row"><span>Sub Total ({filledLines.length} items)</span><b>{money(calc.gross)}</b></div>
            {calc.lineDiscount > 0 && <div className="t-row"><span>Item Discount</span><span className="red">− {money(calc.lineDiscount)}</span></div>}
            <div className="t-row"><span>Extra Discount (₹)</span><input className="input" type="number" step="any" value={f.extraDiscount} onChange={(e) => set('extraDiscount', e.target.value)} /></div>
            <div className="t-row"><span>Taxable Value</span><b>{money(calc.taxable)}</b></div>
            {interState
              ? <div className="t-row"><span>IGST</span><span>{money(calc.igst)}</span></div>
              : <><div className="t-row"><span>CGST</span><span>{money(calc.cgst)}</span></div><div className="t-row"><span>SGST</span><span>{money(calc.sgst)}</span></div></>}
            <div className="t-row">
              <input className="input" style={{ width: 140, textAlign: 'left' }} value={f.otherChargesLabel} onChange={(e) => set('otherChargesLabel', e.target.value)} aria-label="Other charges label" />
              <input className="input" type="number" step="any" value={f.otherCharges} onChange={(e) => set('otherCharges', e.target.value)} aria-label="Other charges" />
            </div>
            {calc.roundOff !== 0 && <div className="t-row"><span>Round Off</span><span>{calc.roundOff > 0 ? '+' : ''}{calc.roundOff.toFixed(2)}</span></div>}
            <div className="t-row grand"><span>Grand Total</span><span>{money(calc.total)}</span></div>
            {hasMoney && (
              <>
                {f.partyId ? (
                  <div className="t-row">
                    <span>{t.party > 0 ? 'Amount Received' : 'Amount Paid'} <button className="link" onClick={() => set('paid', calc.total)}>(Full)</button></span>
                    <input className="input" type="number" step="any" value={f.paid} onChange={(e) => set('paid', e.target.value)} />
                  </div>
                ) : <div className="alert alert-info"><Icon name="wallet" size={16} />Cash Sale – poora amount abhi receive hoga</div>}
                {(num(f.paid) > 0 || !f.partyId) && (
                  <div className="grid g2">
                    <Select label="Mode" value={f.paymentMode} onChange={(e) => { const m = e.target.value; set('paymentMode', m); set('accountId', m === 'Cash' ? 'cash' : (cashBank.find((a) => a.group === 'bank') || {}).id || 'cash'); }} options={PAY_MODES.filter((m) => m !== 'Credit')} />
                    <Select label="Account" value={f.accountId} onChange={(e) => set('accountId', e.target.value)} options={cashBank.map((a) => ({ value: a.id, label: a.name }))} />
                  </div>
                )}
                {f.partyId && <div className="t-row"><span>Balance Due</span><b className={due > 0 ? 'red' : 'green'}>{money(due)}</b></div>}
              </>
            )}
          </div>
        </Card>
      </div>

      <div className="sticky-actions">
        <Button variant="ghost" onClick={() => navigate(`/list/${type}`)}>Cancel</Button>
        {!existing && <Button variant="soft" disabled={busy} onClick={() => submit('new')}>Save & New</Button>}
        <Button variant="soft" icon="check" disabled={busy} onClick={() => submit()}>Save</Button>
        <Button icon="printer" disabled={busy} onClick={() => submit('print')}>Save & Print</Button>
      </div>

      {partyModal && <PartyForm open initial={partyModal} defaultType={t.partyType} onClose={() => setPartyModal(null)} onSaved={selectParty} />}
      {itemModal && <ItemForm open initial={itemModal.initial} onClose={() => setItemModal(null)} onSaved={(it) => pickItem(itemModal.idx, it)} />}
    </div>
  );
}

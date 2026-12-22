import { useEffect, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { Button, Empty } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { money, amt, fmtDate, toWords, qtyFmt, num } from '../lib/format.js';
import { VTYPES } from '../lib/books.js';
import { stateName } from '../lib/gst.js';
import { navigate, queryParams } from '../lib/router.js';
import { waLink } from './Parties.jsx';
import { BRAND } from '../config/brand.js';

const TITLES = { sale: 'Tax Invoice', purchase: 'Purchase Bill', sale_return: 'Credit Note', purchase_return: 'Debit Note', quotation: 'Quotation', sale_order: 'Sales Order', challan: 'Delivery Challan', purchase_order: 'Purchase Order', receipt: 'Payment Receipt', payment: 'Payment Voucher' };

function CompanyBlock({ s }) {
  return (
    <div className="co">
      {s.logo && <img src={s.logo} alt="logo" />}
      <div>
        <h2>{s.companyName}</h2>
        <p>{[s.address, s.city, s.pincode].filter(Boolean).join(', ')}</p>
        <p>{stateName(s.state)}{s.state ? ` (${s.state})` : ''}</p>
        <p>{[s.phone && `Ph: ${s.phone}`, s.email].filter(Boolean).join(' · ')}</p>
        {s.gstin && <p><b>GSTIN: {s.gstin}</b>{s.pan ? ` · PAN: ${s.pan}` : ''}</p>}
      </div>
    </div>
  );
}

function A4({ v, s, balance }) {
  const t = VTYPES[v.type];
  const inter = num(v.igst) > 0 || v.interState;
  const showGst = !!s.gstin;
  const isBillToUs = v.type === 'purchase' || v.type === 'purchase_order' || v.type === 'purchase_return';
  return (
    <div className="invoice">
      <div className="inv-head">
        <CompanyBlock s={s} />
        <div className="inv-title">
          <div className="orig">ORIGINAL FOR RECIPIENT</div>
          <h3>{showGst || v.type !== 'sale' ? TITLES[v.type] : 'Bill of Supply'}</h3>
          <p><b>No:</b> {v.number}</p>
          <p><b>Date:</b> {fmtDate(v.date)}</p>
          {v.dueDate && <p><b>{v.type === 'quotation' ? 'Valid till' : 'Due'}:</b> {fmtDate(v.dueDate)}</p>}
          {v.refNo && <p><b>Ref:</b> {v.refNo}</p>}
        </div>
      </div>
      <div className="inv-parties">
        <div className="inv-box">
          <h5>{isBillToUs ? 'Supplier' : 'Bill To'}</h5>
          <p><b>{v.partyName}</b></p>
          {v.partyAddress && <p>{v.partyAddress}</p>}
          {v.partyPhone && <p>Ph: {v.partyPhone}</p>}
          {v.partyGstin && <p>GSTIN: <b>{v.partyGstin}</b></p>}
        </div>
        <div className="inv-box">
          <h5>Supply Details</h5>
          <p>Place of Supply: <b>{stateName(v.partyState)} ({v.partyState})</b></p>
          <p>Tax Type: {inter ? 'IGST (Inter-state)' : 'CGST + SGST (Intra-state)'}</p>
          {v.vehicleNo && <p>Vehicle: {v.vehicleNo}{v.transporter ? ` · ${v.transporter}` : ''}</p>}
          {v.ewayBill && <p>E-way Bill: {v.ewayBill}</p>}
        </div>
      </div>
      <table className="inv-table">
        <thead>
          <tr><th>#</th><th>Item / Description</th><th>HSN</th><th className="r">Qty</th><th className="r">Rate</th>{v.lines.some((l) => num(l.discountPct)) && <th className="r">Disc%</th>}<th className="r">Taxable</th>{showGst && <th className="r">GST</th>}<th className="r">Amount</th></tr>
        </thead>
        <tbody>
          {v.lines.map((l, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td><b>{l.name}</b></td>
              <td>{l.hsn}</td>
              <td className="r">{qtyFmt(l.qty)} {l.unit}</td>
              <td className="r">{amt(l.rate)}</td>
              {v.lines.some((x) => num(x.discountPct)) && <td className="r">{num(l.discountPct) || ''}</td>}
              <td className="r">{amt(l.taxable)}</td>
              {showGst && <td className="r">{num(l.gstRate)}%<br /><small>{amt(l.tax)}</small></td>}
              <td className="r"><b>{amt(l.amount)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="inv-sum">
        <div>
          <div className="inv-words">{toWords(v.total)}</div>
          {showGst && v.rateWise && v.rateWise.length > 0 && (
            <table className="inv-tax">
              <thead><tr><th>GST Rate</th><th>Taxable</th>{inter ? <th>IGST</th> : <><th>CGST</th><th>SGST</th></>}<th>Total Tax</th></tr></thead>
              <tbody>{v.rateWise.map((r) => <tr key={r.rate}><td>{r.rate}%</td><td>{amt(r.taxable)}</td>{inter ? <td>{amt(r.tax)}</td> : <><td>{amt(r.tax / 2)}</td><td>{amt(r.tax / 2)}</td></>}<td>{amt(r.tax)}</td></tr>)}</tbody>
            </table>
          )}
          {(s.bankAccount || s.upiId) && t.partyType === 'customer' && (
            <div className="inv-box" style={{ marginTop: 10 }}>
              <h5>Bank / UPI Details</h5>
              {s.bankName && <p>{s.bankName}</p>}
              {s.bankAccount && <p>A/c: <b>{s.bankAccount}</b> · IFSC: <b>{s.bankIfsc}</b></p>}
              {s.upiId && <p>UPI: <b>{s.upiId}</b></p>}
            </div>
          )}
        </div>
        <div className="inv-totals">
          <div className="tr"><span>Sub Total</span><span>{amt(v.gross)}</span></div>
          {num(v.lineDiscount) > 0 && <div className="tr"><span>Discount</span><span>− {amt(v.lineDiscount)}</span></div>}
          {num(v.extraDiscount) > 0 && <div className="tr"><span>Extra Discount</span><span>− {amt(v.extraDiscount)}</span></div>}
          <div className="tr"><span>Taxable Value</span><span>{amt(v.taxable)}</span></div>
          {showGst && (inter
            ? <div className="tr"><span>IGST</span><span>{amt(v.igst)}</span></div>
            : <><div className="tr"><span>CGST</span><span>{amt(v.cgst)}</span></div><div className="tr"><span>SGST</span><span>{amt(v.sgst)}</span></div></>)}
          {num(v.otherCharges) > 0 && <div className="tr"><span>{v.otherChargesLabel || 'Other Charges'}</span><span>{amt(v.otherCharges)}</span></div>}
          {num(v.roundOff) !== 0 && <div className="tr"><span>Round Off</span><span>{num(v.roundOff).toFixed(2)}</span></div>}
          <div className="tr gt"><span>Grand Total</span><span>{money(v.total)}</span></div>
          {t.party !== 0 && v.partyId && <>
            <div className="tr"><span>{t.party > 0 ? 'Received' : 'Paid'}</span><span>{amt(v.paid)}</span></div>
            <div className="tr"><b>Bill Balance</b><b>{amt(num(v.total) - num(v.paid))}</b></div>
            {balance != null && <div className="tr"><span>Total Party Balance</span><span>{money(Math.abs(balance))} {balance >= 0 ? 'Dr' : 'Cr'}</span></div>}
          </>}
          {!v.partyId && v.paymentMode && <div className="tr"><span>Paid by</span><span>{v.paymentMode}</span></div>}
        </div>
      </div>
      <div className="inv-foot">
        <div>
          {v.notes && <p><b>Notes:</b> {v.notes}</p>}
          <div className="inv-terms"><b>Terms & Conditions</b><br />{s.terms}</div>
        </div>
        <div className="sign">
          <span>For <b>{s.companyName}</b></span>
          <span>{s.signatureLabel || 'Authorised Signatory'}</span>
        </div>
      </div>
      <div className="inv-brand">Computer generated document · Powered by {BRAND.name}</div>
    </div>
  );
}

function Thermal({ v, s }) {
  return (
    <div className="invoice thermal">
      <div className="c"><b className="big">{s.companyName}</b><br />{s.address}{s.city ? `, ${s.city}` : ''}<br />{s.phone && `Ph: ${s.phone}`}{s.gstin && <><br />GSTIN: {s.gstin}</>}</div>
      <hr />
      <div className="c"><b>{s.gstin ? 'TAX INVOICE' : 'BILL'}</b></div>
      <div>No: {v.number}<br />Date: {fmtDate(v.date)}<br />{v.partyName !== 'Cash Sale' && <>Customer: {v.partyName}<br /></>}{v.partyGstin && <>GSTIN: {v.partyGstin}<br /></>}</div>
      <hr />
      <table>
        <tbody>
          <tr><td><b>Item</b></td><td className="r"><b>Qty</b></td><td className="r"><b>Amt</b></td></tr>
          {v.lines.map((l, i) => (
            <tr key={i}><td>{l.name}<br /><small>@{amt(l.rate)}{l.gstRate ? ` GST${l.gstRate}%` : ''}</small></td><td className="r">{qtyFmt(l.qty)}</td><td className="r">{amt(l.amount)}</td></tr>
          ))}
        </tbody>
      </table>
      <hr />
      <table>
        <tbody>
          <tr><td>Taxable</td><td className="r">{amt(v.taxable)}</td></tr>
          {num(v.igst) > 0 ? <tr><td>IGST</td><td className="r">{amt(v.igst)}</td></tr> : <><tr><td>CGST</td><td className="r">{amt(v.cgst)}</td></tr><tr><td>SGST</td><td className="r">{amt(v.sgst)}</td></tr></>}
          {num(v.extraDiscount) > 0 && <tr><td>Discount</td><td className="r">-{amt(v.extraDiscount)}</td></tr>}
          {num(v.roundOff) !== 0 && <tr><td>Round off</td><td className="r">{num(v.roundOff).toFixed(2)}</td></tr>}
          <tr><td className="big">TOTAL</td><td className="r big">{money(v.total)}</td></tr>
          <tr><td>Mode</td><td className="r">{v.paymentMode}</td></tr>
          {v.tendered && <tr><td>Received / Change</td><td className="r">{amt(v.tendered)} / {amt(v.tendered - v.total)}</td></tr>}
        </tbody>
      </table>
      <hr />
      <div className="c">Dhanyavaad! Phir padhariye 🙏<br /><small>{BRAND.name}</small></div>
    </div>
  );
}

function MoneyReceipt({ v, s, party }) {
  return (
    <div className="invoice">
      <div className="inv-head"><CompanyBlock s={s} /><div className="inv-title"><h3>{TITLES[v.type]}</h3><p><b>No:</b> {v.number}</p><p><b>Date:</b> {fmtDate(v.date)}</p></div></div>
      <div style={{ padding: '24px 0', fontSize: 15, lineHeight: 2 }}>
        {v.type === 'receipt' ? 'Received with thanks from' : 'Paid to'} <b>{v.partyName}</b>{party && party.gstin ? ` (GSTIN ${party.gstin})` : ''} the sum of <b>{money(v.amount)}</b> ({toWords(v.amount)}) by <b>{v.paymentMode}</b>{v.reference ? ` (Ref: ${v.reference})` : ''}{v.narration ? ` towards ${v.narration}` : ''}.
      </div>
      <div className="inv-foot"><div /><div className="sign"><span>For <b>{s.companyName}</b></span><span>{s.signatureLabel}</span></div></div>
      <div className="inv-brand">Powered by {BRAND.name}</div>
    </div>
  );
}

export default function PrintVoucher({ id, path }) {
  const { vouchers, settings, balances, party: getParty } = useData();
  const qp = queryParams(path);
  const v = vouchers.find((x) => x.id === id);
  const [format, setFormat] = useState(qp.format || settings.printFormat || 'a4');
  useEffect(() => { document.body.classList.toggle('print-thermal', format === 'thermal'); return () => document.body.classList.remove('print-thermal'); }, [format]);
  if (!v) return <div className="print-page"><Empty icon="alert" title="Voucher nahi mila" action={<Button onClick={() => navigate('/')}>Dashboard</Button>} /></div>;
  const t = VTYPES[v.type];
  const party = v.partyId ? getParty(v.partyId) : null;
  const back = () => (qp.back === 'pos' ? navigate('/pos') : t.kind === 'invoice' ? navigate(`/list/${v.type}`) : navigate(`/list/${v.type}`));
  const phone = (party && party.phone) || v.partyPhone;
  const shareText = t.kind === 'money'
    ? `Namaste ${v.partyName} ji,\n${settings.companyName}: ${TITLES[v.type]} ${v.number}\nAmount: ${money(v.amount)} (${v.paymentMode})\nDate: ${fmtDate(v.date)}\nDhanyavaad 🙏`
    : `Namaste ${v.partyName} ji,\n${settings.companyName} – ${TITLES[v.type]}\nNo: ${v.number}\nDate: ${fmtDate(v.date)}\nItems: ${v.lines.length}\nAmount: *${money(v.total)}*${v.partyId && num(v.total) - num(v.paid) > 0 ? `\nBaaki: ${money(num(v.total) - num(v.paid))}` : ''}${settings.upiId ? `\nUPI: ${settings.upiId}` : ''}\nDhanyavaad 🙏`;

  return (
    <div className="print-page">
      <div className="print-bar no-print">
        <Button variant="ghost" icon="arrowLeft" onClick={back}>Wapas</Button>
        {t.kind === 'invoice' && (
          <div className="tabs" style={{ margin: 0 }}>
            <button className={'tab ' + (format === 'a4' ? 'active' : '')} onClick={() => setFormat('a4')}>A4</button>
            <button className={'tab ' + (format === 'thermal' ? 'active' : '')} onClick={() => setFormat('thermal')}>Thermal 80mm</button>
          </div>
        )}
        <span className="spacer" />
        <Button variant="wa" icon="message" onClick={() => window.open(phone ? waLink(phone, shareText) : `https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank')}>WhatsApp</Button>
        <Button variant="ghost" icon="download" onClick={() => window.print()} title="Print dialog me 'Save as PDF' chunein">PDF</Button>
        <Button icon="printer" onClick={() => window.print()}>Print</Button>
        {t.kind === 'invoice' && <Button variant="soft" icon="edit" onClick={() => navigate(`/voucher/${v.type}/${v.id}`)}>Edit</Button>}
      </div>
      {t.kind === 'money' ? <MoneyReceipt v={v} s={settings} party={party} /> : format === 'thermal' ? <Thermal v={v} s={settings} /> : <A4 v={v} s={settings} balance={v.partyId ? balances[v.partyId] : null} />}
      <p className="no-print sub" style={{ textAlign: 'center', marginTop: 12 }}>PDF ke liye: PDF button → printer me "Save as PDF" chunein. WhatsApp par PDF file attach karke bhejein.</p>
    </div>
  );
}

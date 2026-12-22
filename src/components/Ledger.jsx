import { useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { ledgerStatement, partyOpening, VTYPES } from '../lib/books.js';
import { money, fmtDate, amt, toCSV, downloadFile } from '../lib/format.js';
import { DateRange, Button } from './ui.jsx';
import { navigate } from '../lib/router.js';

const drcr = (b) => (b >= 0 ? `${amt(b)} Dr` : `${amt(-b)} Cr`);

/** Ledger statement for party ('party:<id>') or account ('acc:<id>') */
export default function LedgerView({ ledgerKey, opening, title }) {
  const { vouchers } = useData();
  const [range, setRange] = useState({ from: '', to: '' });
  const st = ledgerStatement(ledgerKey, opening, vouchers, range);
  const totalDr = st.rows.reduce((a, r) => a + r.dr, 0), totalCr = st.rows.reduce((a, r) => a + r.cr, 0);
  const exportCsv = () => {
    const rows = [{ date: '', type: 'Opening', number: '', narr: '', dr: '', cr: '', bal: drcr(st.opening) }, ...st.rows.map((r) => ({ date: fmtDate(r.v.date), type: VTYPES[r.v.type].short, number: r.v.number, narr: r.v.narration || r.v.partyName || '', dr: r.dr || '', cr: r.cr || '', bal: drcr(r.balance) }))];
    downloadFile(`${title || 'ledger'}.csv`, toCSV(rows, [{ label: 'Date', key: 'date' }, { label: 'Type', key: 'type' }, { label: 'Voucher No', key: 'number' }, { label: 'Narration', key: 'narr' }, { label: 'Debit', key: 'dr' }, { label: 'Credit', key: 'cr' }, { label: 'Balance', key: 'bal' }]), 'text/csv');
  };
  return (
    <div>
      <div className="row mb">
        <DateRange {...range} onChange={setRange} />
        <span className="spacer" />
        <Button variant="ghost" size="sm" icon="download" onClick={exportCsv}>Excel/CSV</Button>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Date</th><th>Type</th><th>Voucher No.</th><th>Particulars</th><th className="ta-right">Debit</th><th className="ta-right">Credit</th><th className="ta-right">Balance</th></tr></thead>
          <tbody>
            <tr><td colSpan={6} className="bold">Opening Balance</td><td className="ta-right bold">{drcr(st.opening)}</td></tr>
            {st.rows.map((r, i) => (
              <tr key={r.v.id + i} className="clickable" onClick={() => VTYPES[r.v.type].kind === 'invoice' ? navigate(`/voucher/${r.v.type}/${r.v.id}`) : navigate(`/list/${r.v.type}`)}>
                <td>{fmtDate(r.v.date)}</td>
                <td>{VTYPES[r.v.type].short}</td>
                <td>{r.v.number}</td>
                <td className="sub">{[ledgerKey.startsWith('acc:') ? r.v.partyName : '', r.v.narration, r.v.paymentMode && (r.v.type === 'receipt' || r.v.type === 'payment' || r.v.paid) ? r.v.paymentMode : ''].filter(Boolean).join(' · ')}</td>
                <td className="ta-right">{r.dr ? amt(r.dr) : ''}</td>
                <td className="ta-right">{r.cr ? amt(r.cr) : ''}</td>
                <td className="ta-right">{drcr(r.balance)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={4}>Total / Closing</td><td className="ta-right">{amt(totalDr)}</td><td className="ta-right">{amt(totalCr)}</td><td className="ta-right">{drcr(st.closing)}</td></tr></tfoot>
        </table>
      </div>
      <p className="sub mt">Dr balance = humein lena hai / cash-bank me paisa · Cr balance = humein dena hai. Closing: <b>{money(Math.abs(st.closing))} {st.closing >= 0 ? 'Dr' : 'Cr'}</b></p>
    </div>
  );
}

export const partyKey = (p) => ({ ledgerKey: 'party:' + p.id, opening: partyOpening(p), title: p.name });

import { useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { PageHead, Button, Card, Table, SearchBox, Badge, Modal, Tabs, useToast, Empty } from '../components/ui.jsx';
import { PartyForm } from '../components/Forms.jsx';
import LedgerView, { partyKey } from '../components/Ledger.jsx';
import Icon from '../components/Icon.jsx';
import { money, toCSV, downloadFile } from '../lib/format.js';
import { stateName } from '../lib/gst.js';
import { navigate } from '../lib/router.js';

export function waLink(phone, text) {
  const p = String(phone || '').replace(/\D/g, '');
  const full = p.length === 10 ? '91' + p : p;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export default function Parties() {
  const { parties, balances, vouchers, remove, settings } = useData();
  const { toast, confirm } = useToast();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const [edit, setEdit] = useState(null);
  const [ledger, setLedger] = useState(null);

  const ql = q.toLowerCase();
  const rows = parties.filter((p) => (tab === 'all' || p.type === tab || p.type === 'both')
    && (!ql || p.name.toLowerCase().includes(ql) || (p.phone || '').includes(ql) || (p.gstin || '').toLowerCase().includes(ql)));
  const recv = rows.reduce((a, p) => a + Math.max(0, balances[p.id] || 0), 0);
  const pay = rows.reduce((a, p) => a + Math.max(0, -(balances[p.id] || 0)), 0);

  const del = async (p) => {
    if (vouchers.some((v) => v.partyId === p.id)) { toast('Is party ki entries hain, pehle unhe delete karein', 'error'); return; }
    if (await confirm(`"${p.name}" ko delete karein?`)) { await remove('parties', p.id); toast('Party delete ho gayi'); }
  };
  const remind = (p) => {
    const b = balances[p.id] || 0;
    const msg = `Namaste ${p.name} ji,\n${settings.companyName} ki taraf se reminder: aapka ${money(b)} ka bhugtan baaki hai. Kripya jaldi payment karein.${settings.upiId ? `\nUPI: ${settings.upiId}` : ''}\nDhanyavaad 🙏`;
    window.open(waLink(p.phone, msg), '_blank');
  };
  const exportCsv = () => downloadFile('parties.csv', toCSV(rows, [
    { label: 'Name', key: 'name' }, { label: 'Type', key: 'type' }, { label: 'Mobile', key: 'phone' }, { label: 'GSTIN', key: 'gstin' },
    { label: 'State', get: (p) => stateName(p.state) }, { label: 'Address', key: 'address' }, { label: 'Balance', get: (p) => balances[p.id] || 0 },
  ]), 'text/csv');

  return (
    <div>
      <PageHead title="Parties (Customers & Suppliers)" sub={`${parties.length} parties · Lena: ${money(recv)} · Dena: ${money(pay)}`}>
        <Button variant="ghost" icon="download" onClick={exportCsv}>Export</Button>
        <Button icon="plus" onClick={() => setEdit({})}>Nayi Party</Button>
      </PageHead>
      <Card pad={false} title={<Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'Sab' }, { value: 'customer', label: 'Customers' }, { value: 'supplier', label: 'Suppliers' }]} />}
        actions={<SearchBox value={q} onChange={setQ} placeholder="Naam, mobile, GSTIN…" />}>
        {parties.length === 0 ? <Empty icon="users" title="Abhi koi party nahi" text="Customer ya supplier add karein" action={<Button icon="plus" onClick={() => setEdit({})}>Nayi Party</Button>} /> : (
          <Table rows={rows} onRowClick={(p) => setLedger(p)} columns={[
            { label: 'Party', render: (p) => <div><b>{p.name}</b><div className="sub">{p.address || stateName(p.state)}</div></div> },
            { label: 'Type', render: (p) => <Badge tone={p.type === 'supplier' ? 'amber' : p.type === 'both' ? 'sky' : 'indigo'}>{p.type}</Badge> },
            { label: 'Mobile', key: 'phone' },
            { label: 'GSTIN', render: (p) => p.gstin || <span className="sub">Unregistered</span> },
            { label: 'Balance', align: 'right', render: (p) => { const b = balances[p.id] || 0; return b === 0 ? <span className="sub">Settled</span> : <span className={b > 0 ? 'green bold' : 'red bold'}>{money(Math.abs(b))} {b > 0 ? 'Lena' : 'Dena'}</span>; } },
            { label: '', align: 'right', render: (p) => (
              <div className="t-actions" onClick={(e) => e.stopPropagation()}>
                {p.phone && (balances[p.id] || 0) > 0 && <button className="icon-btn" title="WhatsApp reminder" onClick={() => remind(p)}><Icon name="message" size={16} /></button>}
                <button className="icon-btn" title="Edit" onClick={() => setEdit(p)}><Icon name="edit" size={16} /></button>
                <button className="icon-btn danger" title="Delete" onClick={() => del(p)}><Icon name="trash" size={16} /></button>
              </div>
            ) },
          ]} />
        )}
      </Card>
      {edit && <PartyForm open initial={edit} onClose={() => setEdit(null)} />}
      {ledger && (
        <Modal open wide title={`Ledger: ${ledger.name}`} onClose={() => setLedger(null)}
          footer={<>
            <Button variant="ghost" icon="arrowDown" onClick={() => navigate(`/list/receipt?new=1&party=${ledger.id}`)}>Payment In</Button>
            <Button variant="ghost" icon="arrowUp" onClick={() => navigate(`/list/payment?new=1&party=${ledger.id}`)}>Payment Out</Button>
            <Button icon="plus" onClick={() => navigate(`/voucher/${ledger.type === 'supplier' ? 'purchase' : 'sale'}/new?party=${ledger.id}`)}>{ledger.type === 'supplier' ? 'Purchase' : 'Sale'}</Button>
          </>}>
          <LedgerView {...partyKey(ledger)} />
        </Modal>
      )}
    </div>
  );
}

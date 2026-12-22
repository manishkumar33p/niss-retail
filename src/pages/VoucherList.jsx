import { useEffect, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Button, Card, Table, SearchBox, Badge, Modal, Input, Select, Combo, useToast, DateRange, Empty, Textarea } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { money, fmtDate, today, num, toCSV, downloadFile } from '../lib/format.js';
import { VTYPES, PAY_MODES } from '../lib/books.js';
import { navigate, queryParams } from '../lib/router.js';

function payStatus(v) {
  const t = VTYPES[v.type];
  if (!t.party) return null;
  if (!v.partyId) return <Badge tone="green">Paid</Badge>;
  const due = num(v.total) - num(v.paid);
  if (due <= 0.5) return <Badge tone="green">Paid</Badge>;
  if (num(v.paid) > 0) return <Badge tone="amber">Partial</Badge>;
  return <Badge tone="red">Unpaid</Badge>;
}

export function MoneyForm({ type, initial, onClose }) {
  const { parties, accounts, balances, save, number } = useData();
  const { toast } = useToast();
  const t = VTYPES[type];
  const cashBank = accounts.filter((a) => a.group === 'cash' || a.group === 'bank');
  const expenseHeads = accounts.filter((a) => a.group === 'expense');
  const incomeHeads = accounts.filter((a) => a.group === 'income');
  const [f, setF] = useState(() => ({
    date: today(), partyId: '', amount: '', accountId: 'cash', paymentMode: 'Cash', narration: '', reference: '',
    expenseAccountId: expenseHeads[0] ? expenseHeads[0].id : '', gstAmount: 0, fromAccountId: 'cash', toAccountId: 'bank', incomeAccountId: '',
    ...(initial || {}),
  }));
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const party = parties.find((p) => p.id === f.partyId);
  const partyList = parties.filter((p) => type === 'receipt' ? p.type !== 'supplier' || (balances[p.id] || 0) > 0 : p.type !== 'customer' || (balances[p.id] || 0) < 0);
  const submit = async (e) => {
    e.preventDefault();
    if (num(f.amount) <= 0) { toast('Amount daalein', 'error'); return; }
    if ((type === 'payment') && !f.partyId) { toast('Party chunein', 'error'); return; }
    if (type === 'receipt' && !f.partyId && !f.incomeAccountId) { toast('Party ya income head chunein', 'error'); return; }
    if (type === 'contra' && f.fromAccountId === f.toAccountId) { toast('Dono account alag hone chahiye', 'error'); return; }
    const doc = { ...f, type, amount: num(f.amount), gstAmount: num(f.gstAmount), partyName: party ? party.name : '', number: f.number || number(type, f.date) };
    if (type === 'contra') doc.accountId = f.toAccountId;
    await save('vouchers', doc);
    toast(`${t.short} save ho gaya`);
    onClose(doc);
  };
  const accOpts = cashBank.map((a) => ({ value: a.id, label: a.name }));
  return (
    <Modal open title={(f.id ? 'Edit ' : 'Naya ') + t.label} onClose={() => onClose(null)}
      footer={<><Button variant="ghost" onClick={() => onClose(null)}>Cancel</Button><Button type="submit" form="money-form" icon="check">Save</Button></>}>
      <form id="money-form" className="grid g2" onSubmit={submit}>
        <Input label="Date" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} required />
        <Input label="Voucher No." value={f.number || number(type, f.date)} onChange={(e) => set('number', e.target.value)} />
        {(type === 'receipt' || type === 'payment') && (
          <div className="field span2">
            <span className="field-label">Party {type === 'receipt' ? '(jisse paisa mila)' : '(jisko paisa diya)'}</span>
            <Combo items={partyList} value={f.partyId} onSelect={(p) => set('partyId', p.id)} getLabel={(p) => p.name} getSub={(p) => { const b = balances[p.id] || 0; return b ? `${money(Math.abs(b))} ${b > 0 ? 'Lena' : 'Dena'}` : 'Settled'; }} placeholder="Party search karein" autoFocus />
            {party && <span className="field-hint">Current balance: <b>{money(Math.abs(balances[party.id] || 0))} {(balances[party.id] || 0) >= 0 ? 'Dr (lena)' : 'Cr (dena)'}</b></span>}
          </div>
        )}
        {type === 'receipt' && !f.partyId && incomeHeads.length > 0 && (
          <Select label="Ya Other Income head" value={f.incomeAccountId} onChange={(e) => set('incomeAccountId', e.target.value)} options={[{ value: '', label: '— Party se receipt —' }, ...incomeHeads.map((a) => ({ value: a.id, label: a.name }))]} className="span2" />
        )}
        {type === 'expense' && (
          <Select label="Expense Head" value={f.expenseAccountId} onChange={(e) => set('expenseAccountId', e.target.value)} options={expenseHeads.map((a) => ({ value: a.id, label: a.name }))} className="span2" hint="Naya head 'Cash & Bank' page se banayein" />
        )}
        {type === 'contra' ? (
          <>
            <Select label="Kahan se (From)" value={f.fromAccountId} onChange={(e) => set('fromAccountId', e.target.value)} options={accOpts} />
            <Select label="Kahan (To)" value={f.toAccountId} onChange={(e) => set('toAccountId', e.target.value)} options={accOpts} />
          </>
        ) : null}
        <Input label="Amount (₹)" type="number" step="0.01" value={f.amount} onChange={(e) => set('amount', e.target.value)} required autoFocus={type === 'expense' || type === 'contra'} />
        {type === 'expense' && <Input label="GST amount (ITC, optional)" type="number" step="0.01" value={f.gstAmount} onChange={(e) => set('gstAmount', e.target.value)} />}
        {type !== 'contra' && <>
          <Select label={type === 'receipt' ? 'Paisa kahan aaya' : 'Paisa kahan se gaya'} value={f.accountId} onChange={(e) => set('accountId', e.target.value)} options={accOpts} />
          <Select label="Payment Mode" value={f.paymentMode} onChange={(e) => { const m = e.target.value; set('paymentMode', m); if (m === 'Cash') set('accountId', 'cash'); else if (f.accountId === 'cash') set('accountId', (cashBank.find((a) => a.group === 'bank') || {}).id || 'cash'); }} options={PAY_MODES.filter((m) => m !== 'Credit')} />
        </>}
        <Input label="Reference (Cheque / UTR no.)" value={f.reference} onChange={(e) => set('reference', e.target.value)} />
        <Textarea label="Narration" value={f.narration} onChange={(e) => set('narration', e.target.value)} className="span2" />
      </form>
    </Modal>
  );
}

export default function VoucherList({ type, path }) {
  const { vouchers, remove, accounts, parties, save, settings } = useData();
  const { can } = useAuth();
  const { toast, confirm } = useToast();
  const t = VTYPES[type];
  const qp = queryParams(path);
  const [q, setQ] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [money_, setMoney] = useState(null);

  useEffect(() => {
    if (qp.new && t && t.kind === 'money') setMoney({ partyId: qp.party || '' });
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!t) return <Empty title="Galat page" />;
  if (!can(t.perm)) return <Empty icon="shield" title="Access nahi hai" />;

  const ql = q.toLowerCase();
  const rows = vouchers.filter((v) => v.type === type && (!range.from || v.date >= range.from) && (!range.to || v.date <= range.to)
    && (!ql || (v.number || '').toLowerCase().includes(ql) || (v.partyName || '').toLowerCase().includes(ql) || (v.narration || '').toLowerCase().includes(ql)));
  const total = rows.filter((v) => !v.cancelled).reduce((a, v) => a + num(v.total ?? v.amount), 0);
  const accName = (id) => (accounts.find((a) => a.id === id) || {}).name || '';

  const del = async (v) => {
    if (await confirm(`${t.short} ${v.number} delete karein? Ye wapas nahi aayega.`)) { await remove('vouchers', v.id); toast('Delete ho gaya'); }
  };
  const openV = (v) => (t.kind === 'invoice' ? navigate(`/voucher/${type}/${v.id}`) : setMoney(v));
  const convert = (v) => navigate(`/voucher/${t.convertTo}/new?from=${v.id}`);
  const exportCsv = () => downloadFile(`${type}.csv`, toCSV(rows, t.kind === 'invoice' ? [
    { label: 'Date', get: (v) => fmtDate(v.date) }, { label: 'No', key: 'number' }, { label: 'Party', key: 'partyName' }, { label: 'GSTIN', key: 'partyGstin' },
    { label: 'Taxable', key: 'taxable' }, { label: 'CGST', key: 'cgst' }, { label: 'SGST', key: 'sgst' }, { label: 'IGST', key: 'igst' }, { label: 'Total', key: 'total' }, { label: 'Paid', key: 'paid' },
  ] : [
    { label: 'Date', get: (v) => fmtDate(v.date) }, { label: 'No', key: 'number' }, { label: 'Party/Head', get: (v) => v.partyName || accName(v.expenseAccountId) }, { label: 'Amount', key: 'amount' }, { label: 'Mode', key: 'paymentMode' }, { label: 'Narration', key: 'narration' },
  ]), 'text/csv');

  const invoiceCols = [
    { label: 'Date', render: (v) => fmtDate(v.date) },
    { label: 'Number', render: (v) => <b>{v.number}</b> },
    { label: 'Party', render: (v) => <div>{v.partyName}<div className="sub">{v.partyGstin}</div></div> },
    { label: 'Taxable', align: 'right', render: (v) => money(v.taxable) },
    { label: 'GST', align: 'right', render: (v) => money(v.tax) },
    { label: 'Total', align: 'right', render: (v) => <b>{money(v.total)}</b> },
    { label: 'Status', render: (v) => v.cancelled ? <Badge tone="gray">Cancelled</Badge> : v.convertedTo ? <Badge tone="sky">Converted</Badge> : payStatus(v) },
    { label: '', align: 'right', render: (v) => (
      <div className="t-actions" onClick={(e) => e.stopPropagation()}>
        {t.convertTo && !v.convertedTo && <button className="icon-btn" title={`${VTYPES[t.convertTo].short} me badlein`} onClick={() => convert(v)}><Icon name="refresh" size={16} /></button>}
        <button className="icon-btn" title="Print" onClick={() => navigate(`/print/${v.id}`)}><Icon name="printer" size={16} /></button>
        <button className="icon-btn" title="Edit" onClick={() => openV(v)}><Icon name="edit" size={16} /></button>
        <button className="icon-btn danger" title="Delete" onClick={() => del(v)}><Icon name="trash" size={16} /></button>
      </div>
    ) },
  ];
  const moneyCols = [
    { label: 'Date', render: (v) => fmtDate(v.date) },
    { label: 'Number', render: (v) => <b>{v.number}</b> },
    { label: type === 'expense' ? 'Expense Head' : type === 'contra' ? 'From → To' : 'Party', render: (v) => type === 'expense' ? accName(v.expenseAccountId) : type === 'contra' ? `${accName(v.fromAccountId)} → ${accName(v.toAccountId)}` : (v.partyName || accName(v.incomeAccountId)) },
    { label: 'Mode', render: (v) => type === 'contra' ? '-' : <span>{v.paymentMode}<div className="sub">{accName(v.accountId)}</div></span> },
    { label: 'Narration', render: (v) => <span className="sub">{[v.narration, v.reference].filter(Boolean).join(' · ')}</span> },
    { label: 'Amount', align: 'right', render: (v) => <b>{money(num(v.amount) + num(v.gstAmount))}</b> },
    { label: '', align: 'right', render: (v) => (
      <div className="t-actions" onClick={(e) => e.stopPropagation()}>
        {(type === 'receipt' || type === 'payment') && <button className="icon-btn" title="Print receipt" onClick={() => navigate(`/print/${v.id}`)}><Icon name="printer" size={16} /></button>}
        <button className="icon-btn" title="Edit" onClick={() => setMoney(v)}><Icon name="edit" size={16} /></button>
        <button className="icon-btn danger" title="Delete" onClick={() => del(v)}><Icon name="trash" size={16} /></button>
      </div>
    ) },
  ];

  return (
    <div>
      <PageHead title={t.label} sub={`${rows.length} entries · Total ${money(total)}`}>
        <Button variant="ghost" icon="download" onClick={exportCsv}>Export</Button>
        {t.kind === 'invoice'
          ? <Button icon="plus" onClick={() => navigate(`/voucher/${type}/new`)}>Naya {t.short}</Button>
          : <Button icon="plus" onClick={() => setMoney({})}>Naya {t.short}</Button>}
      </PageHead>
      <Card pad={false} title={<DateRange {...range} onChange={setRange} />} actions={<SearchBox value={q} onChange={setQ} placeholder="No., party, narration…" />}>
        {vouchers.filter((v) => v.type === type).length === 0
          ? <Empty icon={t.kind === 'invoice' ? 'file' : 'wallet'} title={`Abhi koi ${t.short} nahi`} action={<Button icon="plus" onClick={() => (t.kind === 'invoice' ? navigate(`/voucher/${type}/new`) : setMoney({}))}>Pehla {t.short} banayein</Button>} />
          : <Table rows={rows} onRowClick={openV} columns={t.kind === 'invoice' ? invoiceCols : moneyCols}
            footer={<tr><td colSpan={t.kind === 'invoice' ? 5 : 5}>Total ({rows.length})</td><td className="ta-right">{money(total)}</td><td colSpan={t.kind === 'invoice' ? 2 : 1} /></tr>} />}
      </Card>
      {money_ && <MoneyForm type={type} initial={money_.id ? money_ : { partyId: money_.partyId || '' }} onClose={() => { setMoney(null); if (qp.new) navigate(`/list/${type}`); }} />}
    </div>
  );
}

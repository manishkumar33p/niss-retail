import { useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { PageHead, Button, Card, Table, Modal, Input, Select, Badge, useToast, Stat } from '../components/ui.jsx';
import LedgerView from '../components/Ledger.jsx';
import Icon from '../components/Icon.jsx';
import { money, num } from '../lib/format.js';
import { ACCOUNT_GROUPS, filterV } from '../lib/books.js';

export default function Accounts() {
  const { accounts, accBalances, save, remove, vouchers } = useData();
  const { toast, confirm } = useToast();
  const [edit, setEdit] = useState(null);
  const [view, setView] = useState(null);

  const money_ = accounts.filter((a) => a.group === 'cash' || a.group === 'bank');
  const others = accounts.filter((a) => !(a.group === 'cash' || a.group === 'bank'));
  const totalCash = money_.filter((a) => a.group === 'cash').reduce((s, a) => s + (accBalances[a.id] || 0), 0);
  const totalBank = money_.filter((a) => a.group === 'bank').reduce((s, a) => s + (accBalances[a.id] || 0), 0);
  const expTotals = {};
  filterV(vouchers, 'expense').forEach((v) => { expTotals[v.expenseAccountId] = (expTotals[v.expenseAccountId] || 0) + num(v.amount); });

  const submit = async (e) => {
    e.preventDefault();
    await save('accounts', { ...edit, openingBalance: num(edit.openingBalance) });
    toast('Account save ho gaya');
    setEdit(null);
  };
  const del = async (a) => {
    if (a.system) { toast('System account delete nahi ho sakta', 'error'); return; }
    if (vouchers.some((v) => [v.accountId, v.expenseAccountId, v.fromAccountId, v.toAccountId, v.incomeAccountId].includes(a.id))) { toast('Is account ki entries hain', 'error'); return; }
    if (await confirm(`"${a.name}" delete karein?`)) { await remove('accounts', a.id); toast('Delete ho gaya'); }
  };
  const groupLabel = (g) => (ACCOUNT_GROUPS.find((x) => x.id === g) || {}).label || g;

  return (
    <div>
      <PageHead title="Cash, Bank & Ledger Accounts" sub="Cash book, bank book, expense heads">
        <a className="btn btn-ghost" href="#/list/contra?new=1"><Icon name="refresh" size={16} />Cash ↔ Bank (Contra)</a>
        <Button icon="plus" onClick={() => setEdit({ name: '', group: 'bank', openingBalance: 0 })}>Naya Account</Button>
      </PageHead>
      <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
        <Stat label="Total Cash in Hand" value={money(totalCash)} icon="wallet" tone="green" />
        <Stat label="Total Bank Balance" value={money(totalBank)} icon="bank" tone="indigo" />
        <Stat label="Cash + Bank" value={money(totalCash + totalBank)} icon="rupee" tone="amber" />
      </div>
      <Card title="Cash & Bank Accounts" pad={false}>
        <Table rows={money_} onRowClick={(a) => setView(a)} columns={[
          { label: 'Account', render: (a) => <b>{a.name}</b> },
          { label: 'Type', render: (a) => <Badge tone={a.group === 'cash' ? 'green' : 'indigo'}>{groupLabel(a.group)}</Badge> },
          { label: 'Details', render: (a) => <span className="sub">{[a.bankAccount, a.ifsc].filter(Boolean).join(' · ')}</span> },
          { label: 'Opening', align: 'right', render: (a) => money(a.openingBalance) },
          { label: 'Current Balance', align: 'right', render: (a) => <b className={(accBalances[a.id] || 0) < 0 ? 'red' : ''}>{money(accBalances[a.id])}</b> },
          { label: '', align: 'right', render: (a) => <div className="t-actions" onClick={(e) => e.stopPropagation()}><button className="icon-btn" onClick={() => setEdit(a)}><Icon name="edit" size={16} /></button><button className="icon-btn danger" onClick={() => del(a)}><Icon name="trash" size={16} /></button></div> },
        ]} />
      </Card>
      <Card title="Expense / Income / Other Heads" pad={false} className="mt">
        <Table rows={others} columns={[
          { label: 'Account', render: (a) => <b>{a.name}</b> },
          { label: 'Group', render: (a) => <Badge tone={a.group === 'expense' ? 'red' : a.group === 'income' ? 'green' : 'gray'}>{groupLabel(a.group)}</Badge> },
          { label: 'Total (all time)', align: 'right', render: (a) => a.group === 'expense' ? money(expTotals[a.id] || 0) : '-' },
          { label: '', align: 'right', render: (a) => <div className="t-actions"><button className="icon-btn" onClick={() => setEdit(a)}><Icon name="edit" size={16} /></button><button className="icon-btn danger" onClick={() => del(a)}><Icon name="trash" size={16} /></button></div> },
        ]} />
      </Card>
      {edit && (
        <Modal open title={edit.id ? 'Account edit' : 'Naya Account'} onClose={() => setEdit(null)}
          footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" form="acc-form">Save</Button></>}>
          <form id="acc-form" className="grid g2" onSubmit={submit}>
            <Input label="Account ka naam" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className="span2" autoFocus />
            <Select label="Group" value={edit.group} onChange={(e) => setEdit({ ...edit, group: e.target.value })} options={ACCOUNT_GROUPS.map((g) => ({ value: g.id, label: g.label }))} disabled={edit.system} />
            <Input label="Opening Balance" type="number" step="0.01" value={edit.openingBalance || 0} onChange={(e) => setEdit({ ...edit, openingBalance: e.target.value })} />
            {edit.group === 'bank' && <>
              <Input label="Bank A/c No." value={edit.bankAccount || ''} onChange={(e) => setEdit({ ...edit, bankAccount: e.target.value })} />
              <Input label="IFSC" value={edit.ifsc || ''} onChange={(e) => setEdit({ ...edit, ifsc: e.target.value.toUpperCase() })} />
            </>}
          </form>
        </Modal>
      )}
      {view && (
        <Modal open wide title={`${view.name} – Book`} onClose={() => setView(null)}>
          <LedgerView ledgerKey={'acc:' + view.id} opening={num(view.openingBalance)} title={view.name} />
        </Modal>
      )}
    </div>
  );
}

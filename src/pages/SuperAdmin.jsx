import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Button, Card, Table, Modal, Input, Select, Badge, Stat, SearchBox, useToast } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { PLANS, BRAND } from '../config/brand.js';
import { fmtDate, today, uid } from '../lib/format.js';

const addYear = (d) => { const x = new Date(d && d > today() ? d : today()); x.setFullYear(x.getFullYear() + 1); return x.toISOString().slice(0, 10); };
const daysLeft = (d) => (d ? Math.ceil((new Date(d) - new Date(today())) / 86400000) : null);

export default function SuperAdmin() {
  const { backend } = useAuth();
  const { toast, confirm } = useToast();
  const [tenants, setTenants] = useState([]);
  const [stats, setStats] = useState({});
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const list = (await backend.listTenants()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    setTenants(list);
    const s = {};
    await Promise.all(list.map(async (t) => { s[t.id] = await backend.tenantStats(t.id); }));
    setStats(s);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (edit.id) {
        const { password, ...rest } = edit;
        await backend.saveTenant(rest);
        if (edit.ownerUid) await backend.setProfile(edit.ownerUid, { name: edit.ownerName, active: edit.active !== false });
      } else {
        if (!edit.password || edit.password.length < 6) throw new Error('Password kam se kam 6 characters ka rakhein');
        const tenantId = 't_' + uid().slice(0, 12);
        const ownerUid = await backend.createUser(edit.email, edit.password);
        const { password, ...rest } = edit;
        await backend.saveTenant({ ...rest, id: tenantId, email: edit.email.toLowerCase(), ownerUid, active: true, createdAt: new Date().toISOString() });
        await backend.setProfile(ownerUid, { role: 'owner', tenantId, name: edit.ownerName || edit.name, email: edit.email.toLowerCase(), active: true, password: edit.password });
        toast(`Client ban gaya – Login: ${edit.email}`);
      }
      setEdit(null);
      load();
    } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  const extend = async (t) => {
    const nx = addYear(t.expiry);
    if (await confirm(`${t.name} ka subscription ${fmtDate(nx)} tak badhayein?`, { danger: false, okText: 'Haan, renew karein' })) {
      await backend.saveTenant({ ...t, expiry: nx, active: true }); toast('Renew ho gaya'); load();
    }
  };
  const toggle = async (t) => {
    if (await confirm(`${t.name} ko ${t.active === false ? 'chalu' : 'band'} karein?`, { danger: t.active !== false })) {
      await backend.saveTenant({ ...t, active: t.active === false }); load();
    }
  };
  const resetPw = async (t) => {
    try { await backend.resetPassword(t.email); toast('Password reset email bhej diya'); } catch (e) { toast(e.message, 'error'); }
  };

  const ql = q.toLowerCase();
  const rows = tenants.filter((t) => !ql || (t.name || '').toLowerCase().includes(ql) || (t.email || '').toLowerCase().includes(ql) || (t.phone || '').includes(ql));
  const active = tenants.filter((t) => t.active !== false && (!t.expiry || t.expiry >= today())).length;
  const expiring = tenants.filter((t) => { const d = daysLeft(t.expiry); return d != null && d >= 0 && d <= 30; }).length;
  const expired = tenants.filter((t) => t.expiry && t.expiry < today()).length;

  return (
    <div>
      <PageHead title="Super Admin – Clients" sub={`${BRAND.name} ke sabhi business accounts`}>
        <Button variant="ghost" icon="refresh" onClick={load}>Refresh</Button>
        <Button icon="plus" onClick={() => setEdit({ name: '', ownerName: '', email: '', password: '', phone: '', plan: 'standard', expiry: addYear(today()), backupEmail: '', city: '' })}>Naya Client</Button>
      </PageHead>
      <div className="stats">
        <Stat label="Total Clients" value={tenants.length} icon="users" tone="indigo" />
        <Stat label="Active" value={active} icon="check" tone="green" />
        <Stat label="30 din me expire" value={expiring} icon="calendar" tone="amber" />
        <Stat label="Expired" value={expired} icon="alert" tone="red" />
      </div>
      <Card pad={false} title="Clients" actions={<SearchBox value={q} onChange={setQ} placeholder="Business, email, mobile…" />}>
        <Table rows={rows} columns={[
          { label: 'Business', render: (t) => <div><b>{t.name}</b><div className="sub">{t.ownerName} · {t.phone}{t.city ? ` · ${t.city}` : ''}</div></div> },
          { label: 'Login Email', render: (t) => <div>{t.email}<div className="sub">Backup: {t.backupEmail || '-'}</div></div> },
          { label: 'Plan', render: (t) => <Badge tone="indigo">{(PLANS.find((p) => p.id === t.plan) || {}).name || t.plan}</Badge> },
          { label: 'Expiry', render: (t) => { const d = daysLeft(t.expiry); return <div>{fmtDate(t.expiry)}<div className={'sub ' + (d < 0 ? 'red' : d <= 30 ? 'amber' : '')}>{d == null ? '' : d < 0 ? `${-d} din pehle expire` : `${d} din baaki`}</div></div>; } },
          { label: 'Usage', render: (t) => stats[t.id] ? <span className="sub">{stats[t.id].vouchers} bills · {stats[t.id].parties} parties · {stats[t.id].items} items</span> : '…' },
          { label: 'Status', render: (t) => <Badge tone={t.active === false ? 'red' : t.expiry && t.expiry < today() ? 'amber' : 'green'}>{t.active === false ? 'Band' : t.expiry && t.expiry < today() ? 'Expired' : 'Active'}</Badge> },
          { label: '', align: 'right', render: (t) => (
            <div className="t-actions">
              <button className="icon-btn" title="Edit" onClick={() => setEdit(t)}><Icon name="edit" size={16} /></button>
              <button className="icon-btn" title="1 saal renew" onClick={() => extend(t)}><Icon name="calendar" size={16} /></button>
              <button className="icon-btn" title="Password reset email" onClick={() => resetPw(t)}><Icon name="key" size={16} /></button>
              <button className="icon-btn danger" title={t.active === false ? 'Chalu karein' : 'Band karein'} onClick={() => toggle(t)}><Icon name={t.active === false ? 'check' : 'x'} size={16} /></button>
            </div>
          ) },
        ]} />
      </Card>
      {edit && (
        <Modal open wide title={edit.id ? `Edit: ${edit.name}` : 'Naya Client (Business) banayein'} onClose={() => setEdit(null)}
          footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" form="tenant-form" disabled={busy}>{busy ? 'Save ho raha hai…' : edit.id ? 'Save' : 'Client banayein'}</Button></>}>
          <form id="tenant-form" className="grid g2" onSubmit={submit}>
            <Input label="Business / Shop Name" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <Input label="Owner Name" required value={edit.ownerName} onChange={(e) => setEdit({ ...edit, ownerName: e.target.value })} />
            <Input label="Login Email (ID)" type="email" required value={edit.email} disabled={!!edit.id} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
            {!edit.id && <Input label="Password" type="text" required value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} hint="Client ko ye ID/password dein" />}
            <Input label="Mobile" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            <Input label="City" value={edit.city || ''} onChange={(e) => setEdit({ ...edit, city: e.target.value })} />
            <Select label="Plan" value={edit.plan} onChange={(e) => setEdit({ ...edit, plan: e.target.value })} options={PLANS.map((p) => ({ value: p.id, label: `${p.name} (${p.users} user)` }))} />
            <Input label="Subscription Expiry" type="date" required value={edit.expiry} onChange={(e) => setEdit({ ...edit, expiry: e.target.value })} />
            <Input label="Backup Email (Google Drive share)" type="email" value={edit.backupEmail} onChange={(e) => setEdit({ ...edit, backupEmail: e.target.value })} hint="Is email par backups dikhenge" className="span2" />
          </form>
        </Modal>
      )}
    </div>
  );
}

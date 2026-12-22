import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Button, Card, Table, Modal, Input, Badge, useToast } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { PERMISSIONS, PLANS } from '../config/brand.js';

export default function Staff() {
  const { backend, profile, tenant } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState([]);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const plan = PLANS.find((p) => p.id === (tenant && tenant.plan)) || PLANS[0];
  const load = async () => setUsers(await backend.listUsers(profile.tenantId));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (edit.uid) {
        await backend.setProfile(edit.uid, { name: edit.name, permissions: edit.permissions, active: edit.active !== false });
      } else {
        if (users.length >= plan.users) throw new Error(`${plan.name} plan me ${plan.users} user tak allowed hain. Plan upgrade ke liye NISS Technology se sampark karein.`);
        if (!edit.password || edit.password.length < 6) throw new Error('Password kam se kam 6 characters');
        const uid = await backend.createUser(edit.email, edit.password);
        await backend.setProfile(uid, { role: 'staff', tenantId: profile.tenantId, name: edit.name, email: edit.email.toLowerCase(), permissions: edit.permissions, active: true, password: edit.password });
      }
      toast('Staff save ho gaya');
      setEdit(null);
      load();
    } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  const toggle = async (u) => { await backend.setProfile(u.uid, { active: u.active === false }); load(); };
  const perm = (id) => setEdit((p) => ({ ...p, permissions: p.permissions.includes(id) ? p.permissions.filter((x) => x !== id) : [...p.permissions, id] }));

  return (
    <div>
      <PageHead title="Staff & Users" sub={`${plan.name} plan · ${users.length}/${plan.users} users`}>
        <Button icon="plus" onClick={() => setEdit({ name: '', email: '', password: '', permissions: ['sales'] })}>Naya Staff</Button>
      </PageHead>
      <Card pad={false}>
        <Table rows={users} rowKey={(u) => u.uid} columns={[
          { label: 'Naam', render: (u) => <div><b>{u.name}</b><div className="sub">{u.email}</div></div> },
          { label: 'Role', render: (u) => <Badge tone={u.role === 'owner' ? 'indigo' : 'gray'}>{u.role === 'owner' ? 'Owner' : 'Staff'}</Badge> },
          { label: 'Permissions', render: (u) => u.role === 'owner' ? 'Sab kuch' : (u.permissions || []).map((p) => (PERMISSIONS.find((x) => x.id === p) || {}).label).filter(Boolean).join(', ') },
          { label: 'Status', render: (u) => <Badge tone={u.active === false ? 'red' : 'green'}>{u.active === false ? 'Band' : 'Active'}</Badge> },
          { label: '', align: 'right', render: (u) => u.role === 'owner' ? null : (
            <div className="t-actions">
              <button className="icon-btn" title="Edit" onClick={() => setEdit({ ...u, permissions: u.permissions || [] })}><Icon name="edit" size={16} /></button>
              <Button size="sm" variant="ghost" onClick={() => toggle(u)}>{u.active === false ? 'Chalu karein' : 'Band karein'}</Button>
            </div>
          ) },
        ]} />
      </Card>
      {edit && (
        <Modal open title={edit.uid ? 'Staff edit' : 'Naya Staff user'} onClose={() => setEdit(null)}
          footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" form="staff-form" disabled={busy}>Save</Button></>}>
          <form id="staff-form" className="grid g2" onSubmit={submit}>
            <Input label="Naam" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className="span2" />
            <Input label="Login Email" type="email" required value={edit.email} disabled={!!edit.uid} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
            {!edit.uid && <Input label="Password" type="text" required value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} hint="Min 6 characters" />}
            <div className="span2">
              <div className="field-label mb">Permissions (staff kya-kya kar sakta hai)</div>
              <div className="perm-grid">
                {PERMISSIONS.map((p) => <label key={p.id} className="check"><input type="checkbox" checked={edit.permissions.includes(p.id)} onChange={() => perm(p.id)} />{p.label}</label>)}
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

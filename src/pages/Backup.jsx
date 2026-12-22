import { useEffect, useRef, useState } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Button, Card, useToast, Badge } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { downloadFile } from '../lib/format.js';
import { COLLECTIONS } from '../lib/seed.js';
import { BRAND } from '../config/brand.js';

export async function makeBackup(backend, tenantId, tenant) {
  const data = await backend.exportTenant(tenantId);
  return { app: BRAND.name, version: 1, tenantId, tenant: tenant ? { name: tenant.name, email: tenant.email } : null, createdAt: new Date().toISOString(), data };
}

export const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const statusBadge = (s) => (!s || s === 'skipped' ? <Badge tone="gray">Nahi hua</Badge>
  : s === 'ok' ? <Badge tone="green">✔ Ho gaya</Badge> : <Badge tone="red">Error</Badge>);

export default function Backup() {
  const { backend, tenantId, vouchers, parties, items } = useData();
  const { tenant, isOwner } = useAuth();
  const { toast, confirm } = useToast();
  const [busy, setBusy] = useState('');
  const [info, setInfo] = useState(tenant);
  const fileRef = useRef(null);
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const safeName = (tenant ? tenant.name : 'business').replace(/[^a-z0-9]+/gi, '-');
  const last = info && info.lastBackup;

  const reload = async () => setInfo(await backend.getTenant(tenantId));
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async () => {
    setBusy('dl');
    const b = await makeBackup(backend, tenantId, tenant);
    downloadFile(`${safeName}-backup-${stamp()}.json`, JSON.stringify(b), 'application/json');
    setBusy(''); toast('Backup download ho gaya');
  };
  const cloudNow = async () => {
    setBusy('cloud');
    try {
      const r = await backend.backupNow();
      const mine = (r.results || [])[0] || {};
      if (mine.drive === 'ok') toast('Google Drive + Cloud par backup ho gaya');
      else toast('Cloud backup hua, Drive: ' + (mine.drive || r.driveError || 'nahi hua'), 'error');
      await reload();
    } catch (e) { toast(e.message, 'error'); }
    setBusy('');
  };
  const restore = async (file) => {
    try {
      const b = JSON.parse(await file.text());
      if (!b.data || !b.data.vouchers) throw new Error('Ye sahi backup file nahi hai');
      if (!(await confirm(`Restore karne par abhi ka sara data (${vouchers.length} vouchers, ${parties.length} parties, ${items.length} items) hat jayega aur backup (${fmtWhen(b.createdAt)}) wala data aa jayega. Aage badhein?`))) return;
      setBusy('restore');
      for (const c of COLLECTIONS) {
        await backend.clearCollection(tenantId, c);
        if (b.data[c] && b.data[c].length) await backend.putMany(tenantId, c, b.data[c]);
      }
      toast('Data restore ho gaya');
    } catch (e) { toast(e.message, 'error'); }
    setBusy('');
  };

  return (
    <div>
      <PageHead title="Backup & Restore" sub="Aapka data teen jagah safe rehta hai" />
      <div className="grid g2">
        <Card title="Automatic Backup – har 2 ghante">
          <p className="muted" style={{ marginTop: 0 }}>Server har 2 ghante apne aap aapka poora data <b>Google Drive</b> aur <b>Firebase Cloud Storage</b> dono me save karta hai. Software band ho tab bhi backup hota hai. 30 din tak ke backup rakhe jaate hain.</p>
          <div className="list-row"><span>Aakhri backup</span><b>{fmtWhen(last && last.at)}</b></div>
          <div className="list-row"><span>Google Drive</span>{statusBadge(last && last.drive)}</div>
          <div className="list-row"><span>Firebase Cloud Storage</span>{statusBadge(last && last.storage)}</div>
          <div className="list-row"><span>Drive folder kis email ke saath share hai</span><b>{(info && (info.driveSharedWith || info.backupEmail)) || '—'}</b></div>
          {last && last.drive && last.drive.startsWith('error') && <div className="alert alert-warn mt"><Icon name="alert" size={16} />{last.drive.replace('error: ', '')}</div>}
          {isOwner && <Button className="mt" icon="cloud" onClick={cloudNow} disabled={!!busy}>{busy === 'cloud' ? 'Backup ho raha hai…' : 'Abhi Backup karein'}</Button>}
        </Card>
        <Card title="Computer me Download">
          <p className="muted" style={{ marginTop: 0 }}>Pura data ek file me download karein aur pen-drive ya email me safe rakhein.</p>
          <Button variant="soft" icon="download" onClick={download} disabled={!!busy}>{busy === 'dl' ? 'Ban raha hai…' : 'Backup Download'}</Button>
        </Card>
      </div>
      {isOwner && (
        <Card title="Restore (backup file se data wapas laayein)" className="mt">
          <div className="alert alert-warn mb"><Icon name="alert" size={16} />Restore karne se abhi ka data replace ho jayega. Pehle current data ka backup download kar lein. Google Drive wali .json file bhi yahan restore ho sakti hai.</div>
          <Button variant="danger" icon="upload" onClick={() => fileRef.current && fileRef.current.click()} disabled={!!busy}>{busy === 'restore' ? 'Restore ho raha hai…' : 'Backup file se Restore'}</Button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { if (e.target.files[0]) restore(e.target.files[0]); e.target.value = ''; }} />
        </Card>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { PageHead, Button, Card, Input, Table, useToast } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { downloadFile } from '../lib/format.js';
import { BRAND } from '../config/brand.js';
import { fmtWhen, statusBadge } from './Backup.jsx';

export default function AdminBackup() {
  const { backend } = useAuth();
  const { toast } = useToast();
  const [busy, setBusy] = useState('');
  const [cfg, setCfg] = useState({ clientId: '', clientSecret: '', refreshToken: '', rootFolderName: 'NISS Retail Backups' });
  const [saved, setSaved] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [run, setRun] = useState(null);
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

  const load = async () => {
    const c = await backend.getDriveConfig().catch(() => null);
    setSaved(c);
    if (c) setCfg((p) => ({ ...p, clientId: c.clientId, rootFolderName: c.rootFolderName || p.rootFolderName }));
    setTenants((await backend.listTenants()).sort((a, b) => (a.name || '').localeCompare(b.name || '')));
    setRun(await backend.getBackupStatus().catch(() => null));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e) => {
    e.preventDefault();
    if (!cfg.clientId) { toast('Client ID daalein', 'error'); return; }
    if (!saved?.hasSecret && !cfg.clientSecret) { toast('Client Secret daalein', 'error'); return; }
    if (!saved?.hasToken && !cfg.refreshToken) { toast('Refresh Token daalein', 'error'); return; }
    setBusy('save');
    try {
      await backend.saveDriveConfig({ ...cfg, resetFolder: saved && saved.rootFolderName && saved.rootFolderName !== cfg.rootFolderName });
      setCfg((p) => ({ ...p, clientSecret: '', refreshToken: '' }));
      toast('Google Drive settings save ho gayi');
      await load();
    } catch (err) { toast(err.message, 'error'); }
    setBusy('');
  };
  const backupNow = async () => {
    setBusy('run');
    try {
      const r = await backend.backupNow();
      if (r.driveError) toast('Drive: ' + r.driveError, 'error');
      else toast(`${r.results.length} clients ka backup Drive + Cloud par ho gaya`);
      await load();
    } catch (err) { toast(err.message, 'error'); }
    setBusy('');
  };
  const downloadAll = async () => {
    setBusy('dl');
    try {
      const out = [];
      for (const t of tenants) out.push({ tenant: t, data: await backend.exportTenant(t.id) });
      downloadFile(`${BRAND.name.replace(/\s/g, '-')}-ALL-${stamp()}.json`, JSON.stringify({ app: BRAND.name, createdAt: new Date().toISOString(), tenants: out }), 'application/json');
      toast('Sab clients ka backup download');
    } catch (err) { toast(err.message, 'error'); }
    setBusy('');
  };
  const connected = saved && saved.clientId && saved.hasSecret && saved.hasToken;

  return (
    <div>
      <PageHead title="Backups (Sab Clients)" sub="Har 2 ghante automatic: Google Drive + Firebase Cloud Storage">
        <Button variant="ghost" icon="download" onClick={downloadAll} disabled={!!busy}>{busy === 'dl' ? 'Ban raha hai…' : 'Sabka Download'}</Button>
        <Button icon="cloud" onClick={backupNow} disabled={!!busy || !connected}>{busy === 'run' ? 'Backup chal raha hai…' : 'Abhi sabka Backup'}</Button>
      </PageHead>

      <div className="grid g2">
        <Card title={<span className="row"><Icon name="cloud" size={17} />Google Drive connection</span>}>
          <div className={'alert ' + (connected ? 'alert-success' : 'alert-warn') + ' mb'}>
            <Icon name={connected ? 'check' : 'alert'} size={16} />
            {connected ? `Connected – backup "${saved.rootFolderName || 'NISS Retail Backups'}" folder me ja raha hai` : 'Abhi connect nahi hai – neeche 3 details daalein (README ka "Google Drive backup" step dekhein)'}
          </div>
          <form className="grid" onSubmit={save}>
            <Input label="OAuth Client ID" value={cfg.clientId} onChange={(e) => setCfg({ ...cfg, clientId: e.target.value })} placeholder="xxxx.apps.googleusercontent.com" />
            <Input label="Client Secret" type="password" autoComplete="off" value={cfg.clientSecret} onChange={(e) => setCfg({ ...cfg, clientSecret: e.target.value })} placeholder={saved?.hasSecret ? '•••••• (saved – badalna ho to hi likhein)' : 'GOCSPX-…'} />
            <Input label="Refresh Token" type="password" autoComplete="off" value={cfg.refreshToken} onChange={(e) => setCfg({ ...cfg, refreshToken: e.target.value })} placeholder={saved?.hasToken ? '•••••• (saved – badalna ho to hi likhein)' : '1//0…'} />
            <Input label="Drive me main folder ka naam" value={cfg.rootFolderName} onChange={(e) => setCfg({ ...cfg, rootFolderName: e.target.value })} />
            <Button type="submit" disabled={!!busy}>{busy === 'save' ? 'Save ho raha hai…' : 'Save'}</Button>
          </form>
          <p className="sub mt">Ye details sirf Super Admin dekh sakta hai. Backup isi Google account ki Drive me jayega jisse Refresh Token banaya gaya hai.</p>
        </Card>
        <Card title="Kaise kaam karta hai">
          <div className="list-row"><span>Automatic backup</span><b>Har 2 ghante (server par)</b></div>
          <div className="list-row"><span>Kahan</span><b>Google Drive + Firebase Storage</b></div>
          <div className="list-row"><span>Har client ka folder</span><b>Alag, client ke backup email ke saath share</b></div>
          <div className="list-row"><span>Kitne din rakhe jaate hain</span><b>30 din</b></div>
          <div className="list-row"><span>Aakhri automatic run</span><b>{fmtWhen(run && run.lastRun)}</b></div>
          {run && run.driveError && <div className="alert alert-warn mt"><Icon name="alert" size={16} />{run.driveError}</div>}
        </Card>
      </div>

      <Card title="Har client ka backup status" pad={false} className="mt">
        <Table rows={tenants} columns={[
          { label: 'Client', render: (t) => <div><b>{t.name}</b><div className="sub">{t.email}</div></div> },
          { label: 'Backup email (Drive share)', render: (t) => t.backupEmail || <span className="sub">— nahi diya</span> },
          { label: 'Aakhri backup', render: (t) => fmtWhen(t.lastBackup && t.lastBackup.at) },
          { label: 'Drive', render: (t) => <span title={t.lastBackup && t.lastBackup.drive}>{statusBadge(t.lastBackup && t.lastBackup.drive)}</span> },
          { label: 'Cloud Storage', render: (t) => <span title={t.lastBackup && t.lastBackup.storage}>{statusBadge(t.lastBackup && t.lastBackup.storage)}</span> },
          { label: 'Drive folder', render: (t) => t.driveFolderId ? <a href={`https://drive.google.com/drive/folders/${t.driveFolderId}`} target="_blank" rel="noreferrer">Kholein ↗</a> : '—' },
        ]} />
      </Card>
    </div>
  );
}

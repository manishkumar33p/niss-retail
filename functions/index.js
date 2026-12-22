// NISS Retail – automatic backup (server par, app khula ho ya band)
// Har 2 ghante har client ka poora data:
//   1) Google Drive  → "NISS Retail Backups/<Client naam>/" (client ke backup email ke saath share)
//   2) Firebase Storage → backups/<clientId>/  (alag jagah, extra safety)
// 30 din se purane backup dono jagah se apne aap delete.
//
// Drive connection (Client ID, Secret, Refresh token) Super Admin → Backups page se
// Firestore "system/drive" me save hota hai.
//
// Deploy: cd functions && npm install && cd .. && firebase deploy --only functions

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const admin = require('firebase-admin');

admin.initializeApp();
setGlobalOptions({ region: 'asia-south1' });

const SUPER_ADMIN = 'manishkumar33p@gmail.com'; // src/config/brand.js jaisa
const COLLECTIONS = ['parties', 'items', 'accounts', 'vouchers', 'meta', 'staff'];
const KEEP_DAYS = 30;
const FOLDER_MIME = 'application/vnd.google-apps.folder';

const db = admin.firestore();
const stampNow = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const safe = (s) => String(s || '').replace(/[\\/'"]/g, ' ').trim() || 'Client';

/* ---------------- Google Drive (REST) ---------------- */
async function getDriveConfig() {
  const s = await db.doc('system/drive').get();
  const c = s.exists ? s.data() : null;
  if (!c || !c.clientId || !c.clientSecret || !c.refreshToken) return null;
  return c;
}

async function getAccessToken(cfg) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId, client_secret: cfg.clientSecret,
      refresh_token: cfg.refreshToken, grant_type: 'refresh_token',
    }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error('Google token error: ' + (j.error_description || j.error || r.status));
  return j.access_token;
}

async function drive(token, url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (r.status === 204) return {};
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { raw: text }; }
  if (!r.ok) throw new Error(`Drive ${r.status}: ${(j.error && j.error.message) || text.slice(0, 200)}`);
  return j;
}

async function findOrCreateFolder(token, name, parentId) {
  const q = [`name='${name}'`, `mimeType='${FOLDER_MIME}'`, 'trashed=false', parentId ? `'${parentId}' in parents` : null].filter(Boolean).join(' and ');
  const res = await drive(token, `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)`);
  if (res.files && res.files.length) return res.files[0].id;
  const f = await drive(token, 'https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }),
  });
  return f.id;
}

async function uploadJson(token, folderId, name, obj) {
  const boundary = 'niss' + Date.now();
  const meta = { name, parents: [folderId], mimeType: 'application/json' };
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`
    + `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(obj)}\r\n--${boundary}--`;
  return drive(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
  });
}

async function shareFolder(token, folderId, email) {
  await drive(token, `https://www.googleapis.com/drive/v3/files/${folderId}/permissions?sendNotificationEmail=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'user', emailAddress: email }),
  });
}

async function cleanupDrive(token, folderId) {
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
  const q = `'${folderId}' in parents and trashed=false and createdTime < '${cutoff}' and mimeType != '${FOLDER_MIME}'`;
  const res = await drive(token, `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=200`);
  for (const f of res.files || []) {
    await drive(token, `https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'DELETE' }).catch(() => null);
  }
}

/* ---------------- Backup logic ---------------- */
async function exportTenant(tRef) {
  const data = {};
  for (const c of COLLECTIONS) {
    const snap = await tRef.collection(c).get();
    data[c] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return data;
}

async function backupTenant(tDoc, ctx) {
  const t = tDoc.data();
  const payload = { app: 'NISS Retail', version: 1, tenantId: tDoc.id, tenant: t, createdAt: new Date().toISOString(), data: await exportTenant(tDoc.ref) };
  const fileName = `${safe(t.name)}-${ctx.stamp}.json`;
  const status = { at: new Date().toISOString(), drive: 'skipped', storage: 'skipped' };

  // 1) Firebase Storage
  try {
    await admin.storage().bucket().file(`backups/${tDoc.id}/${fileName}`)
      .save(JSON.stringify(payload), { contentType: 'application/json', resumable: false });
    status.storage = 'ok';
  } catch (e) { status.storage = 'error: ' + e.message.slice(0, 150); }

  // 2) Google Drive
  if (ctx.token) {
    try {
      let folderId = t.driveFolderId;
      if (!folderId) {
        folderId = await findOrCreateFolder(ctx.token, `${safe(t.name)} (${tDoc.id})`, ctx.rootId);
      }
      await uploadJson(ctx.token, folderId, fileName, payload);
      const update = { driveFolderId: folderId };
      const email = (t.backupEmail || '').trim().toLowerCase();
      if (email && email !== (t.driveSharedWith || '')) {
        try { await shareFolder(ctx.token, folderId, email); update.driveSharedWith = email; }
        catch (e) { status.shareError = e.message.slice(0, 150); }
      }
      await cleanupDrive(ctx.token, folderId).catch(() => null);
      await tDoc.ref.set(update, { merge: true });
      status.drive = 'ok';
    } catch (e) { status.drive = 'error: ' + e.message.slice(0, 150); }
  } else if (ctx.driveError) {
    status.drive = 'error: ' + ctx.driveError;
  }

  await tDoc.ref.set({ lastBackup: status }, { merge: true });
  return { tenantId: tDoc.id, name: t.name, ...status };
}

async function cleanupStorage() {
  const [files] = await admin.storage().bucket().getFiles({ prefix: 'backups/' });
  const cutoff = Date.now() - KEEP_DAYS * 86400000;
  await Promise.all(files.filter((f) => new Date(f.metadata.timeCreated).getTime() < cutoff).map((f) => f.delete().catch(() => null)));
}

async function runBackup(onlyTenantId) {
  const ctx = { stamp: stampNow(), token: null, rootId: null, driveError: null };
  const cfg = await getDriveConfig();
  if (cfg) {
    try {
      ctx.token = await getAccessToken(cfg);
      ctx.rootId = cfg.rootFolderId || await findOrCreateFolder(ctx.token, cfg.rootFolderName || 'NISS Retail Backups', null);
      if (!cfg.rootFolderId) await db.doc('system/drive').set({ rootFolderId: ctx.rootId }, { merge: true });
    } catch (e) { ctx.driveError = e.message.slice(0, 200); ctx.token = null; }
  } else {
    ctx.driveError = 'Google Drive connect nahi hai (Super Admin → Backups me details daalein)';
  }
  const docs = onlyTenantId
    ? [await db.doc(`tenants/${onlyTenantId}`).get()].filter((d) => d.exists)
    : (await db.collection('tenants').get()).docs;
  const results = [];
  for (const d of docs) results.push(await backupTenant(d, ctx));
  if (!onlyTenantId) await cleanupStorage().catch(() => null);
  await db.doc('system/backupStatus').set({ lastRun: new Date().toISOString(), count: results.length, driveError: ctx.driveError || null }, { merge: true });
  return { ok: true, driveError: ctx.driveError, results };
}

// Har 2 ghante apne aap
exports.backupAllTenants = onSchedule(
  { schedule: 'every 2 hours', timeZone: 'Asia/Kolkata', timeoutSeconds: 540, memory: '512MiB' },
  async () => { const r = await runBackup(); console.log(`Backup done: ${r.results.length} clients`, r.driveError || ''); },
);

// "Abhi backup karein" button (Super admin = sab / ek client, Owner = sirf apna)
exports.backupNow = onCall({ timeoutSeconds: 540, memory: '512MiB' }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Login karein');
  const email = String(req.auth.token.email || '').toLowerCase();
  const wanted = req.data && req.data.tenantId;
  if (email === SUPER_ADMIN) return runBackup(wanted || null);
  const me = await db.doc(`users/${req.auth.uid}`).get();
  const p = me.exists ? me.data() : null;
  if (!p || p.role !== 'owner' || !p.tenantId) throw new HttpsError('permission-denied', 'Sirf business owner backup chala sakta hai');
  return runBackup(p.tenantId);
});

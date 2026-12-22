// LIVE backend – Firebase Auth + Firestore (multi-tenant)
// Paths: users/{uid}, tenants/{tenantId}, tenants/{tenantId}/{collection}/{docId}
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, sendPasswordResetEmail,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, setDoc, deleteDoc, collection, getDocs, onSnapshot, writeBatch, getCountFromServer,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { ENV } from '../../config/brand.js';
import { DEFAULT_ACCOUNTS } from '../books.js';
import { defaultSettings, COLLECTIONS } from '../seed.js';

const app = getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(ENV.firebase);
const auth = getAuth(app);
let db;
try {
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch {
  db = initializeFirestore(app, {});
}

// Secondary app: naye user banane ke liye (taaki admin logout na ho)
const functions = getFunctions(app, 'asia-south1');

const secondary = getApps().find((a) => a.name === 'secondary') || initializeApp(ENV.firebase, 'secondary');
const secondaryAuth = getAuth(secondary);

const clean = (o) => JSON.parse(JSON.stringify(o)); // undefined hatao

const AUTH_ERRORS = {
  'auth/invalid-credential': 'Galat email ya password',
  'auth/wrong-password': 'Galat email ya password',
  'auth/user-not-found': 'Is email ka account nahi mila',
  'auth/invalid-email': 'Email sahi nahi hai',
  'auth/too-many-requests': 'Bahut zyada koshish ho gayi. Thodi der baad try karein.',
  'auth/network-request-failed': 'Internet connection check karein',
  'auth/email-already-in-use': 'Ye email pehle se registered hai',
  'auth/weak-password': 'Password kam se kam 6 characters ka rakhein',
  'auth/operation-not-allowed': 'Firebase console me Email/Password login enable karein',
  'auth/user-disabled': 'Ye account band kar diya gaya hai',
};
const authErr = (e) => new Error(AUTH_ERRORS[e.code] || e.message);
const PUBLIC_FIELDS = ['name', 'email', 'role', 'tenantId', 'permissions', 'active'];
const tcol = (t, c) => collection(db, 'tenants', t, c);

async function chunkedWrite(ops) {
  for (let i = 0; i < ops.length; i += 450) {
    const b = writeBatch(db);
    ops.slice(i, i + 450).forEach((fn) => fn(b));
    await b.commit();
  }
}

export const firebaseBackend = {
  mode: 'live',
  onAuth(cb) { return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null)); },
  async login(email, password) {
    try { await signInWithEmailAndPassword(auth, email.trim(), password); }
    catch (e) { throw authErr(e); }
  },
  logout: () => signOut(auth),
  async resetPassword(email) {
    try { await sendPasswordResetEmail(auth, email.trim()); } catch (e) { throw authErr(e); }
  },
  async createUser(email, password) {
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email.trim(), password);
      const id = cred.user.uid;
      await signOut(secondaryAuth);
      return id;
    } catch (e) { throw authErr(e); }
  },
  async getProfile(id) {
    const s = await getDoc(doc(db, 'users', id));
    if (s.exists()) return { uid: id, ...s.data() };
    if (auth.currentUser && auth.currentUser.email && auth.currentUser.email.toLowerCase() === ENV.superAdminEmail) {
      return { uid: id, role: 'super', name: 'Super Admin', email: auth.currentUser.email, active: true };
    }
    return null;
  },
  async setProfile(id, profile) {
    const p = { ...profile };
    delete p.password;
    await setDoc(doc(db, 'users', id), clean(p), { merge: true });
    // Business ke andar staff list (tenants/{t}/staff) – owner ko dikhane ke liye
    let tenantId = p.tenantId;
    if (!tenantId) {
      const cur = await getDoc(doc(db, 'users', id));
      tenantId = cur.exists() ? cur.data().tenantId : null;
    }
    if (tenantId) {
      const mirror = {};
      PUBLIC_FIELDS.forEach((k) => { if (p[k] !== undefined) mirror[k] = p[k]; });
      await setDoc(doc(db, 'tenants', tenantId, 'staff', id), clean(mirror), { merge: true });
    }
  },
  async listUsers(tenantId) {
    const s = await getDocs(collection(db, 'tenants', tenantId, 'staff'));
    return s.docs.map((d) => ({ uid: d.id, ...d.data() }));
  },
  async listTenants() {
    const s = await getDocs(collection(db, 'tenants'));
    return s.docs.map((d) => ({ id: d.id, ...d.data() }));
  },
  async getTenant(id) {
    if (!id) return null;
    const s = await getDoc(doc(db, 'tenants', id));
    return s.exists() ? { id, ...s.data() } : null;
  },
  async saveTenant(t) {
    const ref = doc(db, 'tenants', t.id);
    const existed = (await getDoc(ref)).exists();
    await setDoc(ref, clean(t), { merge: true });
    if (!existed) {
      await chunkedWrite([
        ...DEFAULT_ACCOUNTS.map((a) => (b) => b.set(doc(db, 'tenants', t.id, 'accounts', a.id), a)),
        (b) => b.set(doc(db, 'tenants', t.id, 'meta', 'settings'), clean({ ...defaultSettings(t.name), phone: t.phone || '', email: t.email || '' })),
      ]);
    }
  },
  async tenantStats(id) {
    const out = {};
    for (const c of ['parties', 'items', 'vouchers']) {
      try { out[c] = (await getCountFromServer(tcol(id, c))).data().count; } catch { out[c] = '-'; }
    }
    return out;
  },
  subscribe(tenantId, coll, cb, onError) {
    return onSnapshot(tcol(tenantId, coll), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { console.error(coll, e); onError && onError(e); });
  },
  put: (tenantId, coll, d) => setDoc(doc(db, 'tenants', tenantId, coll, d.id), clean(d)),
  putMany: (tenantId, coll, docs) => chunkedWrite(docs.map((d) => (b) => b.set(doc(db, 'tenants', tenantId, coll, d.id), clean(d)))),
  del: (tenantId, coll, id) => deleteDoc(doc(db, 'tenants', tenantId, coll, id)),
  async exportTenant(tenantId) {
    const out = {};
    for (const c of COLLECTIONS) {
      const s = await getDocs(tcol(tenantId, c));
      out[c] = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    return out;
  },
  // ---- Server backup (Google Drive + Firebase Storage) ----
  async backupNow(tenantId) {
    const fn = httpsCallable(functions, 'backupNow', { timeout: 540000 });
    const r = await fn(tenantId ? { tenantId } : {});
    return r.data;
  },
  async getDriveConfig() {
    const s = await getDoc(doc(db, 'system', 'drive'));
    if (!s.exists()) return null;
    const d = s.data();
    return { clientId: d.clientId || '', rootFolderName: d.rootFolderName || '', rootFolderId: d.rootFolderId || '', hasSecret: !!d.clientSecret, hasToken: !!d.refreshToken, updatedAt: d.updatedAt || '' };
  },
  async saveDriveConfig(cfg) {
    const out = { clientId: cfg.clientId.trim(), rootFolderName: (cfg.rootFolderName || 'NISS Retail Backups').trim(), updatedAt: new Date().toISOString() };
    if (cfg.clientSecret) out.clientSecret = cfg.clientSecret.trim();
    if (cfg.refreshToken) out.refreshToken = cfg.refreshToken.trim();
    if (cfg.resetFolder) out.rootFolderId = '';
    await setDoc(doc(db, 'system', 'drive'), out, { merge: true });
  },
  async getBackupStatus() {
    const s = await getDoc(doc(db, 'system', 'backupStatus'));
    return s.exists() ? s.data() : null;
  },
  async clearCollection(tenantId, coll) {
    const s = await getDocs(tcol(tenantId, coll));
    await chunkedWrite(s.docs.map((d) => (b) => b.delete(d.ref)));
  },
};

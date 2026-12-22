// ===== Brand settings – naam / rang yahin se badlein =====
export const BRAND = {
  name: 'NISS Retail',
  short: 'NR',
  tagline: 'Billing • Accounting • GST • Inventory',
  company: 'NISS Technology',
  website: 'www.nisstechnology.com',
  supportPhone: '',
};

// Firebase project: retail-e714f
// (Web config secret nahi hota – security Firestore rules se hoti hai.)
// .env me VITE_... values dene par wo inhe override kar deti hain.
const env = import.meta.env || {};

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCMwI9Z17ZbbsgoVUrwa2WeKpGfetc2CnE',
  authDomain: 'retail-e714f.firebaseapp.com',
  projectId: 'retail-e714f',
  storageBucket: 'retail-e714f.firebasestorage.app',
  messagingSenderId: '555189930865',
  appId: '1:555189930865:web:c0346cfd822f1c997944d0',
  measurementId: 'G-GDBFFG9XD2',
};

export const ENV = {
  firebase: {
    apiKey: env.VITE_FIREBASE_API_KEY || FIREBASE_CONFIG.apiKey,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || FIREBASE_CONFIG.authDomain,
    projectId: env.VITE_FIREBASE_PROJECT_ID || FIREBASE_CONFIG.projectId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || FIREBASE_CONFIG.storageBucket,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || FIREBASE_CONFIG.messagingSenderId,
    appId: env.VITE_FIREBASE_APP_ID || FIREBASE_CONFIG.appId,
    measurementId: FIREBASE_CONFIG.measurementId,
  },
  // Isi email se login karne par Super Admin panel khulta hai.
  // Ise badlein to firestore.rules aur storage.rules me bhi wahi email likhein.
  superAdminEmail: (env.VITE_SUPER_ADMIN_EMAIL || 'manishkumar33p@gmail.com').toLowerCase(),
  googleClientId: env.VITE_GOOGLE_CLIENT_ID || '',
};

export const PLANS = [
  { id: 'basic', name: 'Basic', users: 1 },
  { id: 'standard', name: 'Standard', users: 3 },
  { id: 'enterprise', name: 'Enterprise', users: 10 },
];

export const PERMISSIONS = [
  { id: 'sales', label: 'Sales / POS billing' },
  { id: 'purchase', label: 'Purchase' },
  { id: 'accounts', label: 'Receipt / Payment / Expense' },
  { id: 'masters', label: 'Parties & Items' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'reports', label: 'Reports & GST' },
  { id: 'settings', label: 'Settings & Backup' },
];

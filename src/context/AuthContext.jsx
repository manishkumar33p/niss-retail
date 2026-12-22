import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { getBackend } from '../lib/backend/index.js';
import { ENV, PERMISSIONS } from '../config/brand.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, profile: null, tenant: null, error: '' });
  const [backend, setBackend] = useState(null);

  useEffect(() => {
    let unsub = () => {};
    let alive = true;
    getBackend().then((b) => {
      if (!alive) return;
      setBackend(b);
      unsub = b.onAuth(async (user) => {
        if (!user) { setState({ loading: false, user: null, profile: null, tenant: null, error: '' }); return; }
        try {
          // Super admin email = hamesha Super Admin (Firestore users doc chahe ho ya na ho)
          let profile = user.email && user.email.toLowerCase() === ENV.superAdminEmail
            ? { uid: user.uid, role: 'super', name: 'Super Admin', email: user.email, active: true }
            : await b.getProfile(user.uid);
          if (!profile) throw new Error(`${user.email} kisi business se juda nahi hai. Super admin panel se "Naya Client" banakar login dein.`);
          if (profile.role !== 'super' && !profile.tenantId) throw new Error(`${user.email} ka business (tenant) set nahi hai. Super admin panel se client banayein.`);
          if (profile.active === false) throw new Error('Aapka account band (disabled) hai. Super admin se sampark karein.');
          let tenant = null;
          if (profile.role !== 'super') {
            tenant = await b.getTenant(profile.tenantId);
            if (!tenant) throw new Error('Business account nahi mila.');
            if (tenant.active === false) throw new Error('Is business ka subscription band hai. Renewal ke liye NISS Technology se sampark karein.');
            if (tenant.expiry && tenant.expiry < new Date().toISOString().slice(0, 10)) {
              throw new Error(`Subscription ${tenant.expiry} ko expire ho gaya. Renewal ke liye NISS Technology se sampark karein.`);
            }
          }
          setState({ loading: false, user, profile, tenant, error: '' });
        } catch (e) {
          await b.logout();
          setState({ loading: false, user: null, profile: null, tenant: null, error: e.message });
        }
      });
    });
    return () => { alive = false; unsub(); };
  }, []);

  const login = useCallback(async (email, password) => {
    const b = await getBackend();
    setState((s) => ({ ...s, error: '' }));
    await b.login(email, password);
  }, []);
  const logout = useCallback(async () => { const b = await getBackend(); await b.logout(); window.location.hash = '/'; }, []);

  const can = useCallback((perm) => {
    const p = state.profile;
    if (!p) return false;
    if (p.role === 'super' || p.role === 'owner') return true;
    return (p.permissions || []).includes(perm);
  }, [state.profile]);

  const value = {
    ...state, backend, login, logout, can,
    isSuper: state.profile && state.profile.role === 'super',
    isOwner: state.profile && state.profile.role === 'owner',
    allPermissions: PERMISSIONS,
    refreshTenant: async () => {
      const b = await getBackend();
      if (state.profile && state.profile.tenantId) {
        const tenant = await b.getTenant(state.profile.tenantId);
        setState((s) => ({ ...s, tenant }));
      }
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

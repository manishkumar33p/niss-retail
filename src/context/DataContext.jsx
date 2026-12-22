import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { useAuth } from './AuthContext.jsx';
import { COLLECTIONS, defaultSettings } from '../lib/seed.js';
import { uid, today } from '../lib/format.js';
import { nextNumber, partyBalances, accountBalances, stockMap } from '../lib/books.js';

const Ctx = createContext(null);
export const useData = () => useContext(Ctx);

export function DataProvider({ tenantId, children }) {
  const { backend, profile } = useAuth();
  const [data, setData] = useState({ parties: [], items: [], accounts: [], vouchers: [], meta: [] });
  const [loaded, setLoaded] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!backend || !tenantId) return undefined;
    const unsubs = COLLECTIONS.map((c) =>
      backend.subscribe(tenantId, c, (docs) => {
        setData((d) => ({ ...d, [c]: docs }));
        setLoaded((l) => ({ ...l, [c]: true }));
      }, (e) => setError(e.message)),
    );
    return () => unsubs.forEach((u) => u && u());
  }, [backend, tenantId]);

  const settings = useMemo(() => ({ ...defaultSettings(), ...(data.meta.find((m) => m.id === 'settings') || {}) }), [data.meta]);
  const vouchers = useMemo(() => [...data.vouchers].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))), [data.vouchers]);
  const parties = useMemo(() => [...data.parties].sort((a, b) => a.name.localeCompare(b.name)), [data.parties]);
  const items = useMemo(() => [...data.items].sort((a, b) => a.name.localeCompare(b.name)), [data.items]);
  const accounts = data.accounts;

  const balances = useMemo(() => partyBalances(parties, vouchers), [parties, vouchers]);
  const accBalances = useMemo(() => accountBalances(accounts, vouchers), [accounts, vouchers]);
  const stock = useMemo(() => stockMap(items, vouchers), [items, vouchers]);

  const save = useCallback(async (coll, doc) => {
    const now = new Date().toISOString();
    const d = { ...doc, id: doc.id || uid(), updatedAt: now, updatedBy: profile ? profile.name || profile.email : '' };
    if (!doc.createdAt) d.createdAt = now;
    await backend.put(tenantId, coll, d);
    return d;
  }, [backend, tenantId, profile]);
  const remove = useCallback((coll, id) => backend.del(tenantId, coll, id), [backend, tenantId]);
  const saveSettings = useCallback((s) => backend.put(tenantId, 'meta', { ...settings, ...s, id: 'settings' }), [backend, tenantId, settings]);
  const number = useCallback((type, date = today()) => nextNumber(type, vouchers, settings, date), [vouchers, settings]);

  const value = {
    tenantId, parties, items, accounts, vouchers, settings, balances, accBalances, stock,
    loading: COLLECTIONS.some((c) => !loaded[c]), error,
    save, remove, saveSettings, number, backend,
    party: (id) => parties.find((p) => p.id === id),
    item: (id) => items.find((i) => i.id === id),
    account: (id) => accounts.find((a) => a.id === id),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

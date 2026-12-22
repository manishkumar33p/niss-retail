import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { BRAND } from '../config/brand.js';
import { useAuth } from '../context/AuthContext.jsx';
import { navigate } from '../lib/router.js';

export const MENU = [
  { label: 'Dashboard', icon: 'home', to: '/' },
  { group: 'Sales' },
  { label: 'POS Billing', icon: 'zap', to: '/pos', perm: 'sales', key: 'F3' },
  { label: 'Sales Invoice', icon: 'file', to: '/list/sale', perm: 'sales', key: 'F2' },
  { label: 'Quotation', icon: 'copy', to: '/list/quotation', perm: 'sales' },
  { label: 'Sales Order', icon: 'layers', to: '/list/sale_order', perm: 'sales' },
  { label: 'Delivery Challan', icon: 'truck', to: '/list/challan', perm: 'sales' },
  { label: 'Sales Return', icon: 'arrowDown', to: '/list/sale_return', perm: 'sales' },
  { group: 'Purchase' },
  { label: 'Purchase Bill', icon: 'bag', to: '/list/purchase', perm: 'purchase', key: 'F4' },
  { label: 'Purchase Order', icon: 'layers', to: '/list/purchase_order', perm: 'purchase' },
  { label: 'Purchase Return', icon: 'arrowUp', to: '/list/purchase_return', perm: 'purchase' },
  { group: 'Accounts' },
  { label: 'Receipt (In)', icon: 'arrowDown', to: '/list/receipt', perm: 'accounts', key: 'F5' },
  { label: 'Payment (Out)', icon: 'arrowUp', to: '/list/payment', perm: 'accounts', key: 'F6' },
  { label: 'Expenses', icon: 'wallet', to: '/list/expense', perm: 'accounts' },
  { label: 'Cash & Bank', icon: 'bank', to: '/accounts', perm: 'accounts' },
  { group: 'Masters' },
  { label: 'Parties', icon: 'users', to: '/parties', perm: 'masters' },
  { label: 'Items', icon: 'box', to: '/items', perm: 'masters' },
  { label: 'Stock / Inventory', icon: 'layers', to: '/inventory', perm: 'inventory' },
  { group: 'Reports' },
  { label: 'Reports', icon: 'chart', to: '/reports', perm: 'reports' },
  { label: 'GST Reports', icon: 'percent', to: '/gst', perm: 'reports' },
  { group: 'Setup' },
  { label: 'Company Settings', icon: 'settings', to: '/settings', perm: 'settings' },
  { label: 'Staff & Users', icon: 'key', to: '/staff', owner: true },
  { label: 'Backup', icon: 'database', to: '/backup', perm: 'settings' },
];

const SUPER_MENU = [
  { label: 'Clients', icon: 'users', to: '/' },
  { label: 'Backups', icon: 'database', to: '/admin-backup' },
];

const SHORTCUTS = { F2: '/voucher/sale/new', F3: '/pos', F4: '/voucher/purchase/new', F5: '/list/receipt?new=1', F6: '/list/payment?new=1' };

export default function Layout({ path, children }) {
  const { profile, tenant, logout, can, isSuper, isOwner } = useAuth();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (isSuper) return undefined;
    const h = (e) => { if (SHORTCUTS[e.key]) { e.preventDefault(); navigate(SHORTCUTS[e.key]); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [isSuper]);

  const menu = (isSuper ? SUPER_MENU : MENU).filter((m) => m.group || (m.owner ? isOwner : !m.perm || can(m.perm)));
  // drop groups with no visible items
  const visible = menu.filter((m, i) => !m.group || (menu[i + 1] && !menu[i + 1].group));
  const active = (to) => (to === '/' ? path === '/' : path.split('?')[0] === to || path.startsWith(to + '/'));

  return (
    <div className="app">
      <aside className={'sidebar ' + (open ? 'open' : '')}>
        <div className="brand">
          <div className="brand-logo">{BRAND.short}</div>
          <div>
            <div className="brand-name">{BRAND.name}</div>
            <div className="brand-sub">{isSuper ? 'Super Admin' : tenant ? tenant.name : ''}</div>
          </div>
        </div>
        <nav className="nav">
          {visible.map((m, i) => m.group
            ? <div key={'g' + i} className="nav-group">{m.group}</div>
            : (
              <a key={m.to} href={'#' + m.to} className={'nav-item ' + (active(m.to) ? 'active' : '')}>
                <Icon name={m.icon} size={17} /><span>{m.label}</span>{m.key && <kbd>{m.key}</kbd>}
              </a>
            ))}
        </nav>
        <div className="sidebar-foot">by {BRAND.company}</div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="icon-btn mobile-only" onClick={() => setOpen(true)} aria-label="Menu"><Icon name="menu" /></button>
          {!isSuper && (
            <div className="quick">
              {can('sales') && <a className="btn btn-primary btn-sm" href="#/voucher/sale/new"><Icon name="plus" size={15} /><span>Sale</span></a>}
              {can('sales') && <a className="btn btn-soft btn-sm" href="#/pos"><Icon name="zap" size={15} /><span>POS</span></a>}
              {can('purchase') && <a className="btn btn-soft btn-sm hide-sm" href="#/voucher/purchase/new"><Icon name="bag" size={15} /><span>Purchase</span></a>}
            </div>
          )}
          <div className="top-right">
            <div className="user-chip">
              <div className="avatar">{(profile.name || profile.email || '?').slice(0, 1).toUpperCase()}</div>
              <div className="hide-sm">
                <div className="user-name">{profile.name || profile.email}</div>
                <div className="user-role">{profile.role === 'super' ? 'Super Admin' : profile.role === 'owner' ? 'Owner' : 'Staff'}</div>
              </div>
            </div>
            <button className="icon-btn" onClick={logout} title="Logout" aria-label="Logout"><Icon name="logout" /></button>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

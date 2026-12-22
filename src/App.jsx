import { useAuth } from './context/AuthContext.jsx';
import { DataProvider, useData } from './context/DataContext.jsx';
import { useRoute, match } from './lib/router.js';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Parties from './pages/Parties.jsx';
import Items from './pages/Items.jsx';
import Accounts from './pages/Accounts.jsx';
import VoucherList from './pages/VoucherList.jsx';
import InvoiceForm from './pages/InvoiceForm.jsx';
import POS from './pages/POS.jsx';
import Inventory from './pages/Inventory.jsx';
import Reports from './pages/Reports.jsx';
import GSTReports from './pages/GSTReports.jsx';
import PrintVoucher from './pages/PrintVoucher.jsx';
import Settings from './pages/Settings.jsx';
import Staff from './pages/Staff.jsx';
import Backup from './pages/Backup.jsx';
import SuperAdmin from './pages/SuperAdmin.jsx';
import AdminBackup from './pages/AdminBackup.jsx';
import { Empty } from './components/ui.jsx';

function NoAccess() {
  return <Empty icon="shield" title="Access nahi hai" text="Is page ki permission aapke account ko nahi di gayi hai." />;
}

function TenantRoutes({ path }) {
  const { can, isOwner } = useAuth();
  const { loading, error } = useData();
  if (error) return <Empty icon="alert" title="Data load nahi hua" text={error} />;
  if (loading) return <div className="loader"><div className="spinner" />Data load ho raha hai…</div>;
  let m;
  const guard = (perm, el) => (can(perm) ? el : <NoAccess />);
  if (path === '/' || path === '') return <Dashboard />;
  if (path.startsWith('/parties')) return guard('masters', <Parties />);
  if (path.startsWith('/items')) return guard('masters', <Items />);
  if (path.startsWith('/accounts')) return guard('accounts', <Accounts path={path} />);
  if ((m = match('/list/:type', path))) return <VoucherList type={m.type} path={path} />;
  if ((m = match('/voucher/:type/new', path))) return <InvoiceForm key={path} type={m.type} path={path} />;
  if ((m = match('/voucher/:type/:id', path))) return <InvoiceForm key={path} type={m.type} id={m.id} path={path} />;
  if (path.startsWith('/pos')) return guard('sales', <POS />);
  if (path.startsWith('/inventory')) return guard('inventory', <Inventory />);
  if (path.startsWith('/reports')) return guard('reports', <Reports key={path.split('?')[0]} path={path} />);
  if (path.startsWith('/gst')) return guard('reports', <GSTReports />);
  if (path.startsWith('/settings')) return guard('settings', <Settings />);
  if (path.startsWith('/staff')) return isOwner ? <Staff /> : <NoAccess />;
  if (path.startsWith('/backup')) return guard('settings', <Backup />);
  return <Empty icon="alert" title="Page nahi mila" text={path} />;
}

export default function App() {
  const path = useRoute();
  const { loading, user, profile, isSuper } = useAuth();
  if (loading) return <div className="loader full"><div className="spinner" /></div>;
  if (!user || !profile) return <Login />;

  if (isSuper) {
    return (
      <Layout path={path}>
        {path.startsWith('/admin-backup') ? <AdminBackup /> : <SuperAdmin />}
      </Layout>
    );
  }

  const pm = match('/print/:id', path.split('?')[0]);
  return (
    <DataProvider tenantId={profile.tenantId}>
      {pm ? <PrintVoucher id={pm.id} path={path} /> : (
        <Layout path={path}><TenantRoutes path={path} /></Layout>
      )}
    </DataProvider>
  );
}

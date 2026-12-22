import { useMemo } from 'react';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { Card, Stat, PageHead, Badge, Empty } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { money, today, monthKey, monthName, fmtDate, num, qtyFmt } from '../lib/format.js';
import { VTYPES, filterV, stockValue } from '../lib/books.js';
import { navigate } from '../lib/router.js';

function BarChart({ data }) {
  const W = 640, H = 240, pad = { l: 56, r: 10, t: 14, b: 30 };
  const max = Math.max(1, ...data.flatMap((d) => [d.sale, d.purchase]));
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / nice) * nice;
  const cw = (W - pad.l - pad.r) / data.length;
  const bw = Math.min(22, cw / 3);
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / top);
  const short = (v) => (v >= 1e7 ? (v / 1e7).toFixed(1) + 'Cr' : v >= 1e5 ? (v / 1e5).toFixed(1) + 'L' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'k' : String(v));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Sales vs purchase chart">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={pad.l} x2={W - pad.r} y1={y(top * f)} y2={y(top * f)} stroke="#eef2f7" />
          <text x={pad.l - 8} y={y(top * f) + 4} fontSize="11" fill="#94a3b8" textAnchor="end">{short(top * f)}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const cx = pad.l + cw * i + cw / 2;
        return (
          <g key={d.key}>
            <rect x={cx - bw - 2} y={y(d.sale)} width={bw} height={Math.max(0, H - pad.b - y(d.sale))} rx="4" fill="#0284c7"><title>{`Sales ${money(d.sale)}`}</title></rect>
            <rect x={cx + 2} y={y(d.purchase)} width={bw} height={Math.max(0, H - pad.b - y(d.purchase))} rx="4" fill="#7dd3fc"><title>{`Purchase ${money(d.purchase)}`}</title></rect>
            <text x={cx} y={H - 10} fontSize="11.5" fill="#64748b" textAnchor="middle">{monthName(d.key)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Dashboard() {
  const { vouchers, items, stock, balances, accBalances, accounts, parties, settings } = useData();
  const { profile, can } = useAuth();
  const t = today();
  const m = monthKey(t);

  const s = useMemo(() => {
    const sales = filterV(vouchers, 'sale');
    const salesToday = sales.filter((v) => v.date === t);
    const salesMonth = sales.filter((v) => monthKey(v.date) === m);
    const purMonth = filterV(vouchers, 'purchase').filter((v) => monthKey(v.date) === m);
    const expMonth = filterV(vouchers, 'expense').filter((v) => monthKey(v.date) === m);
    const recv = Object.values(balances).filter((b) => b > 0).reduce((a, b) => a + b, 0);
    const pay = -Object.values(balances).filter((b) => b < 0).reduce((a, b) => a + b, 0);
    const cash = accounts.filter((a) => a.group === 'cash').reduce((x, a) => x + (accBalances[a.id] || 0), 0);
    const bank = accounts.filter((a) => a.group === 'bank').reduce((x, a) => x + (accBalances[a.id] || 0), 0);
    const months = [];
    const d = new Date();
    for (let i = 5; i >= 0; i--) {
      const dd = new Date(d.getFullYear(), d.getMonth() - i, 1);
      const key = `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        sale: filterV(vouchers, 'sale').filter((v) => monthKey(v.date) === key).reduce((a, v) => a + num(v.total), 0),
        purchase: filterV(vouchers, 'purchase').filter((v) => monthKey(v.date) === key).reduce((a, v) => a + num(v.total), 0),
      });
    }
    const itemSales = {};
    salesMonth.forEach((v) => (v.lines || []).forEach((l) => { itemSales[l.name] = (itemSales[l.name] || 0) + num(l.amount); }));
    const top = Object.entries(itemSales).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const low = items.filter((i) => num(i.minStock) > 0 && (stock[i.id] || 0) <= num(i.minStock));
    return {
      today: salesToday.reduce((a, v) => a + num(v.total), 0), todayCount: salesToday.length,
      month: salesMonth.reduce((a, v) => a + num(v.total), 0), monthCount: salesMonth.length,
      purchase: purMonth.reduce((a, v) => a + num(v.total), 0),
      expense: expMonth.reduce((a, v) => a + num(v.amount), 0),
      recv, pay, cash, bank, months, top, low, stockVal: stockValue(items, stock),
    };
  }, [vouchers, items, stock, balances, accBalances, accounts, t, m]);

  const recent = vouchers.filter((v) => v.type !== 'stock_adjust').slice(0, 8);
  const topDebtors = parties.filter((p) => balances[p.id] > 0).sort((a, b) => balances[b.id] - balances[a.id]).slice(0, 5);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  return (
    <div>
      <PageHead title={`${greet}, ${(profile.name || '').split(' ')[0] || 'Sir'} 👋`} sub={`${settings.companyName} · ${fmtDate(t)}`}>
        {can('sales') && <a className="btn btn-primary" href="#/voucher/sale/new"><Icon name="plus" size={16} />New Sale</a>}
      </PageHead>

      <div className="stats">
        <Stat label="Aaj ki Sale" value={money(s.today)} sub={`${s.todayCount} bills`} icon="rupee" tone="indigo" onClick={() => navigate('/list/sale')} />
        <Stat label="Is Mahine ki Sale" value={money(s.month)} sub={`${s.monthCount} bills`} icon="chart" tone="green" onClick={() => navigate('/reports/sales')} />
        <Stat label="Is Mahine ki Purchase" value={money(s.purchase)} icon="bag" tone="orange" onClick={() => navigate('/list/purchase')} />
        <Stat label="Is Mahine ke Expense" value={money(s.expense)} icon="wallet" tone="pink" onClick={() => navigate('/list/expense')} />
        <Stat label="Lena hai (Receivable)" value={money(s.recv)} icon="arrowDown" tone="sky" onClick={() => navigate('/reports/outstanding')} />
        <Stat label="Dena hai (Payable)" value={money(s.pay)} icon="arrowUp" tone="red" onClick={() => navigate('/reports/outstanding?side=pay')} />
        <Stat label="Cash in Hand" value={money(s.cash)} sub={`Bank: ${money(s.bank)}`} icon="wallet" tone="green" onClick={() => navigate('/accounts')} />
        <Stat label="Stock Value" value={money(s.stockVal)} sub={`${items.length} items`} icon="box" tone="amber" onClick={() => navigate('/inventory')} />
      </div>

      <div className="dash-grid">
        <Card title="Sales vs Purchase (6 mahine)" actions={<div className="legend"><span><i style={{ background: '#0284c7' }} />Sales</span><span><i style={{ background: '#7dd3fc' }} />Purchase</span></div>}>
          <BarChart data={s.months} />
        </Card>
        <Card title="Quick Actions">
          <div className="quick-actions">
            {[
              ['zap', 'POS Billing', 'F3', '/pos', 'sales'],
              ['file', 'Sales Invoice', 'F2', '/voucher/sale/new', 'sales'],
              ['bag', 'Purchase Bill', 'F4', '/voucher/purchase/new', 'purchase'],
              ['arrowDown', 'Payment In', 'F5', '/list/receipt?new=1', 'accounts'],
              ['arrowUp', 'Payment Out', 'F6', '/list/payment?new=1', 'accounts'],
              ['copy', 'Quotation', '', '/voucher/quotation/new', 'sales'],
              ['wallet', 'Expense', '', '/list/expense?new=1', 'accounts'],
              ['percent', 'GST Reports', '', '/gst', 'reports'],
            ].filter((q) => can(q[4])).map(([ic, label, key, to]) => (
              <button key={label} className="qa" onClick={() => navigate(to)}><Icon name={ic} /><span>{label}</span>{key && <small>Shortcut {key}</small>}</button>
            ))}
          </div>
        </Card>
      </div>

      <div className="dash-grid">
        <Card title="Recent Transactions" pad={false} actions={<a href="#/reports/daybook" className="btn btn-ghost btn-sm">Day Book</a>}>
          {recent.length === 0 ? <Empty title="Abhi koi entry nahi" text="Pehla bill banayein" /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Party</th><th className="ta-right">Amount</th></tr></thead>
                <tbody>
                  {recent.map((v) => (
                    <tr key={v.id} className="clickable" onClick={() => navigate(VTYPES[v.type].kind === 'invoice' ? `/voucher/${v.type}/${v.id}` : `/list/${v.type}`)}>
                      <td>{fmtDate(v.date)}</td>
                      <td><Badge tone={v.type === 'sale' ? 'indigo' : v.type === 'purchase' ? 'amber' : v.type === 'receipt' ? 'green' : v.type === 'payment' || v.type === 'expense' ? 'red' : 'gray'}>{VTYPES[v.type].short}</Badge></td>
                      <td>{v.number}</td>
                      <td>{v.partyName || '-'}</td>
                      <td className="ta-right bold">{money(v.total ?? v.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="grid">
          <Card title={<span className="row"><Icon name="alert" size={16} style={{ color: 'var(--red)' }} />Low Stock ({s.low.length})</span>} actions={<a href="#/inventory" className="link">Sab dekhein</a>}>
            {s.low.length === 0 ? <p className="muted" style={{ margin: 0 }}>Sab items ka stock theek hai ✔</p> : s.low.slice(0, 5).map((i) => (
              <div key={i.id} className="list-row"><b>{i.name}</b><Badge tone="red">{qtyFmt(stock[i.id])} {i.unit}</Badge></div>
            ))}
          </Card>
          <Card title="Top Selling (is mahine)">
            {s.top.length === 0 ? <p className="muted" style={{ margin: 0 }}>Abhi data nahi</p> : s.top.map(([n, v]) => (
              <div key={n} className="list-row"><span>{n}</span><b>{money(v)}</b></div>
            ))}
          </Card>
          <Card title="Sabse zyada baaki (Debtors)">
            {topDebtors.length === 0 ? <p className="muted" style={{ margin: 0 }}>Koi baaki nahi</p> : topDebtors.map((p) => (
              <div key={p.id} className="list-row"><span>{p.name}</span><b className="red">{money(balances[p.id])}</b></div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  );
}

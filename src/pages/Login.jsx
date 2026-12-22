import { useState } from 'react';
import { BRAND } from '../config/brand.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Button, Input } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

export default function Login() {
  const { login, error, backend } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const submit = async (e) => {
    e && e.preventDefault();
    setBusy(true); setMsg('');
    try { await login(email, password); } catch (err) { setMsg(err.message); }
    setBusy(false);
  };
  const reset = async () => {
    if (!email) { setMsg('Pehle apna email likhein'); return; }
    try { await backend.resetPassword(email); setMsg('Password reset link email par bhej diya gaya hai'); } catch (err) { setMsg(err.message); }
  };

  return (
    <div className="login">
      <div className="login-art">
        <div className="login-art-inner">
          <div className="brand-logo big">{BRAND.short}</div>
          <h1>{BRAND.name}</h1>
          <p className="lead">{BRAND.tagline}</p>
          <ul className="login-points">
            {['GST billing, e-way bill details & GSTR-1 / 3B reports', 'Fast POS counter billing with barcode', 'Stock, purchase, party ledger & outstanding', 'Profit & Loss, Day Book, Cash/Bank book', 'Print / PDF invoice & WhatsApp sharing', 'Cloud backup – data kabhi nahi khoyega'].map((t) => (
              <li key={t}><Icon name="check" size={16} />{t}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="login-form-wrap">
        <form className="login-form" onSubmit={submit}>
          <h2>Login karein</h2>
          <p className="muted">Apna {BRAND.name} account kholne ke liye email aur password daalein.</p>
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus placeholder="you@business.com" />
          <Input label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
          {(msg || error) && <div className="alert alert-error"><Icon name="alert" size={16} />{msg || error}</div>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? 'Login ho raha hai…' : 'Login'}</Button>
          <button type="button" className="link" onClick={reset}>Password bhool gaye?</button>
          <p className="login-foot">© {new Date().getFullYear()} {BRAND.company} · {BRAND.website}</p>
        </form>
      </div>
    </div>
  );
}

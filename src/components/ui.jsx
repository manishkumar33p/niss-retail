import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import Icon from './Icon.jsx';

export function Button({ variant = 'primary', icon, children, className = '', size, ...rest }) {
  return (
    <button className={`btn btn-${variant} ${size ? 'btn-' + size : ''} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function Field({ label, children, hint, className = '', required }) {
  return (
    <label className={'field ' + className}>
      {label && <span className="field-label">{label}{required && <b className="req"> *</b>}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export const Input = ({ label, hint, className, required, ...rest }) => (
  <Field label={label} hint={hint} className={className} required={required}><input className="input" required={required} {...rest} /></Field>
);
export const Textarea = ({ label, className, ...rest }) => (
  <Field label={label} className={className}><textarea className="input" rows={3} {...rest} /></Field>
);
export const Select = ({ label, options, className, hint, ...rest }) => (
  <Field label={label} className={className} hint={hint}>
    <select className="input" {...rest}>
      {options.map((o) => (typeof o === 'object'
        ? <option key={o.value} value={o.value}>{o.label}</option>
        : <option key={o} value={o}>{o}</option>))}
    </select>
  </Field>
);

export function Card({ title, actions, children, className = '', pad = true }) {
  return (
    <section className={'card ' + className}>
      {(title || actions) && (
        <header className="card-head">
          <h3>{title}</h3>
          <div className="card-actions">{actions}</div>
        </header>
      )}
      <div className={pad ? 'card-body' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, icon, tone = 'indigo', sub, onClick }) {
  return (
    <div className={`stat tone-${tone} ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className="stat-icon"><Icon name={icon} size={20} /></div>
      <div className="stat-body">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  );
}

export const Badge = ({ tone = 'gray', children }) => <span className={'badge badge-' + tone}>{children}</span>;

export function Empty({ icon = 'box', title, text, action }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={30} /></div>
      <h4>{title}</h4>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Modal({ open, title, onClose, children, footer, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div className={'modal ' + (wide ? 'modal-wide' : '')} role="dialog" aria-label={title}>
        <header className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Table({ columns, rows, onRowClick, empty = 'Koi record nahi', footer, rowKey = (r) => r.id, className = '' }) {
  return (
    <div className={'table-wrap ' + className}>
      <table className="table">
        <thead>
          <tr>{columns.map((c) => <th key={c.key || c.label} className={c.align ? 'ta-' + c.align : ''} style={c.width ? { width: c.width } : undefined}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={columns.length} className="table-empty">{empty}</td></tr>}
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'clickable' : ''}>
              {columns.map((c) => <td key={c.key || c.label} className={c.align ? 'ta-' + c.align : ''}>{c.render ? c.render(r, i) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
        {footer && <tfoot>{footer}</tfoot>}
      </table>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search…', autoFocus, inputRef, onKeyDown }) {
  return (
    <div className="search">
      <Icon name="search" size={16} />
      <input ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} onKeyDown={onKeyDown} />
      {value && <button className="icon-btn sm" onClick={() => onChange('')} aria-label="Clear"><Icon name="x" size={14} /></button>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.value} className={'tab ' + (value === t.value ? 'active' : '')} onClick={() => onChange(t.value)}>
          {t.icon && <Icon name={t.icon} size={15} />}{t.label}
        </button>
      ))}
    </div>
  );
}

/** Searchable dropdown (party / item picker) */
export function Combo({ items, value, onSelect, getLabel, getSub, placeholder, onCreate, createLabel = 'Naya banayein', autoFocus, inputRef: extRef, className = '' }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const ref = useRef(null);
  const innerInput = useRef(null);
  const inputRef = extRef || innerInput;
  const selected = items.find((i) => i.id === value);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const ql = q.toLowerCase();
  const list = items.filter((i) => !ql || getLabel(i).toLowerCase().includes(ql) || (getSub && String(getSub(i) || '').toLowerCase().includes(ql))).slice(0, 40);
  const pick = (i) => { onSelect(i); setQ(''); setOpen(false); };
  return (
    <div className={'combo ' + className} ref={ref}>
      <input
        ref={inputRef}
        className="input"
        value={open ? q : selected ? getLabel(selected) : q}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onFocus={() => { setOpen(true); setQ(''); setHi(0); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (list[hi]) pick(list[hi]); else if (onCreate && q) { onCreate(q); setOpen(false); } }
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && (
        <div className="combo-list">
          {list.map((i, idx) => (
            <div key={i.id} className={'combo-item ' + (idx === hi ? 'hi' : '')} onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setHi(idx)}>
              <span>{getLabel(i)}</span>
              {getSub && <small>{getSub(i)}</small>}
            </div>
          ))}
          {list.length === 0 && <div className="combo-none">Kuch nahi mila</div>}
          {onCreate && (
            <div className="combo-item create" onMouseDown={(e) => { e.preventDefault(); onCreate(q); setOpen(false); }}>
              <Icon name="plus" size={14} /> {createLabel}{q ? `: "${q}"` : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Toast + Confirm ---------- */
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirm] = useState(null);
  const toast = useCallback((msg, tone = 'success') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  const confirm = useCallback((msg, { danger = true, okText = 'Haan, karein' } = {}) => new Promise((resolve) => setConfirm({ msg, danger, okText, resolve })), []);
  const done = (v) => { confirmState.resolve(v); setConfirm(null); };
  return (
    <ToastCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className={'toast toast-' + t.tone}><Icon name={t.tone === 'error' ? 'alert' : 'check'} size={16} />{t.msg}</div>)}
      </div>
      {confirmState && (
        <Modal open title="Confirm karein" onClose={() => done(false)}
          footer={<><Button variant="ghost" onClick={() => done(false)}>Cancel</Button><Button variant={confirmState.danger ? 'danger' : 'primary'} onClick={() => done(true)}>{confirmState.okText}</Button></>}>
          <p className="confirm-text">{confirmState.msg}</p>
        </Modal>
      )}
    </ToastCtx.Provider>
  );
}

export function PageHead({ title, sub, children, back }) {
  return (
    <div className="page-head">
      <div className="page-title">
        {back && <button className="icon-btn" onClick={back} aria-label="Back"><Icon name="arrowLeft" /></button>}
        <div>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
      </div>
      <div className="page-actions">{children}</div>
    </div>
  );
}

export function DateRange({ from, to, onChange }) {
  const set = (k, v) => onChange({ from, to, [k]: v });
  const preset = (p) => {
    const d = new Date();
    const iso = (x) => new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (p === 'today') onChange({ from: iso(d), to: iso(d) });
    if (p === 'month') onChange({ from: iso(new Date(d.getFullYear(), d.getMonth(), 1)), to: iso(d) });
    if (p === 'last') onChange({ from: iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: iso(new Date(d.getFullYear(), d.getMonth(), 0)) });
    if (p === 'fy') { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; onChange({ from: `${y}-04-01`, to: `${y + 1}-03-31` }); }
    if (p === 'all') onChange({ from: '', to: '' });
  };
  return (
    <div className="daterange">
      <input type="date" className="input" value={from} onChange={(e) => set('from', e.target.value)} aria-label="From date" />
      <span>to</span>
      <input type="date" className="input" value={to} onChange={(e) => set('to', e.target.value)} aria-label="To date" />
      <select className="input" value="" onChange={(e) => preset(e.target.value)} aria-label="Quick range">
        <option value="">Quick…</option>
        <option value="today">Aaj</option>
        <option value="month">Is mahine</option>
        <option value="last">Pichhle mahine</option>
        <option value="fy">Financial year</option>
        <option value="all">Sab</option>
      </select>
    </div>
  );
}

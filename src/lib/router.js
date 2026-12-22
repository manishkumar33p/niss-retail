// Chhota sa hash-router (koi extra package nahi chahiye)
import { useEffect, useState } from 'react';

const current = () => (window.location.hash.replace(/^#/, '') || '/');

export function useRoute() {
  const [path, setPath] = useState(current());
  useEffect(() => {
    const on = () => setPath(current());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

export function navigate(path) {
  if (current() === path) return;
  window.location.hash = path;
}

/** match('/voucher/:type/:id', '/voucher/sale/abc') → {type:'sale', id:'abc'} | null */
export function match(pattern, path) {
  const clean = path.split('?')[0];
  const p = pattern.split('/').filter(Boolean);
  const a = clean.split('/').filter(Boolean);
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

export function queryParams(path) {
  const q = path.split('?')[1] || '';
  return Object.fromEntries(new URLSearchParams(q));
}

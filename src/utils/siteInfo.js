import { useEffect, useState } from 'react';

// Business details for the legal pages and footer, set in Super Admin → Feature Flags & System.
// Fetched once per page load and shared.
let cache = null;
let pending = null;

function load() {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = fetch('/api/site-info')
      .then(r => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then(d => { cache = d; return d; });
  }
  return pending;
}

export function useSiteInfo() {
  const [info, setInfo] = useState(cache || {});
  useEffect(() => {
    let alive = true;
    load().then(d => { if (alive) setInfo(d); });
    return () => { alive = false; };
  }, []);
  return {
    brand: 'InvoiceX',
    company: info.legal_business_name || 'InvoiceX',
    email: info.email_support_address || '',
    address: info.legal_address || '',
    phone: info.legal_phone || '',
    city: info.legal_city || '',
    refundDays: Number.isFinite(Number(info.refund_window_days)) && info.refund_window_days !== '' ? Number(info.refund_window_days) : 7,
    loaded: Boolean(cache),
  };
}

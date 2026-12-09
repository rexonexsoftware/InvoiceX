import { useCallback, useEffect, useState } from 'react';

// The account's saved customers (/api/customers) and products (/api/products)

export async function listRequest(path, { method = 'GET', body } = {}) {
  try {
    const res = await fetch(path, {
      method,
      headers: {
        Authorization: `Bearer ${localStorage.getItem('invoicex_token')}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data } : { ok: false, error: data.error || 'Something went wrong. Please try again.' };
  } catch {
    return { ok: false, error: 'Could not reach the server. Please check your connection.' };
  }
}

export function useSavedList(kind) {
  const [state, setState] = useState({ items: [], loading: true, error: '' });

  const reload = useCallback(async () => {
    const r = await listRequest(`/api/${kind}`);
    setState(r.ok ? { items: r.data, loading: false, error: '' } : { items: [], loading: false, error: r.error });
  }, [kind]);

  useEffect(() => {
    let cancelled = false;
    listRequest(`/api/${kind}`).then(r => {
      if (!cancelled) setState(r.ok ? { items: r.data, loading: false, error: '' } : { items: [], loading: false, error: r.error });
    });
    return () => { cancelled = true; };
  }, [kind]);

  return { ...state, reload };
}

export const CUSTOMER_FIELDS = ['name', 'companyName', 'email', 'phone', 'gstNumber', 'address', 'shippingAddress', 'state'];

// Case-insensitive search across the useful fields
export function matches(query, ...values) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return values.some(v => String(v || '').toLowerCase().includes(q));
}

// Starts a new invoice/quotation already billed to this customer (picked up by startNewDocument)
export function rememberNextClient(customer) {
  const client = { customerId: customer.id };
  CUSTOMER_FIELDS.forEach(f => { client[f] = customer[f] || ''; });
  sessionStorage.setItem('invoicex_next_client', JSON.stringify(client));
}

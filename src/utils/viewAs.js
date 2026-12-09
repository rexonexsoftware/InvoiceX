// "View as this user" (support): the admin's own session is parked while a read-only
// session for the customer is used, then restored. All in localStorage so every tab agrees.
const RETURN_KEY = 'invoicex_admin_return';
const INFO_KEY = 'invoicex_view_as';
const CACHE_KEYS = ['invoicex_drafts', 'invoicex_documents', 'invoicex_draft'];

export function getViewAs() {
  try {
    const info = JSON.parse(localStorage.getItem(INFO_KEY) || 'null');
    return info && localStorage.getItem(RETURN_KEY) ? info : null;
  } catch {
    return null;
  }
}

export function startViewAs({ token, user, expiresInMinutes }) {
  const parked = { token: localStorage.getItem('invoicex_token'), user: localStorage.getItem('invoicex_user'), cache: {} };
  for (const k of CACHE_KEYS) {
    parked.cache[k] = localStorage.getItem(k);
    localStorage.removeItem(k);
  }
  localStorage.setItem(RETURN_KEY, JSON.stringify(parked));
  localStorage.setItem(INFO_KEY, JSON.stringify({ name: user.name, email: user.email, until: Date.now() + expiresInMinutes * 60000 }));
  localStorage.setItem('invoicex_token', token);
  localStorage.setItem('invoicex_user', JSON.stringify(user));
  window.location.hash = '#/dashboard';
  window.location.reload();
}

export function endViewAs() {
  let parked = null;
  try { parked = JSON.parse(localStorage.getItem(RETURN_KEY) || 'null'); } catch { /* ignore */ }
  for (const k of CACHE_KEYS) localStorage.removeItem(k);
  localStorage.removeItem(RETURN_KEY);
  localStorage.removeItem(INFO_KEY);
  if (parked?.token) {
    localStorage.setItem('invoicex_token', parked.token);
    if (parked.user) localStorage.setItem('invoicex_user', parked.user);
    for (const [k, v] of Object.entries(parked.cache || {})) if (v !== null) localStorage.setItem(k, v);
    window.location.hash = '#/admin';
  } else {
    localStorage.removeItem('invoicex_token');
    localStorage.removeItem('invoicex_user');
    window.location.hash = '#/login';
  }
  window.location.reload();
}

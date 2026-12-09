import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { DocumentProvider } from './context/DocumentContext.jsx'

// Browser errors go to the server (Admin → Errors). The same message is sent at most 3 times per page load.
const sentErrors = new Map();
function reportError(type, message, stack) {
  const key = `${type}|${message}`;
  const n = sentErrors.get(key) || 0;
  if (n >= 3) return;
  sentErrors.set(key, n + 1);
  const token = localStorage.getItem('invoicex_token');
  fetch('/api/log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ type, message: String(message).slice(0, 500), stack: String(stack || '').slice(0, 8000), url: window.location.href }),
  }).catch(() => {});
}

window.addEventListener('error', (event) => {
  if (!event.message) return; // failed <img>/<script> loads have no message
  reportError('UNHANDLED_ERROR', event.message, event.error?.stack);
});

window.addEventListener('unhandledrejection', (event) => {
  const r = event.reason;
  reportError('UNHANDLED_REJECTION', r ? (r.message || String(r)) : 'Promise rejection', r?.stack);
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <DocumentProvider>
      <App />
    </DocumentProvider>
  </StrictMode>,
)

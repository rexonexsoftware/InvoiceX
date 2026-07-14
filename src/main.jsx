import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { DocumentProvider } from './context/DocumentContext.jsx'

// Global error logging bridge to capture browser console errors in terminal
window.addEventListener('error', (event) => {
  fetch('/api/log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'UNHANDLED_ERROR',
      message: event.message,
      stack: event.error ? event.error.stack : '',
      url: window.location.href
    })
  }).catch(() => {});
});

window.addEventListener('unhandledrejection', (event) => {
  fetch('/api/log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'UNHANDLED_REJECTION',
      message: event.reason ? String(event.reason.message || event.reason) : 'Promise rejection',
      stack: event.reason && event.reason.stack ? event.reason.stack : '',
      url: window.location.href
    })
  }).catch(() => {});
});


createRoot(document.getElementById('root')).render(
  <StrictMode>
    <DocumentProvider>
      <App />
    </DocumentProvider>
  </StrictMode>,
)

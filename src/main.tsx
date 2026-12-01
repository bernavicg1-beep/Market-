import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/global.css';
import { initializeOneSignal } from './lib/onesignal';

const container = document.getElementById('root');

if (!container) {
  throw new Error('Root element #root was not found in index.html');
}

// Initialize OneSignal only when the app id is configured. The SDK is a
// no-op otherwise so dev builds without the env var still work.
if (import.meta.env.VITE_ONESIGNAL_APP_ID) {
  initializeOneSignal()
    .then(() => {
      console.log('OneSignal SDK initialized');
    })
    .catch((err) => {
      console.error('OneSignal init failed:', err);
    });
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

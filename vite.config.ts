import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Cloud preview hostnames change after a workspace restore, so the allowed host
// is supplied at run time (__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS) instead of
// being hard-coded here.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
  },
  build: {
    outDir: 'dist',
    // Capacitor ships the built assets inside the APK; keep them readable.
    assetsInlineLimit: 4096,
  },
});

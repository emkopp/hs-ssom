import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    // Small files stay files: the Content Security Policy blocks inline "data:" text.
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
    // Fail rather than pick another port: the sign-in callback address is fixed.
    strictPort: true,
    // In AWS, CloudFront serves /api/* from the same address. Locally, Vite forwards
    // those requests to the Hono server running on Node, so no CORS setup is needed.
    proxy: {
      // An IP address, because "localhost" can also mean IPv6, where the API is not
      // listening.
      '/api': 'http://127.0.0.1:3000',
    },
  },
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The dev proxy keeps everything same-origin; in production the web server in
// the container proxies /alfresco the same way.
export default defineConfig({
  // Relative paths in the build: the base path is set at runtime by <base href> in index.html.
  base: './',
  plugins: [react()],
  optimizeDeps: {
    include: ['@alfresco/js-api'],
  },
  server: {
    port: 5173,
    proxy: {
      '/alfresco': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

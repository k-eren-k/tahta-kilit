import { defineConfig } from 'vite';
import { readApiUrl } from '@tahta/web-kit/api-url.js';

export default defineConfig({
  clearScreen: false,
  define: { __BUILT_IN_SERVER__: JSON.stringify(readApiUrl()) },
  server: { port: 1421, strictPort: true, host: process.env.TAURI_DEV_HOST || false },
  build: { target: 'es2021', outDir: 'dist', emptyOutDir: true },
});

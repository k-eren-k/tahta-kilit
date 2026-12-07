import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { readApiUrl } from '@tahta/web-kit/api-url.js';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: './',
  clearScreen: false,
  define: { __BUILT_IN_SERVER__: JSON.stringify(readApiUrl()), __APP_VERSION__: JSON.stringify(version) },
  server: {
    port: 1421,
    strictPort: true,
    host: process.env.TAURI_DEV_HOST || false,
    proxy: process.env.TAHTA_DEMO_API_PORT
      ? { '/v1': `http://127.0.0.1:${process.env.TAHTA_DEMO_API_PORT}` }
      : undefined,
  },
  build: { target: 'es2021', outDir: 'dist', emptyOutDir: true },
});

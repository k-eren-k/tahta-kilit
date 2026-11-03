import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { readApiUrl } from '@tahta/web-kit/api-url.js';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  clearScreen: false,
  define: { __BUILT_IN_SERVER__: JSON.stringify(readApiUrl()), __APP_VERSION__: JSON.stringify(version) },
  server: { port: 1421, strictPort: true, host: process.env.TAURI_DEV_HOST || false },
  build: { target: 'es2021', outDir: 'dist', emptyOutDir: true },
});

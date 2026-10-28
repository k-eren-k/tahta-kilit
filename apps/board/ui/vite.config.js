import { defineConfig } from 'vite';

export default defineConfig({
  clearScreen: false,
  base: './',
  server: { port: 1423, strictPort: true, host: process.env.TAURI_DEV_HOST || false },
  build: { target: 'es2021', outDir: 'dist', emptyOutDir: true },
});

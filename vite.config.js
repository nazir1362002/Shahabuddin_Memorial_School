import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Standard Vite + React setup. Clean URLs rely on BrowserRouter,
// so the production host must serve index.html for unknown paths (SPA fallback).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});

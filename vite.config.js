// // import { defineConfig } from 'vite';
// // import react from '@vitejs/plugin-react';

// // // Standard Vite + React setup. Clean URLs rely on BrowserRouter,
// // // so the production host must serve index.html for unknown paths (SPA fallback).
// // export default defineConfig({
// //   plugins: [react()],
// //   server: { port: 5173 },
// // });

// import { defineConfig } from 'vite';
// import react from '@vitejs/plugin-react';

// // Standard Vite + React setup. Clean URLs rely on BrowserRouter,
// // so the production host must serve index.html for unknown paths (SPA fallback).
// // In development, /api is forwarded to the Express server (cd server && npm run dev).
// export default defineConfig(({ command }) => ({
//   plugins: [react()],
//   // Source code uses root-absolute /assets URLs during local development.
//   // Keep the repository subpath for production builds.
//   //base: command === 'serve' ? '/' : '/Shahabuddin_Memorial_School/',
//   base: '/',
//   server: {
//     port: 5173,
//     proxy: {
//       '/api': { target: 'http://localhost:8080', changeOrigin: true },
//     },
//   },
// }));

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Standard Vite + React setup. Clean URLs rely on BrowserRouter,
// so the production host must serve index.html for unknown paths (SPA fallback).
// In development, /api is forwarded to the Express server (cd server && npm run dev).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },
});
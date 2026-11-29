import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Content Security Policy for production builds (dev needs inline HMR scripts).
 * The API is reached same-origin (/api, /uploads), so 'self' covers it.
 * MUI/Emotion inject <style> tags at runtime, hence 'unsafe-inline' for styles only.
 * frame-ancestors cannot be set from a meta tag: the static host must send it
 * as a header (see README, "Security headers").
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const cspMeta = (): Plugin => ({
  name: 'rifcrm-csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`),
});

const API = process.env.VITE_API_PROXY ?? 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), cspMeta()],
  build: {
    rollupOptions: {
      output: {
        // Long-lived vendor chunks cache well across app releases.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router'],
          mui: ['@mui/material', '@emotion/react', '@emotion/styled'],
          data: ['@tanstack/react-query', 'axios', 'react-hook-form', 'yup', '@hookform/resolvers'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Same-origin proxy so the httpOnly refresh cookie works without CORS tricks.
    proxy: { '/api': API, '/uploads': API },
  },
});

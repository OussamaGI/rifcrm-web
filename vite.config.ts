import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API = process.env.VITE_API_PROXY ?? 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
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

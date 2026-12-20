import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    // Long form tests share the processor with the rest of the suite; the default 5 s is too tight.
    testTimeout: 15_000, environment: 'jsdom', globals: true, setupFiles: ['./src/test/setup.ts'], css: false },
});

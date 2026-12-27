import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
// Wzgledna baza: gra dziala zarowno pod jdrgames.pl/imperatyw/, jak i lukeprawko.github.io/fc8/imperatyw/
export default defineConfig({
  base: './', plugins: [react()], worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000 },
});

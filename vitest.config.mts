import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/**/*.test.ts'],
    // Most tests start compilers. More at once would slow down the levels with time limits
    fileParallelism: false,
    maxConcurrency: 3,
    testTimeout: 180_000,
  },
});

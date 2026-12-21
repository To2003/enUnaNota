import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'server',
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    testTimeout: 30000,
    // The latency tests measure real time: keep server files from competing for the CPU.
    fileParallelism: false,
    hookTimeout: 30000,
  },
});

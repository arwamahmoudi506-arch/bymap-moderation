import { defineConfig } from 'vitest/config';
import './src/config/env.js';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000
  }
});

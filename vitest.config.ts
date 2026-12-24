import { defineConfig } from 'vitest/config';

// A few tests work through thousands of circuits. On a busy computer they need more than the usual five seconds.
export default defineConfig({ test: { testTimeout: 20_000 } });

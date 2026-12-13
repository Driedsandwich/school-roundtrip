import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['packages/transit-core/test/unit/**/*.test.ts', 'test/**/*.test.mjs'] },
});

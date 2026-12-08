import path from 'node:path';
import { createRequire } from 'node:module';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);
const serverOnlyEmpty = path.join(path.dirname(require.resolve('server-only')), 'empty.js');

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(process.cwd()),
      'server-only': serverOnlyEmpty,
    },
  },
  oxc: {
    jsx: {
      runtime: 'automatic',
      importSource: 'react',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    hookTimeout: 30000,
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});

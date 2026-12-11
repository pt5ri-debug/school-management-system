import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const repositoryRoot = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(repositoryRoot, 'apps/web');
const require = createRequire(import.meta.url);
const serverOnlyEmpty = path.join(path.dirname(require.resolve('server-only')), 'empty.js');

export default defineConfig({
  root: repositoryRoot,
  resolve: {
    alias: {
      '@': webRoot,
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
    include: ['apps/web/tests/**/*.test.{ts,tsx}'],
  },
});

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // The fake providers listen on ports of their own on this computer.
    env: { PROVIDER_ALLOWED_HOSTS: '127.0.0.1' },
  },
});

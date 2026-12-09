import { defineConfig } from 'vitest/config';

// Relative base so the build works at any path, e.g. https://<org>.github.io/scholar-wrapped/
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { environment: 'node' },
});

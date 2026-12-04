import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { writeRelease } from './scripts/offline-release.mjs';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'precache-offline-release',
      apply: 'build',
      async writeBundle({ dir }) {
        if (!dir) throw new Error('Production assets require a build directory.');
        await writeRelease(dir);
      },
    },
  ],
  base: '/',
  test: { environment: 'node' },
});
